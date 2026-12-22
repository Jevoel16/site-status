# State machines

## Site

Owned by `transition` in [src/site-state.ts](../src/site-state.ts). Stored in the `sites` table.

| State       | Meaning                             | Data it holds             |
| ----------- | ----------------------------------- | ------------------------- |
| `unknown`   | Never checked                       | none                      |
| `up`        | The last check passed               | last check                |
| `suspected` | One check failed, not confirmed yet | last check, first failure |
| `down`      | Two or more checks failed in a row  | last check, first failure |

Each check is one of two events: passed or failed.

| From        | Passed                  | Failed                                         |
| ----------- | ----------------------- | ---------------------------------------------- |
| `unknown`   | `up`                    | `suspected`                                    |
| `up`        | `up`                    | `suspected`                                    |
| `suspected` | `up`                    | `down`, opens an outage from the first failure |
| `down`      | `up`, closes the outage | `down`                                         |

Rejected: a check that isn't newer than the last one stored. It is ignored and not saved, because two overlapping runs can finish out of order.

## Outage

Owned by `openOutage` and `closeOutage` in [src/store.ts](../src/store.ts). Stored in the `outages` table.

| From       | Event                        | To         |
| ---------- | ---------------------------- | ---------- |
| (none)     | second failed check in a row | `open`     |
| `open`     | passed check                 | `resolved` |
| `resolved` | anything                     | rejected   |

The change runs in the same transaction as the site's, so a site is `down` exactly while it has an open outage.

## Checker

Owned by `checkerState` in [src/status-page.ts](../src/status-page.ts). Worked out on each page load from the newest check, never stored. A checker that has stopped can't record that it stopped.

| State         | When                                       | The page shows                     |
| ------------- | ------------------------------------------ | ---------------------------------- |
| `not_started` | No check exists                            | "No checks yet"                    |
| `running`     | The newest check is 45 minutes old or less | Current states                     |
| `stopped`     | The newest check is older than that        | "No fresh data since…", past tense |
