import { createApp } from '../src/app.ts';
import { readDatabaseConfig, readSiteUrl } from '../src/config.ts';
import { sites } from '../src/sites.ts';
import { createStore } from '../src/store.ts';

const handle = createApp({ store: createStore(readDatabaseConfig()), sites, siteUrl: readSiteUrl() });

export default { fetch: handle };
