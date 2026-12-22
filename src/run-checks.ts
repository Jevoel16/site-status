import { checkSite } from './checker.ts';
import type { Check } from './checker.ts';
import { transition } from './site-state.ts';
import type { SiteStatus } from './site-state.ts';
import type { Site } from './sites.ts';
import type { Store } from './store.ts';

export interface RunResult {
  site: Site;
  check: Check;
  /** `ignored` when a newer check was already stored. */
  status: SiteStatus | 'ignored';
}

/** Checks every site at the same time, then stores each result. */
export function runChecks(store: Store, sites: readonly Site[], timeoutMs: number): Promise<RunResult[]> {
  return Promise.all(
    sites.map(async site => {
      const check = await checkSite(site, timeoutMs);
      return { site, check, status: await recordCheck(store, site.id, check) };
    })
  );
}

/** The check, the new state and the outage change are saved together or not at all. */
export function recordCheck(store: Store, siteId: string, check: Check): Promise<RunResult['status']> {
  return store.withSite(siteId, async tx => {
    const change = transition(await tx.readState(), check);
    if (!change.accepted) return 'ignored';

    await tx.addCheck(check);
    await tx.saveState(change.next);
    if (change.effect.type === 'open_outage') await tx.openOutage(change.effect.firstFailure);
    if (change.effect.type === 'close_outage') await tx.closeOutage(change.effect.endedAt);
    return change.next.status;
  });
}
