import { carIdentity } from '@ioe-race/shared';
import type { PlayerProgress, PublicPlayer, PublicQuestion, QuestionMsg, ResultRow, SessionInfo } from '@ioe-race/shared';

export function sessionInfo(over: Partial<SessionInfo> = {}): SessionInfo {
  return {
    id: 's1',
    pin: '123456',
    status: 'lobby',
    quizTitle: 'Unit 3: Music',
    barrierCount: 10,
    raceLimitS: 600,
    penaltyS: 5,
    raceElapsedMs: 0,
    joinUrls: ['http://192.168.1.5:3000/play?pin=123456', 'http://10.0.0.2:3000/play?pin=123456'],
    ...over,
  };
}

/** Player id is `p<carIndex + 1>`, so carIndex 6 is id `p7` and plate `07`. */
export function publicPlayer(carIndex: number, nickname = `Người ${carIndex + 1}`, over: Partial<PublicPlayer> = {}): PublicPlayer {
  return { id: `p${carIndex + 1}`, nickname, carIndex, connected: true, ...over };
}

export function progress(carIndex: number, over: Partial<PlayerProgress> = {}): PlayerProgress {
  return { ...publicPlayer(carIndex), barrier: 0, penalties: 0, points: 0, reachedAtMs: 0, finishMs: null, ...over };
}

export function mcQuestion(id = 'q1', over: Partial<PublicQuestion> = {}): PublicQuestion {
  return {
    id,
    type: 'mc',
    prompt: 'She ___ to school every day.',
    options: [
      { id: 'oa', text: 'go' },
      { id: 'ob', text: 'goes' },
      { id: 'oc', text: 'going' },
    ],
    chips: [],
    timerS: 30,
    mediaPath: null,
    ...over,
  };
}

export function questionMsg(question: PublicQuestion = mcQuestion(), over: Partial<QuestionMsg> = {}): QuestionMsg {
  return { question, remainingMs: question.timerS * 1000, barrierIndex: 0, barrierCount: 10, raceElapsedMs: 0, ...over };
}

export function resultRow(rank: number, carIndex: number, over: Partial<ResultRow> = {}): ResultRow {
  return {
    rank,
    playerId: `p${carIndex + 1}`,
    nickname: `Người ${carIndex + 1}`,
    carIndex,
    number: carIdentity(carIndex).number,
    barrier: 10,
    penalties: 0,
    points: 1000,
    finishMs: 90_000 + rank * 1000,
    totalTimeMs: 90_000 + rank * 1000,
    ...over,
  };
}
