import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { openDb } from './db/open';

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
  dbPath(cwd?: string, env?: Record<string, string | undefined>): string;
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

  it('C4: the database path is DB_PATH against the working directory, default data/ioe-race.db', async () => {
    const { dbPath } = await scriptLib();
    const cwd = resolve('some', 'class');
    expect(dbPath(cwd, {})).toBe(join(cwd, 'data', 'ioe-race.db'));
    expect(dbPath(cwd, { DB_PATH: join('elsewhere', 'race.db') })).toBe(join(cwd, 'elsewhere', 'race.db'));
    expect(dbPath(cwd, { DB_PATH: resolve('abs', 'race.db') })).toBe(resolve('abs', 'race.db'));
  });

  describe('C4: pnpm reset-teacher', () => {
    const script = join(ROOT, 'scripts', 'reset-teacher.mjs');
    const run = (cwd: string, dbPath: string) =>
      spawnSync(process.execPath, [script], { cwd, env: { ...process.env, DB_PATH: dbPath }, encoding: 'utf8' });
    // The script reports the path through process.cwd(), which is the real path (macOS: /private/var).
    const tempDir = () => realpathSync(mkdtempSync(join(tmpdir(), 'vedich-reset-')));

    it('removes the teacher from the DB_PATH database, keeps the quizzes and says so', () => {
      const cwd = tempDir();
      try {
        mkdirSync(join(cwd, 'school'));
        const file = join(cwd, 'school', 'race.db');
        const db = openDb(file);
        db.prepare('INSERT INTO teacher (id, name, password_hash) VALUES (?, ?, ?)').run('t1', 'Cô Lan', 'x');
        db.prepare('INSERT INTO quiz (id, title, settings_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?)').run('q1', 'Unit 1', '{}', 1, 1);
        db.close();

        const first = run(cwd, join('school', 'race.db'));
        expect(first.stderr).toBe('');
        expect(first.status).toBe(0);
        expect(first.stdout).toContain(`Teacher account removed from ${file}`);
        const second = run(cwd, join('school', 'race.db'));
        expect(second.status).toBe(0);
        expect(second.stdout).toContain('No teacher account');

        const after = openDb(file);
        expect(after.prepare('SELECT count(*) FROM teacher').pluck().get()).toBe(0);
        expect(after.prepare('SELECT title FROM quiz').pluck().all()).toEqual(['Unit 1']);
        after.close();
      } finally {
        rmSync(cwd, { recursive: true, force: true });
      }
    });

    it('fails without creating a file when there is no database at that path', () => {
      const cwd = tempDir();
      try {
        const result = run(cwd, 'missing.db');
        expect(result.status).toBe(1);
        expect(result.stderr).toContain(`No database at ${join(cwd, 'missing.db')}`);
        expect(readdirSync(cwd)).toEqual([]);
      } finally {
        rmSync(cwd, { recursive: true, force: true });
      }
    });
  });
});
