import mysql from 'mysql2/promise';
import type { Check, CheckOutcome } from '../src/checker.ts';
import { readDatabaseConfig } from '../src/config.ts';
import { transition } from '../src/site-state.ts';
import type { FirstFailure, SiteState } from '../src/site-state.ts';
import { connectionOptions } from '../src/store.ts';
import { CHECK_INTERVAL_MINUTES, HISTORY_DAYS, sites } from '../src/sites.ts';

/** Replaces a LOCAL database with made-up history, for working on the page. `-- up` leaves every site up. */
const config = readDatabaseConfig();
if (!['localhost', '127.0.0.1'].includes(new URL(config.url).hostname)) {
  throw new Error('db:sample only runs against a database on this computer.');
}

const STEP_MS = CHECK_INTERVAL_MINUTES * 60_000;
const steps = (HISTORY_DAYS * 24 * 60) / CHECK_INTERVAL_MINUTES;
const start = Date.now() - (steps - 1) * STEP_MS;
const allUp = process.argv.includes('up');

type Failing = { siteId: string; fromStep: number; count: number; outcome: CheckOutcome };
const failures: Failing[] = [
  { siteId: 'hati', fromStep: steps - 3100, count: 9, outcome: { result: 'http_error', httpStatus: 503 } },
  { siteId: 'rankit', fromStep: steps - 5210, count: 1, outcome: { result: 'timeout', httpStatus: null } },
  { siteId: 'rankit', fromStep: steps - 1480, count: 160, outcome: { result: 'unreachable', httpStatus: null } },
  { siteId: 'itd112', fromStep: steps - 700, count: 2, outcome: { result: 'timeout', httpStatus: null } },
  ...(allUp
    ? []
    : [
        {
          siteId: 'gpa-calculator',
          fromStep: steps - 4,
          count: 4,
          outcome: { result: 'http_error', httpStatus: 500 } as const,
        },
        {
          siteId: 'hashbond',
          fromStep: steps - 1,
          count: 1,
          outcome: { result: 'timeout', httpStatus: null } as const,
        },
      ]),
];

const checks: unknown[][] = [];
const outages: { siteId: string; firstFailure: FirstFailure; endedAt: Date | null }[] = [];
const states: { siteId: string; state: SiteState }[] = [];

for (const [siteIndex, site] of sites.entries()) {
  let state: SiteState = { status: 'unknown' };
  // The last site joined later, so its first days have no data
  for (let step = site.id === 'itd112' ? 3000 : 0; step < steps; step++) {
    const failing = failures.find(f => f.siteId === site.id && step >= f.fromStep && step < f.fromStep + f.count);
    const outcome = failing?.outcome ?? { result: 'ok', httpStatus: 200 };
    const responseMs = outcome.result === 'timeout' ? 10_000 : 180 + siteIndex * 45 + ((step * 37) % 160);
    const check: Check = { ...outcome, checkedAt: new Date(start + step * STEP_MS), responseMs };
    const change = transition(state, check);
    if (!change.accepted) throw new Error(`Sample checks for ${site.id} are out of order`);
    state = change.next;
    checks.push([site.id, check.checkedAt, check.result, check.httpStatus, check.responseMs]);
    if (change.effect.type === 'open_outage') {
      outages.push({ siteId: site.id, firstFailure: change.effect.firstFailure, endedAt: null });
    }
    if (change.effect.type === 'close_outage') outages.at(-1)!.endedAt = change.effect.endedAt;
  }
  states.push({ siteId: site.id, state });
}

const connection = await mysql.createConnection(connectionOptions(config));
try {
  await connection.beginTransaction();
  for (const table of ['checks', 'outages', 'sites']) await connection.query(`DELETE FROM ${table}`);
  await connection.query(
    `INSERT INTO sites (id, status, last_checked_at, first_failure_at, first_failure_reason, first_failure_http_status)
     VALUES ?`,
    [
      states.map(({ siteId, state }) => {
        const failure = 'firstFailure' in state ? state.firstFailure : null;
        const lastCheckedAt = state.status === 'unknown' ? null : state.lastCheckedAt;
        return [siteId, state.status, lastCheckedAt, failure?.at, failure?.reason, failure?.httpStatus];
      }),
    ]
  );
  for (let index = 0; index < checks.length; index += 5000) {
    await connection.query('INSERT INTO checks (site_id, checked_at, result, http_status, response_ms) VALUES ?', [
      checks.slice(index, index + 5000),
    ]);
  }
  await connection.query('INSERT INTO outages (site_id, status, started_at, ended_at, reason, http_status) VALUES ?', [
    outages.map(({ siteId, firstFailure, endedAt }) => [
      siteId,
      endedAt ? 'resolved' : 'open',
      firstFailure.at,
      endedAt,
      firstFailure.reason,
      firstFailure.httpStatus,
    ]),
  ]);
  await connection.commit();
  console.log(`Saved ${checks.length} made-up checks and ${outages.length} outages.`);
} catch (error) {
  await connection.rollback();
  throw error;
} finally {
  await connection.end();
}
