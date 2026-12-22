import type { Site } from './sites.ts';

export type FailureReason = 'timeout' | 'http_error' | 'bad_redirect' | 'unreachable';

export type CheckOutcome =
  | { result: 'ok'; httpStatus: number }
  | { result: 'http_error' | 'bad_redirect'; httpStatus: number }
  | { result: 'timeout' | 'unreachable'; httpStatus: null };

export type Check = CheckOutcome & { checkedAt: Date; responseMs: number };

const MAX_REDIRECTS = 3;

/** One GET, timed until the response headers arrive. Never throws: every failure is a result. */
export async function checkSite(site: Site, timeoutMs: number): Promise<Check> {
  const checkedAt = new Date();
  const start = performance.now();
  const outcome = await request(site.url, AbortSignal.timeout(timeoutMs));
  return { ...outcome, checkedAt, responseMs: Math.round(performance.now() - start) };
}

async function request(siteUrl: string, signal: AbortSignal): Promise<CheckOutcome> {
  let url = new URL(siteUrl);
  const { origin } = url;
  try {
    for (let redirects = 0; ; redirects++) {
      const response = await fetch(url, {
        redirect: 'manual',
        signal,
        headers: { 'user-agent': 'site-status-checker/1.0' },
      });
      await response.body?.cancel();
      const httpStatus = response.status;
      const location = response.headers.get('location');

      if (httpStatus >= 400) return { result: 'http_error', httpStatus };
      if (httpStatus < 300 || !location) return { result: 'ok', httpStatus };

      // Stay on the same origin, so a parked or hijacked domain can't pass as "up"
      const next = URL.parse(location, url);
      if (next?.origin !== origin || redirects >= MAX_REDIRECTS) return { result: 'bad_redirect', httpStatus };
      url = next;
    }
  } catch {
    return { result: signal.aborted ? 'timeout' : 'unreachable', httpStatus: null };
  }
}
