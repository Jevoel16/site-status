# Decisions

## The checker runs on GitHub Actions

- **Problem:** something has to request the sites on a schedule, for free.
- **Options:** Vercel Cron (once a day on Hobby), Vercel Schedules (every 15 minutes on Hobby, in beta), GitHub Actions (every 5 minutes at best, free on public repos). Limits read on 23 December 2026.
- **Choice:** GitHub Actions, every 10 minutes. Most of the sites run on Vercel, so a checker on Vercel would go down with them.
- **Trade-off:** GitHub can start runs late or drop them, and turns the schedule off after 60 days without repo activity. The page treats data older than 45 minutes as stale and says so.

## Two failures in a row make an outage

- **Problem:** one slow answer or network hiccup would look like downtime.
- **Options:** retry straight away in the same run, or wait for the next run.
- **Choice:** wait for the next run. A retry one second later often hits the same hiccup. The outage is dated from the first failure, so no downtime is lost.
- **Trade-off:** an outage shorter than about 10 minutes shows as a missed check, or not at all.

## A redirect to another host is a failure

- **Problem:** an expired domain or a login wall redirects somewhere that answers 200.
- **Choice:** follow up to 3 redirects on the same origin and fail anything else. It also means the checker only ever requests hosts from the config file.
- **Trade-off:** the config needs each site's final address.

## The state is stored, not recalculated

- **Problem:** the current state could be worked out from the last two checks each time.
- **Choice:** store it in `sites` and lock that row during a change. Two overlapping runs then can't open the same outage twice.
- **Trade-off:** state and history could disagree if someone edits the tables by hand.

## No framework

- **Problem:** one page, no forms, no client state.
- **Options:** Next.js, Express, or plain Node.
- **Choice:** functions that return HTML strings, behind one `Request` to `Response` handler. The local server and Vercel both call it. The only browser script is the theme picker.
- **Trade-off:** escaping is manual, so `escapeHtml` wraps every value from the config. A second page with interaction would be the time to reconsider.

## MySQL

- **Problem:** checks and outages belong to a site, and the page needs counts per day.
- **Choice:** MySQL locally and TiDB when deployed. The daily history is one `GROUP BY`.
- **Trade-off:** about 1,000 rows a day are kept forever. After a year or two, old checks should be rolled up into daily totals.

## Known limits

- If GitHub's own network fails, every site looks down at once.
- A 200 answer counts as up, even if the page shows an error in its text.
