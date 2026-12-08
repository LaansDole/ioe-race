import { compareStanding, rankStandings } from '@ioe-race/shared';
import type {
  CountdownMsg,
  LobbyMsg,
  PlayerProgress,
  PublicPlayer,
  RaceEndMsg,
  ResultRow,
  SessionInfo,
  SnapshotMsg,
  StateMsg,
} from '@ioe-race/shared';
import { anchorFrom, type ClockAnchor } from './useClock';

/** How long the projector holds "ĐUA!" after the race starts. */
export const GO_HOLD_MS = 600;

export interface WatchState {
  session: SessionInfo | null;
  players: Record<string, PlayerProgress>;
  clock: ClockAnchor | null;
  countdown: { ms: number; at: number } | null;
  /** Client time the race went from countdown to running. */
  goAt: number | null;
  results: ResultRow[] | null;
}

export type WatchAction =
  | { type: 'snapshot'; msg: SnapshotMsg; at: number }
  | { type: 'lobby'; msg: LobbyMsg }
  | { type: 'progress'; msg: PlayerProgress }
  | { type: 'countdown'; msg: CountdownMsg; at: number }
  | { type: 'state'; msg: StateMsg; at: number }
  | { type: 'raceEnd'; msg: RaceEndMsg };

export const initialWatchState: WatchState = {
  session: null,
  players: {},
  clock: null,
  countdown: null,
  goAt: null,
  results: null,
};

function atStart(p: PublicPlayer): PlayerProgress {
  return { ...p, barrier: 0, penalties: 0, points: 0, reachedAtMs: 0, finishMs: null };
}

export function watchReducer(state: WatchState, action: WatchAction): WatchState {
  switch (action.type) {
    case 'snapshot': {
      const { session, players } = action.msg;
      return {
        ...initialWatchState,
        session,
        players: Object.fromEntries(players.map((p) => [p.id, p])),
        clock: anchorFrom(session.raceElapsedMs, session.status, action.at),
        results: state.results,
      };
    }
    case 'lobby':
      // The authoritative player list: it is also how a kick removes a car mid-race.
      return {
        ...state,
        players: Object.fromEntries(
          action.msg.players.map((p) => {
            const known = state.players[p.id];
            return [p.id, known ? { ...known, ...p } : atStart(p)];
          }),
        ),
      };
    case 'progress':
      return { ...state, players: { ...state.players, [action.msg.id]: action.msg } };
    case 'countdown':
      return {
        ...state,
        countdown: { ms: action.msg.ms, at: action.at },
        goAt: null,
        session: state.session && { ...state.session, status: 'countdown' },
      };
    case 'state': {
      const { status, raceElapsedMs } = action.msg;
      const fromCountdown = status === 'running' && state.session?.status === 'countdown';
      return {
        ...state,
        session: state.session && { ...state.session, status, raceElapsedMs },
        clock: anchorFrom(raceElapsedMs, status, action.at),
        goAt: fromCountdown ? action.at : state.goAt,
      };
    }
    case 'raceEnd':
      return {
        ...state,
        results: action.msg.results,
        session: state.session && { ...state.session, status: 'ended' },
        clock: state.clock && { ...state.clock, running: false },
      };
  }
}

export function standings(state: WatchState): PlayerProgress[] {
  return Object.values(state.players).sort(compareStanding);
}

export function finishedCount(state: WatchState): number {
  return Object.values(state.players).filter((p) => p.finishMs !== null).length;
}

export interface PodiumEntry {
  rank: number;
  carIndex: number;
  nickname: string;
}

export function podium(state: WatchState): PodiumEntry[] {
  const rows: PodiumEntry[] = state.results ?? rankStandings(Object.values(state.players));
  return rows.slice(0, 3).map(({ rank, carIndex, nickname }) => ({ rank, carIndex, nickname }));
}
