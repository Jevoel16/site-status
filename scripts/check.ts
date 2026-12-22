import { readDatabaseConfig } from '../src/config.ts';
import { runChecks } from '../src/run-checks.ts';
import { CHECK_TIMEOUT_MS, sites } from '../src/sites.ts';
import { createStore } from '../src/store.ts';

// A site being down is a result, not a script failure. This exits with an error only when it can't store results.
const store = createStore(readDatabaseConfig());
try {
  for (const { site, check, status } of await runChecks(store, sites, CHECK_TIMEOUT_MS)) {
    console.log(`${site.id}: ${check.result} ${check.httpStatus ?? '-'} in ${check.responseMs} ms, now ${status}`);
  }
} finally {
  await store.close();
}
