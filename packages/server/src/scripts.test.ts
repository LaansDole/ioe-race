import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));

/** Syntax that works in sh/bash but not in cmd.exe or PowerShell (or the reverse). */
const RULES: [string, RegExp][] = [
  ['";" command separator', /;/],
  ['"|" pipe', /\|/],
  ['"&" backgrounding', /(?<!&)&(?!&)/],
  ['$VAR expansion', /\$/],
  ['%VAR% expansion', /%[A-Za-z_][A-Za-z0-9_]*%/],
  ['backtick substitution', /`/],
  ['VAR=value prefix', /(?:^|&&)\s*[A-Za-z_][A-Za-z0-9_]*=/],
  ['rm/cp/mv/export', /(?:^|&&)\s*(?:rm|cp|mv|export)\s/],
  ['single-quoted argument', /'/],
];

function shellOnlyProblems(script: string): string[] {
  return RULES.filter(([, re]) => re.test(script)).map(([name]) => name);
}

function packageJsonFiles(): string[] {
  const packages = readdirSync(join(ROOT, 'packages'), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => join(ROOT, 'packages', d.name, 'package.json'))
    .filter((file) => existsSync(file));
  return [join(ROOT, 'package.json'), ...packages];
}

function scriptsOf(file: string): [string, string][] {
  const pkg = JSON.parse(readFileSync(file, 'utf8')) as { scripts?: Record<string, string> };
  return Object.entries(pkg.scripts ?? {});
}

describe('package scripts', () => {
  it('the checker flags every shell-only pattern and allows the portable forms', () => {
    const bad = [
      'tsc; vitest',
      'vite build | tee log',
      'tsx watch src/main.ts &',
      'echo $HOME',
      'echo %PATH%',
      'echo `date`',
      'PORT=3100 tsx src/main.ts',
      'vite build && NODE_ENV=production tsx src/main.ts',
      'rm -rf dist',
      'cp a b',
      'export PORT=3100',
      "vite --mode 'production'",
    ];
    for (const script of bad) expect(shellOnlyProblems(script), script).not.toEqual([]);
    const good = [
      'pnpm -r test',
      'pnpm -r typecheck && tsc --noEmit -p tsconfig.e2e.json',
      'vite --port 5173',
      'node scripts/start.mjs',
      'pnpm --filter @ioe-race/server bots',
      'tsc --noEmit -p tsconfig.json',
    ];
    for (const script of good) expect(shellOnlyProblems(script), script).toEqual([]);
  });

  it('package scripts contain no shell-only syntax', () => {
    const files = packageJsonFiles();
    expect(files.length).toBeGreaterThanOrEqual(4); // root, shared, server, client
    const problems = files.flatMap((file) =>
      scriptsOf(file).flatMap(([name, script]) =>
        shellOnlyProblems(script).map((p) => `${file} "${name}": ${p} in ${JSON.stringify(script)}`),
      ),
    );
    expect(problems).toEqual([]);
  });

  it('every node script a package script runs exists', () => {
    const missing = packageJsonFiles().flatMap((file) =>
      scriptsOf(file).flatMap(([name, script]) =>
        [...script.matchAll(/(?:^|&&)\s*node\s+(\S+)/g)]
          .map((m) => join(dirname(file), m[1]))
          .filter((path) => !existsSync(path))
          .map((path) => `${file} "${name}": ${path}`),
      ),
    );
    expect(missing).toEqual([]);
  });

  // C3: only the root scripts resolve DB_PATH (default <repo>/data/ioe-race.db); a package script that
  // started the server would open a second database under packages/server/data.
  it('only the root scripts start the server', () => {
    const starters = packageJsonFiles().flatMap((file) =>
      scriptsOf(file)
        .filter(([, script]) => /\bmain\.ts\b/.test(script))
        .map(([name]) => `${file} "${name}"`),
    );
    expect(starters).toEqual([]);
    expect(Object.fromEntries(scriptsOf(join(ROOT, 'packages', 'server', 'package.json')))).toHaveProperty('bots');
  });
});

function rootScripts(): [string, string][] {
  const dir = join(ROOT, 'scripts');
  return readdirSync(dir)
    .filter((name) => name.endsWith('.mjs'))
    .map((name) => [name, readFileSync(join(dir, name), 'utf8')]);
}

interface ScriptLib {
  forwardsSignal(signal: string, platform?: string): boolean;
}

/** scripts/lib.mjs is plain JavaScript outside this package; load it by path. */
function scriptLib(): Promise<ScriptLib> {
  return import(pathToFileURL(join(ROOT, 'scripts', 'lib.mjs')).href) as Promise<ScriptLib>;
}

describe('root scripts', () => {
  // C1: on Windows a child started through a shell (or a .cmd shim such as pnpm) is cmd.exe; kill()
  // ends that wrapper and the real process keeps its port.
  it('start children as node itself, never through a shell or pnpm', () => {
    const scripts = rootScripts();
    expect(scripts.map(([name]) => name)).toEqual(expect.arrayContaining(['dev.mjs', 'start.mjs']));
    for (const [name, source] of scripts) {
      expect(source, name).not.toMatch(/\bshell\s*:/);
      expect(source, name).not.toMatch(/\bexec(?:Sync)?\(/);
      const commands = [...source.matchAll(/\bspawn(?:Sync)?\(\s*([^,)]+)/g)].map((m) => m[1].trim());
      expect(commands.filter((command) => command !== 'process.execPath'), name).toEqual([]);
    }
  });

  it('C2: Ctrl+C is not passed on to the child on Windows, where the console already delivered it', async () => {
    const { forwardsSignal } = await scriptLib();
    expect(forwardsSignal('SIGINT', 'win32')).toBe(false);
    expect(forwardsSignal('SIGTERM', 'win32')).toBe(true);
    for (const platform of ['darwin', 'linux']) {
      expect(forwardsSignal('SIGINT', platform), platform).toBe(true);
      expect(forwardsSignal('SIGTERM', platform), platform).toBe(true);
    }
  });
});
