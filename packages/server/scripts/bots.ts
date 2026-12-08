import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { io, type Socket } from 'socket.io-client';
import {
  RATE_LIMIT_MS,
  type Ack,
  type AnswerInput,
  type JoinAck,
  type PublicQuestion,
  type QuestionMsg,
  type QuizInput,
  type StateMsg,
} from '@ioe-race/shared';
import { seededRng } from '@ioe-race/shared/testing';

export interface BotOptions {
  url: string;
  pin: string;
  count: number;
  /** Chance of answering correctly when a key is given. Default 0.8. */
  accuracy?: number;
  minDelayMs?: number;
  maxDelayMs?: number;
  /** Answer key (an exported quiz). Without it bots guess. */
  key?: QuizInput;
  seed?: number;
  namePrefix?: string;
  /** Called just before each `answer` is emitted. */
  onAnswerSent?: (playerId: string) => void;
}

export interface BotReport {
  joined: number;
  finished: number;
  answers: number;
  errors: string[];
}

type KeyQuestion = QuizInput['questions'][number];

/** Bots see only public questions; they match the key by prompt and mc options by text. */
export function chooseAnswer(
  q: PublicQuestion,
  key: KeyQuestion | undefined,
  correct: boolean,
  rng: () => number,
): AnswerInput {
  const pick = <T>(items: readonly T[]): T => items[Math.floor(rng() * items.length)];
  switch (q.type) {
    case 'mc': {
      const keyId = key?.answer.type === 'mc' ? key.answer.optionId : null;
      const rightText = key?.options.find((o) => o.id === keyId)?.text;
      const right = q.options.find((o) => o.text === rightText);
      if (right && correct) return { type: 'mc', optionId: right.id };
      return { type: 'mc', optionId: pick(right ? q.options.filter((o) => o !== right) : q.options).id };
    }
    case 'tf': {
      const value = key?.answer.type === 'tf' ? key.answer.value : rng() < 0.5;
      return { type: 'tf', value: correct ? value : !value };
    }
    case 'fill':
      return { type: 'fill', text: correct && key?.answer.type === 'fill' ? (key.answer.accepted[0] ?? '') : 'xyz' };
    case 'order':
      return {
        type: 'order',
        words: correct && key?.answer.type === 'order' ? [...key.answer.orders[0]] : [...q.chips],
      };
  }
}

export async function runBots(opts: BotOptions): Promise<BotReport> {
  const { url, pin, count, accuracy = 0.8, minDelayMs = 400, maxDelayMs = 2_000, key, seed, namePrefix = 'Bot' } = opts;
  const rng = seed === undefined ? Math.random : seededRng(seed);
  const byPrompt = new Map((key?.questions ?? []).map((q) => [q.prompt, q]));
  const report: BotReport = { joined: 0, finished: 0, answers: 0, errors: [] };

  const runBot = (nickname: string) =>
    new Promise<void>((resolve) => {
      const socket: Socket = io(url, { auth: { role: 'player' }, transports: ['websocket'], forceNew: true, reconnection: false });
      let playerId = '';
      let current: QuestionMsg | null = null;
      let lastAt = 0;
      let timer: NodeJS.Timeout | undefined;
      let over = false;

      const stop = (error?: string) => {
        if (over) return;
        over = true;
        if (error) report.errors.push(`${nickname}: ${error}`);
        clearTimeout(timer);
        socket.close();
        resolve();
      };

      const schedule = () => {
        clearTimeout(timer);
        const msg = current;
        if (!msg || over) return;
        const delay = minDelayMs + rng() * (maxDelayMs - minDelayMs);
        const wait = Math.max(delay, RATE_LIMIT_MS + 50 - (Date.now() - lastAt));
        timer = setTimeout(async () => {
          const answer = chooseAnswer(msg.question, byPrompt.get(msg.question.prompt), rng() < accuracy, rng);
          lastAt = Date.now();
          opts.onAnswerSent?.(playerId);
          report.answers++;
          // The answer that ends the race is followed by raceEnd before its ack; stop() then closes
          // the socket and the pending ack rejects. Nothing is left to do for that bot.
          const ack = (await socket
            .emitWithAck('answer', { questionId: msg.question.id, answer })
            .catch(() => null)) as Ack | null;
          if (!ack || ack.ok || ack.error === 'not_running') return; // not_running: re-sent when the race resumes
          if (ack.error === 'rate_limited') schedule();
          else report.errors.push(`${nickname}: answer: ${ack.error}`);
        }, wait);
      };

      socket.on('connect_error', (err: Error) => stop(`connect: ${err.message}`));
      socket.on('connect', async () => {
        const ack = (await socket.emitWithAck('join', { pin, nickname })) as Ack<JoinAck>;
        if (!ack.ok) return stop(`join: ${ack.error}`);
        playerId = ack.player.id;
        report.joined++;
      });
      socket.on('question', (msg: QuestionMsg) => {
        current = msg;
        schedule();
      });
      socket.on('state', (msg: StateMsg) => {
        if (msg.status === 'running') schedule();
      });
      socket.on('finished', () => {
        current = null;
        report.finished++;
      });
      socket.on('raceEnd', () => stop());
      socket.on('kicked', () => stop('kicked'));
      socket.on('disconnect', (reason: string) => stop(reason === 'io client disconnect' ? undefined : `disconnect: ${reason}`));
    });

  await Promise.all(Array.from({ length: count }, (_, i) => runBot(`${namePrefix} ${String(i + 1).padStart(2, '0')}`)));
  return report;
}

const USAGE = `Usage: pnpm bots -- --pin <123456> [--url http://localhost:3000] [--count 40] [--quiz quiz.json] [--accuracy 0.8]

Joins <count> bot players to the lobby with that PIN and answers until the race ends.
--quiz is a quiz exported from the teacher console (JSON); without it the bots guess.`;

async function main(argv: string[]): Promise<number> {
  const { values } = parseArgs({
    // pnpm may pass the "--" separator through; drop it so the flags after it still parse.
    args: argv.filter((a) => a !== '--'),
    options: {
      url: { type: 'string', default: 'http://localhost:3000' },
      pin: { type: 'string' },
      count: { type: 'string', default: '40' },
      quiz: { type: 'string' },
      accuracy: { type: 'string', default: '0.8' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log(USAGE);
    return 0;
  }
  if (!values.pin) {
    console.error(USAGE);
    return 2;
  }
  const report = await runBots({
    url: values.url,
    pin: values.pin,
    count: Number(values.count),
    accuracy: Number(values.accuracy),
    key: values.quiz ? (JSON.parse(readFileSync(values.quiz, 'utf8')) as QuizInput) : undefined,
  });
  console.log(JSON.stringify(report, null, 2));
  return report.errors.length > 0 ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
