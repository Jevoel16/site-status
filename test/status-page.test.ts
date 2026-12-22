import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatUptime, headline, outageSentence, renderStatus } from '../src/render-status.ts';
import type { SiteState } from '../src/site-state.ts';
import { buildStatusPage, checkerState } from '../src/status-page.ts';
import type { DayCount, Outage } from '../src/store.ts';
import { formatDuration, lastDays, toDay } from '../src/time.ts';

const now = new Date('2026-03-10T04:00:00Z');
const minutesAgo = (minutes: number) => new Date(now.getTime() - minutes * 60_000);
const sites = [
  { id: 'a', name: 'Alpha', url: 'https://a.test/' },
  { id: 'b', name: 'Beta <b>', url: 'https://b.test/' },
];

const up = (minutes = 5): SiteState => ({ status: 'up', lastCheckedAt: minutesAgo(minutes) });
const failing = (status: 'suspected' | 'down'): SiteState => ({
  status,
  lastCheckedAt: minutesAgo(5),
  firstFailure: { at: minutesAgo(15), reason: 'http_error', httpStatus: 503 },
});

function build(states: SiteState[], extra: { counts?: DayCount[]; outages?: Outage[] } = {}) {
  const records = states.map((state, index) => ({ siteId: sites[index]!.id, state, lastResponseMs: 120 }));
  return buildStatusPage({ sites, records, counts: [], outages: [], days: lastDays(now, 60), now, ...extra });
}

test('the checker is not started, running or stopped depending on its last check', () => {
  assert.equal(checkerState(null, now).status, 'not_started');
  assert.equal(checkerState(minutesAgo(45), now).status, 'running');
  assert.equal(checkerState(minutesAgo(46), now).status, 'stopped');
});

test('the headline covers every state of the page', () => {
  assert.equal(headline(build([])), 'No checks yet');
  assert.equal(headline(build([up(), up()])), 'All 2 sites are up');
  assert.equal(headline(build([up()])), '1 of 2 sites are up');
  assert.equal(headline(build([up(), failing('suspected')])), 'Beta <b> missed a check');
  assert.equal(headline(build([failing('suspected'), failing('suspected')])), '2 of 2 sites missed a check');
  assert.equal(headline(build([failing('down'), failing('suspected')])), 'Alpha is down');
  assert.equal(headline(build([failing('down'), failing('down')])), '2 of 2 sites are down');
  assert.equal(headline(build([up(300), up(300)])), 'No fresh data since 10 Mar, 07:00');
});

test('with no data the page says so and draws no uptime', () => {
  const html = renderStatus(build([]));
  assert.match(html, /The checker hasn't run/);
  assert.equal(html.match(/No data yet/g)?.length, 2);
  assert.doesNotMatch(html, /Uptime/);
});

test('stale data is never shown as the current state', () => {
  const html = renderStatus(build([up(300), up(300)]));
  assert.match(html, /The checker has stopped/);
  assert.equal(html.match(/Was up/g)?.length, 2);
  assert.doesNotMatch(html, /mark-up/);
});

test('site names are escaped', () => {
  const html = renderStatus(build([up(), up()]));
  assert.match(html, /Beta &#60;b&#62;/);
  assert.doesNotMatch(html, /Beta <b>/);
});

test('a day is clear, missed, an outage or without data', () => {
  const today = toDay(now);
  const outage: Outage = {
    siteId: 'b',
    status: 'open',
    startedAt: minutesAgo(15),
    reason: 'timeout',
    httpStatus: null,
  };
  const counts = [
    { siteId: 'a', day: '2026-03-09', total: 144, failed: 0 },
    { siteId: 'a', day: today, total: 70, failed: 1 },
    { siteId: 'b', day: today, total: 70, failed: 2 },
  ];
  const page = build([up(), failing('down')], { counts, outages: [outage] });
  const [alpha, beta] = page.sites;
  assert.deepEqual(
    alpha!.days.slice(-3).map(day => day.kind),
    ['no_data', 'clear', 'missed']
  );
  assert.equal(beta!.days.at(-1)!.kind, 'outage');
  assert.equal(alpha!.uptime, 213 / 214);
});

test('uptime is rounded down, so a failed check never shows as 100%', () => {
  assert.equal(formatUptime(1), '100%');
  assert.equal(formatUptime(8639 / 8640), '99.98%');
  assert.equal(formatUptime(0.9999999), '99.99%');
  assert.equal(formatUptime(0.57), '57.00%');
});

test('days follow Philippine time', () => {
  assert.equal(toDay(new Date('2026-03-09T15:59:00Z')), '2026-03-09');
  assert.equal(toDay(new Date('2026-03-09T16:00:00Z')), '2026-03-10');
});

test('outages read as sentences', () => {
  const text = (html: string) => html.replace(/<[^>]+>/g, '');
  const base = { siteId: 'a', startedAt: new Date('2026-03-09T06:20:00Z'), httpStatus: 503 };
  const resolved = { ...base, status: 'resolved', reason: 'http_error', endedAt: new Date('2026-03-09T06:42:00Z') };
  assert.equal(
    text(outageSentence({ siteName: 'Alpha', outage: resolved as Outage })),
    'Alpha was down for 22 minutes, from 9 Mar, 14:20 to 14:42. It answered with error 503.'
  );
  assert.equal(
    text(outageSentence({ siteName: 'Alpha', outage: { ...base, status: 'open', reason: 'timeout' } })),
    "Alpha went down on 9 Mar, 14:20 and isn't back yet. It took too long to answer."
  );
  assert.equal(formatDuration(26 * 60 * 60_000 + 5 * 60_000), '1 day 2 hours');
});
