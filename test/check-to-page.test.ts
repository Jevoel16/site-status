import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import mysql from 'mysql2/promise';
import type { Connection } from 'mysql2/promise';
import { createApp } from '../src/app.ts';
import type { Check } from '../src/checker.ts';
import { recordCheck, runChecks } from '../src/run-checks.ts';
import { connectionOptions, createStore } from '../src/store.ts';
import type { Store } from '../src/store.ts';
import { startFakeSite } from './fake-site.ts';

const url = process.env.TEST_DATABASE_URL;
if (!url && process.env.CI) throw new Error('CI must set TEST_DATABASE_URL');

test('check, stored result and page', { skip: !url && 'TEST_DATABASE_URL is not set' }, async t => {
  let store: Store;
  let db: Connection;
  let fake: Awaited<ReturnType<typeof startFakeSite>>;
  let answer = 200;

  before(async () => {
    // The tests empty the tables, so they refuse any database not named for it
    assert.match(new URL(url!).pathname, /_test$/, 'TEST_DATABASE_URL must name a database ending in _test');
    store = createStore({ url: url!, tls: false });
    await store.setUp();
    db = await mysql.createConnection(connectionOptions({ url: url!, tls: false }));
    for (const table of ['checks', 'outages', 'sites']) await db.query(`DELETE FROM ${table}`);
    fake = await startFakeSite((_, reply) => reply.writeHead(answer).end());
  });

  after(async () => {
    await fake?.stop();
    await db?.end();
    await store?.close();
  });

  const sites = () => [{ id: 'fake', name: 'Fake site', url: `${fake.url}/` }];
  const app = () => createApp({ store, sites: sites(), siteUrl: 'https://status.example.com' });
  const get = (path: string, init?: RequestInit) => app()(new Request(`http://localhost${path}`, init));
  const page = async () => (await get('/')).text();
  const run = async () => (await runChecks(store, sites(), 2000))[0]!.status;

  await t.test('no data yet', async () => {
    assert.match(await page(), /<h1>No checks yet<\/h1>/);
  });

  await t.test('a passing check is stored and shown', async () => {
    assert.equal(await run(), 'up');
    const html = await page();
    assert.match(html, /<h1>Fake site is up<\/h1>/);
    assert.match(html, /<dd>100%<\/dd>/);
  });

  await t.test('one failure is shown but opens no outage', async () => {
    answer = 503;
    assert.equal(await run(), 'suspected');
    assert.match(await page(), /<h1>Fake site missed a check<\/h1>/);
    assert.deepEqual((await db.query('SELECT * FROM outages'))[0], []);
  });

  await t.test('a second failure opens one outage, dated from the first', async () => {
    assert.equal(await run(), 'down');
    assert.equal(await run(), 'down');
    const html = await page();
    assert.match(html, /<h1>Fake site is down<\/h1>/);
    assert.match(html, /isn't back yet\. It answered with error 503/);
    const [rows] = await db.query(
      `SELECT outages.status, outages.started_at = MIN(checks.checked_at) AS from_first FROM outages
       JOIN checks ON checks.result <> 'ok' GROUP BY outages.id`
    );
    assert.deepEqual(rows, [{ status: 'open', from_first: 1 }]);
  });

  await t.test('a pass closes the outage', async () => {
    answer = 200;
    assert.equal(await run(), 'up');
    assert.match(await page(), /was down for 1 minute/);
    assert.deepEqual((await db.query('SELECT status FROM outages'))[0], [{ status: 'resolved' }]);
  });

  await t.test('a late check is ignored and not stored', async () => {
    const late: Check = { result: 'timeout', httpStatus: null, checkedAt: new Date(0), responseMs: 1 };
    assert.equal(await recordCheck(store, 'fake', late), 'ignored');
    assert.deepEqual((await db.query("SELECT COUNT(*) AS n FROM checks WHERE result = 'timeout'"))[0], [{ n: 0 }]);
  });

  await t.test('resolving an outage twice is rejected and rolls back', async () => {
    await assert.rejects(
      store.withSite('fake', tx => tx.closeOutage(new Date())),
      /found 0/
    );
  });

  await t.test('two overlapping failed runs open one outage', async () => {
    const failure = (minutes: number): Check => ({
      result: 'timeout',
      httpStatus: null,
      checkedAt: new Date(Date.now() + minutes * 60_000),
      responseMs: 1,
    });
    await recordCheck(store, 'overlap', failure(0));
    await Promise.all([recordCheck(store, 'overlap', failure(1)), recordCheck(store, 'overlap', failure(2))]);
    assert.deepEqual((await db.query("SELECT COUNT(*) AS n FROM outages WHERE site_id = 'overlap'"))[0], [{ n: 1 }]);
  });

  await t.test('old checks are shown as stale', async () => {
    await db.query('UPDATE sites SET last_checked_at = last_checked_at - INTERVAL 1 DAY');
    const html = await page();
    assert.match(html, /<h1>No fresh data since/);
    assert.match(html, /Was up/);
  });

  await t.test('other routes', async () => {
    assert.deepEqual(await (await get('/health')).json(), { status: 'ok' });
    assert.equal((await get('/nope')).status, 404);
    assert.equal((await get('/', { method: 'POST' })).status, 405);
    assert.match(await (await get('/robots.txt')).text(), /Sitemap: https:\/\/status\.example\.com\/sitemap\.xml/);
    assert.match(await (await get('/sitemap.xml')).text(), /<loc>https:\/\/status\.example\.com\/<\/loc>/);
    const privacy = await (await get('/privacy')).text();
    assert.match(privacy, /rel="canonical" href="https:\/\/status\.example\.com\/privacy"/);
    assert.match(await page(), /<a href="\/privacy">Privacy<\/a>/);
    const response = await get('/');
    assert.match(response.headers.get('content-security-policy')!, /default-src 'none'/);
    assert.equal(await (await get('/', { method: 'HEAD' })).text(), '');
  });
});

test('without a database the page and /health answer 503', async () => {
  const store = createStore({ url: 'mysql://nobody@127.0.0.1:1/none', tls: false });
  const handle = createApp({ store, sites: [], siteUrl: 'https://status.example.com' });
  const page = await handle(new Request('http://localhost/'));
  assert.equal(page.status, 503);
  assert.equal(page.headers.get('cache-control'), 'no-store');
  assert.match(await page.text(), /can’t load its data/);
  assert.equal((await handle(new Request('http://localhost/health'))).status, 503);
  await store.close();
});
