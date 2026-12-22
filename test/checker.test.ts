import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { checkSite } from '../src/checker.ts';
import { startFakeSite } from './fake-site.ts';

let site: Awaited<ReturnType<typeof startFakeSite>>;
let otherSite: Awaited<ReturnType<typeof startFakeSite>>;
const requests: string[] = [];

before(async () => {
  otherSite = await startFakeSite((_, reply) => reply.end('other'));
  site = await startFakeSite((request, reply) => {
    requests.push(`${request.method} ${request.url}`);
    const redirect = (location: string) => reply.writeHead(302, { location }).end();
    switch (request.url) {
      case '/ok':
        return reply.end('fine');
      case '/missing':
        return reply.writeHead(404).end();
      case '/broken':
        return reply.writeHead(500).end();
      case '/moved':
        return redirect('/ok');
      case '/moved-to-broken':
        return redirect('/broken');
      case '/moved-away':
        return redirect(otherSite.url);
      case '/loop':
        return redirect('/loop');
      case '/hang':
        return; // Never answers
    }
  });
});

after(() => Promise.all([site.stop(), otherSite.stop()]));

async function check(path: string, timeoutMs = 2000) {
  const { result, httpStatus } = await checkSite({ id: 'fake', name: 'Fake', url: site.url + path }, timeoutMs);
  return { result, httpStatus };
}

test('a 200 passes, with one GET and a measured time', async () => {
  requests.length = 0;
  const started = Date.now();
  const outcome = await checkSite({ id: 'fake', name: 'Fake', url: `${site.url}/ok` }, 2000);
  assert.equal(outcome.result, 'ok');
  assert.equal(outcome.httpStatus, 200);
  assert.ok(outcome.checkedAt.getTime() >= started);
  assert.ok(outcome.responseMs >= 0 && outcome.responseMs < 2000);
  assert.deepEqual(requests, ['GET /ok']);
});

test('4xx and 5xx answers fail with their status', async () => {
  assert.deepEqual(await check('/missing'), { result: 'http_error', httpStatus: 404 });
  assert.deepEqual(await check('/broken'), { result: 'http_error', httpStatus: 500 });
});

test('a site that never answers times out', async () => {
  const started = Date.now();
  assert.deepEqual(await check('/hang', 150), { result: 'timeout', httpStatus: null });
  assert.ok(Date.now() - started < 1500);
});

test('a redirect on the same site is followed to its final answer', async () => {
  assert.deepEqual(await check('/moved'), { result: 'ok', httpStatus: 200 });
  assert.deepEqual(await check('/moved-to-broken'), { result: 'http_error', httpStatus: 500 });
});

test('a redirect to another site fails, even though that site answers', async () => {
  assert.deepEqual(await check('/moved-away'), { result: 'bad_redirect', httpStatus: 302 });
});

test('a redirect loop fails after four requests', async () => {
  requests.length = 0;
  assert.deepEqual(await check('/loop'), { result: 'bad_redirect', httpStatus: 302 });
  assert.equal(requests.length, 4);
});

test('a refused connection is unreachable, not a timeout', async () => {
  const gone = await startFakeSite(() => {});
  await gone.stop();
  const outcome = await checkSite({ id: 'gone', name: 'Gone', url: gone.url }, 2000);
  assert.equal(outcome.result, 'unreachable');
});
