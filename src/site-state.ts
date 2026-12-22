import type { Check, FailureReason } from './checker.ts';

/** The first failed check in a row. An outage starts here, not when it is confirmed. */
export interface FirstFailure {
  at: Date;
  reason: FailureReason;
  httpStatus: number | null;
}

export type SiteState =
  | { status: 'unknown' }
  | { status: 'up'; lastCheckedAt: Date }
  | { status: 'suspected' | 'down'; lastCheckedAt: Date; firstFailure: FirstFailure };

export type SiteStatus = SiteState['status'];

export type OutageEffect =
  { type: 'none' } | { type: 'open_outage'; firstFailure: FirstFailure } | { type: 'close_outage'; endedAt: Date };

export type Transition =
  { accepted: true; next: SiteState; effect: OutageEffect } | { accepted: false; reason: 'late_check' };

/** The only place a site's status changes. The table is in docs/state-machines.md. */
export function transition(state: SiteState, check: Check): Transition {
  // Two overlapping runs can finish out of order. An older check must not undo a newer one.
  if (state.status !== 'unknown' && check.checkedAt <= state.lastCheckedAt) {
    return { accepted: false, reason: 'late_check' };
  }

  const lastCheckedAt = check.checkedAt;

  if (check.result === 'ok') {
    const effect: OutageEffect =
      state.status === 'down' ? { type: 'close_outage', endedAt: lastCheckedAt } : { type: 'none' };
    return { accepted: true, next: { status: 'up', lastCheckedAt }, effect };
  }

  switch (state.status) {
    case 'unknown':
    case 'up': {
      const firstFailure = { at: lastCheckedAt, reason: check.result, httpStatus: check.httpStatus };
      return { accepted: true, next: { status: 'suspected', lastCheckedAt, firstFailure }, effect: { type: 'none' } };
    }
    case 'suspected': {
      const { firstFailure } = state;
      return {
        accepted: true,
        next: { status: 'down', lastCheckedAt, firstFailure },
        effect: { type: 'open_outage', firstFailure },
      };
    }
    case 'down':
      return { accepted: true, next: { ...state, lastCheckedAt }, effect: { type: 'none' } };
  }
}
