import type { SiteState } from './site-state.ts';
import { CHECK_INTERVAL_MINUTES, HISTORY_DAYS, STALE_AFTER_MINUTES } from './sites.ts';
import type { Site } from './sites.ts';
import type { DayCount, Outage, SiteRecord, Store } from './store.ts';
import { lastDays, startOfDay, toDay } from './time.ts';

const MINUTE_MS = 60_000;

/** The checker can fail too, so the page reports on it like on any site. */
export type CheckerState =
  | { status: 'not_started' }
  | { status: 'running'; lastCheckedAt: Date; nextDueAt: Date }
  | { status: 'stopped'; lastCheckedAt: Date };

export interface Day {
  day: string;
  kind: 'no_data' | 'clear' | 'missed' | 'outage';
  total: number;
  failed: number;
}

export interface SiteView {
  site: Site;
  state: SiteState;
  lastResponseMs: number | null;
  days: Day[];
  /** Share of checks that passed, from 0 to 1. Null without any checks. */
  uptime: number | null;
}

export interface OutageView {
  siteName: string;
  outage: Outage;
}

export interface StatusPage {
  checker: CheckerState;
  sites: SiteView[];
  outages: OutageView[];
}

export function checkerState(lastCheckedAt: Date | null, now: Date): CheckerState {
  if (!lastCheckedAt) return { status: 'not_started' };
  if (now.getTime() - lastCheckedAt.getTime() > STALE_AFTER_MINUTES * MINUTE_MS) {
    return { status: 'stopped', lastCheckedAt };
  }
  const nextDueAt = new Date(lastCheckedAt.getTime() + CHECK_INTERVAL_MINUTES * MINUTE_MS);
  return { status: 'running', lastCheckedAt, nextDueAt };
}

export async function loadStatusPage(store: Store, sites: readonly Site[], now: Date): Promise<StatusPage> {
  const days = lastDays(now, HISTORY_DAYS);
  const since = startOfDay(days[0]!);
  const [records, counts, outages] = await Promise.all([
    store.listSites(),
    store.countChecksByDay(since),
    store.listOutages(since),
  ]);
  return buildStatusPage({ sites, records, counts, outages, days, now });
}

interface PageData {
  sites: readonly Site[];
  records: SiteRecord[];
  counts: DayCount[];
  outages: Outage[];
  days: string[];
  now: Date;
}

export function buildStatusPage({ sites, records, counts, outages, days, now }: PageData): StatusPage {
  const recordOf = new Map(records.map(record => [record.siteId, record]));
  const countOf = new Map(counts.map(count => [`${count.siteId} ${count.day}`, count]));

  const views = sites.map((site): SiteView => {
    const record = recordOf.get(site.id);
    const siteOutages = outages.filter(outage => outage.siteId === site.id);
    const siteDays = days.map((day): Day => {
      const { total = 0, failed = 0 } = countOf.get(`${site.id} ${day}`) ?? {};
      return { day, kind: dayKind(day, total, failed, siteOutages), total, failed };
    });
    const total = siteDays.reduce((sum, day) => sum + day.total, 0);
    const failed = siteDays.reduce((sum, day) => sum + day.failed, 0);
    return {
      site,
      state: record?.state ?? { status: 'unknown' },
      lastResponseMs: record?.lastResponseMs ?? null,
      days: siteDays,
      uptime: total === 0 ? null : (total - failed) / total,
    };
  });

  const checkTimes = views.flatMap(({ state }) => (state.status === 'unknown' ? [] : [state.lastCheckedAt.getTime()]));
  const lastCheckedAt = checkTimes.length > 0 ? new Date(Math.max(...checkTimes)) : null;

  return {
    checker: checkerState(lastCheckedAt, now),
    sites: views,
    outages: outages.flatMap(outage => {
      const site = sites.find(({ id }) => id === outage.siteId);
      return site ? [{ siteName: site.name, outage }] : [];
    }),
  };
}

function dayKind(day: string, total: number, failed: number, outages: Outage[]): Day['kind'] {
  if (total === 0) return 'no_data';
  if (failed === 0) return 'clear';
  const inOutage = outages.some(
    outage => toDay(outage.startedAt) <= day && (outage.status === 'open' || day <= toDay(outage.endedAt))
  );
  return inOutage ? 'outage' : 'missed';
}
