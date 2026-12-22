import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Check } from '../src/checker.ts';
import { transition } from '../src/site-state.ts';
import type { SiteState } from '../src/site-state.ts';

const at = (minute: number) => new Date(Date.UTC(2026, 0, 1, 0, minute));
const passed = (minute: number): Check => ({ result: 'ok', httpStatus: 200, checkedAt: at(minute), responseMs: 100 });
const failed = (minute: number): Check => ({
  result: 'http_error',
  httpStatus: 503,
  checkedAt: at(minute),
  responseMs: 100,
});

const failureAt = (minute: number) => ({ at: at(minute), reason: 'http_error' as const, httpStatus: 503 });
const unknown: SiteState = { status: 'unknown' };
const up: SiteState = { status: 'up', lastCheckedAt: at(10) };
const suspected: SiteState = { status: 'suspected', lastCheckedAt: at(10), firstFailure: failureAt(10) };
const down: SiteState = { status: 'down', lastCheckedAt: at(10), firstFailure: failureAt(0) };
const none = { type: 'none' } as const;

const allowed: { name: string; from: SiteState; check: Check; next: SiteState; effect: object }[] = [
  {
    name: 'unknown → up on a pass',
    from: unknown,
    check: passed(20),
    next: { status: 'up', lastCheckedAt: at(20) },
    effect: none,
  },
  {
    name: 'unknown → suspected on a failure',
    from: unknown,
    check: failed(20),
    next: { status: 'suspected', lastCheckedAt: at(20), firstFailure: failureAt(20) },
    effect: none,
  },
  {
    name: 'up → up on a pass',
    from: up,
    check: passed(20),
    next: { status: 'up', lastCheckedAt: at(20) },
    effect: none,
  },
  {
    name: 'up → suspected on one failure, without an outage',
    from: up,
    check: failed(20),
    next: { status: 'suspected', lastCheckedAt: at(20), firstFailure: failureAt(20) },
    effect: none,
  },
  {
    name: 'suspected → up on a pass, without an outage',
    from: suspected,
    check: passed(20),
    next: { status: 'up', lastCheckedAt: at(20) },
    effect: none,
  },
  {
    name: 'suspected → down on a second failure, with an outage dated from the first',
    from: suspected,
    check: failed(20),
    next: { status: 'down', lastCheckedAt: at(20), firstFailure: failureAt(10) },
    effect: { type: 'open_outage', firstFailure: failureAt(10) },
  },
  {
    name: 'down → down on a failure, without a second outage',
    from: down,
    check: failed(20),
    next: { status: 'down', lastCheckedAt: at(20), firstFailure: failureAt(0) },
    effect: none,
  },
  {
    name: 'down → up on a pass, closing the outage',
    from: down,
    check: passed(20),
    next: { status: 'up', lastCheckedAt: at(20) },
    effect: { type: 'close_outage', endedAt: at(20) },
  },
];

for (const { name, from, check, next, effect } of allowed) {
  test(name, () => assert.deepEqual(transition(from, check), { accepted: true, next, effect }));
}

for (const state of [up, suspected, down]) {
  test(`${state.status} rejects a check that is not newer than its last one`, () => {
    const rejected = { accepted: false, reason: 'late_check' };
    assert.deepEqual(transition(state, passed(5)), rejected);
    assert.deepEqual(transition(state, failed(10)), rejected);
  });
}
