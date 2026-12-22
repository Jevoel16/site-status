# Security

Items from my security checklist that apply here. There are no accounts, forms, uploads, cookies or webhooks, so the items about those don't.

| Item                     | How                                                                                                          |
| ------------------------ | ------------------------------------------------------------------------------------------------------------ |
| Secrets on the server    | The database address is an environment variable. Errors name the missing key, never its value                |
| SQL injection            | Every value goes through a placeholder in [src/store.ts](../src/store.ts)                                     |
| XSS                      | Values are escaped, and the CSP allows only this site's files plus one script by hash                        |
| Security headers         | CSP with `frame-ancestors 'none'`, HSTS, `nosniff`, Referrer-Policy, Permissions-Policy                      |
| Requests the server makes | Only addresses in [src/sites.ts](../src/sites.ts), and redirects can't leave their origin                   |
| Load                     | Vercel caches the page for 60 seconds. Queries time out after 8 seconds                                      |
| Database permissions     | In production the page's user can only read, and the checker's user can't delete or change tables             |
| Errors                   | Visitors get a plain 503 page without details                                                                |
| Dependencies and secrets | `npm audit` and gitleaks run in CI. Actions are pinned to a commit                                           |

There is no rate limit on requests that skip the cache, such as addresses that don't exist. Those answer without touching the database, except `/health`, which runs `SELECT 1`.
