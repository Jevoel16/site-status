import type { FailureReason } from './checker.ts';
import { escapeHtml } from './html.ts';
import type { SiteStatus } from './site-state.ts';
import { CHECK_INTERVAL_MINUTES, HISTORY_DAYS } from './sites.ts';
import type { CheckerState, Day, OutageView, SiteView, StatusPage } from './status-page.ts';
import { formatClock, formatDateTime, formatDay, formatDuration, toDay } from './time.ts';

export function renderStatus(page: StatusPage): string {
  const stale = page.checker.status === 'stopped';
  return `<h1>${escapeHtml(headline(page))}</h1>
<p class="checker"><span class="mark mark-${page.checker.status}" aria-hidden="true"></span><span>${checkerLine(page.checker)}</span></p>

<section aria-labelledby="sites-heading">
<h2 id="sites-heading" class="visually-hidden">Sites</h2>
<ul class="sites">
${page.sites.map(site => renderSite(site, stale)).join('\n')}
</ul>
${renderLegend(page.sites)}
</section>

<section class="outages" aria-labelledby="outages-heading">
<h2 id="outages-heading">Outages in the last ${HISTORY_DAYS} days</h2>
${renderOutages(page)}
</section>
${page.checker.status === 'not_started' ? '' : renderDailyTable(page.sites)}`;
}

export function headline({ checker, sites }: StatusPage): string {
  switch (checker.status) {
    case 'not_started':
      return 'No checks yet';
    case 'stopped':
      return `No fresh data since ${formatDateTime(checker.lastCheckedAt)}`;
    case 'running': {
      const named = (status: SiteStatus) => sites.filter(view => view.state.status === status).map(v => v.site.name);
      const down = named('down');
      const suspected = named('suspected');
      const up = named('up');
      if (down.length === 1) return `${down[0]} is down`;
      if (down.length > 1) return `${down.length} of ${sites.length} sites are down`;
      if (suspected.length === 1) return `${suspected[0]} missed a check`;
      if (suspected.length > 1) return `${suspected.length} of ${sites.length} sites missed a check`;
      if (up.length < sites.length) return `${up.length} of ${sites.length} sites are up`;
      return up.length === 1 ? `${up[0]} is up` : `All ${up.length} sites are up`;
    }
  }
}

function checkerLine(checker: CheckerState): string {
  switch (checker.status) {
    case 'not_started':
      return `The checker hasn't run. Results show up here after its first run.`;
    case 'running':
      return `The checker is running. Last check ${time(checker.lastCheckedAt)}, next one due around ${time(checker.nextDueAt, formatClock)} Philippine time.`;
    case 'stopped':
      return `The checker has stopped. Everything below is from its last check, not from now.`;
  }
}

function renderSite({ site, state, lastResponseMs, days, uptime }: SiteView, stale: boolean): string {
  const facts = [];
  if (uptime !== null) facts.push(['Uptime', formatUptime(uptime)]);
  if (state.status === 'up' && lastResponseMs !== null) facts.push(['Response', `${lastResponseMs} ms`]);
  if ('firstFailure' in state) {
    facts.push(['Problem', shortReason(state.firstFailure.reason, state.firstFailure.httpStatus)]);
  }
  return `<li class="site">
<div class="site-name">
<h3><a href="${escapeHtml(site.url)}">${escapeHtml(site.name)}</a></h3>
<p class="state"><span class="mark mark-${stale ? 'unknown' : state.status}" aria-hidden="true"></span><span>${stateLabel(state, stale)}</span></p>
</div>
<div class="history" role="img" aria-label="${escapeHtml(historyLabel(days))}">${days.map(renderDay).join('')}</div>
<dl>${facts.map(([term, value]) => `<div><dt>${term}</dt><dd>${value}</dd></div>`).join('')}</dl>
</li>`;
}

function stateLabel(state: SiteView['state'], stale: boolean): string {
  switch (state.status) {
    case 'unknown':
      return 'No data yet';
    case 'up':
      return stale ? 'Was up' : 'Up';
    case 'suspected':
      return stale ? 'Had missed a check' : 'Missed a check';
    case 'down':
      return `${stale ? 'Was down' : 'Down'} since ${time(state.firstFailure.at)}`;
  }
}

const dayKinds: Record<Day['kind'], string> = {
  clear: 'No failed checks',
  missed: 'Missed a check',
  outage: 'Outage',
  no_data: 'No data',
};

function renderDay({ day, kind, total, failed }: Day): string {
  const detail = total === 0 ? '' : `, ${failed} of ${total} checks failed`;
  return `<span class="day day-${kind}" title="${formatDay(day)}: ${dayKinds[kind]}${detail}"></span>`;
}

function historyLabel(days: Day[]): string {
  const daysOf = (kind: Day['kind']) => days.filter(day => day.kind === kind).map(({ day }) => formatDay(day));
  const outage = daysOf('outage');
  const missed = daysOf('missed');
  const checked = days.length - daysOf('no_data').length;
  if (checked === 0) return `Last ${days.length} days: no data`;
  return [
    `Last ${days.length} days, ${checked} with checks`,
    outage.length > 0 ? `outage on ${outage.join(', ')}` : 'no outages',
    ...(missed.length > 0 ? [`missed checks on ${missed.join(', ')}`] : []),
  ].join('; ');
}

function renderLegend([first]: SiteView[]): string {
  if (!first) return '';
  const items = Object.entries(dayKinds)
    .map(([kind, label]) => `<li><span class="day day-${kind}" aria-hidden="true"></span>${label}</li>`)
    .join('');
  return `<div class="legend"><p>One bar per day, ${formatDay(first.days[0]!.day)} to today</p><ul>${items}</ul></div>`;
}

function renderOutages({ checker, outages }: StatusPage): string {
  if (checker.status === 'not_started') return '<p>Nothing recorded yet.</p>';
  if (outages.length === 0) return '<p>None. Every failed check was back to normal by the next one.</p>';
  return `<p>Times are when a check noticed, so they can be up to ${CHECK_INTERVAL_MINUTES} minutes late, or more after a delayed run.</p>
<ol>
${outages.map(outage => `<li>${outageSentence(outage)}</li>`).join('\n')}
</ol>`;
}

export function outageSentence({ siteName, outage }: OutageView): string {
  const name = `<strong>${escapeHtml(siteName)}</strong>`;
  const reason = longReason(outage.reason, outage.httpStatus);
  switch (outage.status) {
    case 'open':
      return `${name} went down on ${time(outage.startedAt)} and isn't back yet. ${reason}`;
    case 'resolved': {
      const duration = formatDuration(outage.endedAt.getTime() - outage.startedAt.getTime());
      const sameDay = toDay(outage.startedAt) === toDay(outage.endedAt);
      const end = time(outage.endedAt, sameDay ? formatClock : formatDateTime);
      return `${name} was down for ${duration}, from ${time(outage.startedAt)} to ${end}. ${reason}`;
    }
  }
}

function shortReason(reason: FailureReason, httpStatus: number | null): string {
  switch (reason) {
    case 'timeout':
      return 'Timed out';
    case 'http_error':
      return `Error ${httpStatus}`;
    case 'bad_redirect':
      return 'Wrong redirect';
    case 'unreachable':
      return 'No connection';
  }
}

function longReason(reason: FailureReason, httpStatus: number | null): string {
  switch (reason) {
    case 'timeout':
      return 'It took too long to answer.';
    case 'http_error':
      return `It answered with error ${httpStatus}.`;
    case 'bad_redirect':
      return 'It redirected somewhere it shouldn’t.';
    case 'unreachable':
      return 'The connection failed.';
  }
}

function renderDailyTable(sites: SiteView[]): string {
  const days = sites[0]?.days.filter((_, index) => sites.some(({ days }) => days[index]!.total > 0)) ?? [];
  const cell = ({ days }: SiteView, day: string) => {
    const { total, failed } = days.find(entry => entry.day === day)!;
    return `<td>${total === 0 ? 'No data' : `${failed} of ${total}`}</td>`;
  };
  return `<details class="daily">
<summary>Failed checks per day, as a table</summary>
<div class="table-wrapper" tabindex="0" role="region" aria-label="Failed checks per day">
<table>
<thead><tr><th scope="col">Day</th>${sites.map(({ site }) => `<th scope="col">${escapeHtml(site.name)}</th>`).join('')}</tr></thead>
<tbody>
${days
  .toReversed()
  .map(({ day }) => `<tr><th scope="row">${formatDay(day)}</th>${sites.map(site => cell(site, day)).join('')}</tr>`)
  .join('\n')}
</tbody>
</table>
</div>
</details>`;
}

/** Rounded down, so a site with any failed check never shows 100%. */
export function formatUptime(uptime: number): string {
  const percent = Math.floor(uptime * 10_000 + 1e-6) / 100;
  return `${percent === 100 ? '100' : percent.toFixed(2)}%`;
}

function time(date: Date, format: (date: Date) => string = formatDateTime): string {
  return `<time datetime="${date.toISOString()}">${format(date)}</time>`;
}
