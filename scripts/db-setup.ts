import { readDatabaseConfig } from '../src/config.ts';
import { createStore } from '../src/store.ts';

const store = createStore(readDatabaseConfig());
try {
  await store.setUp();
  console.log('Tables are ready.');
} finally {
  await store.close();
}
