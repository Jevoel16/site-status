import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { parseTheme } from '../public/theme.js';
import { readDatabaseConfig, readPort, readSiteUrl } from '../src/config.ts';
import { privacyPage } from '../src/render-privacy.ts';
import { sites } from '../src/sites.ts';
import { connectionOptions } from '../src/store.ts';

test('a missing or wrong setting stops startup and names the key', () => {
  assert.throws(() => readDatabaseConfig({}), /DATABASE_URL is not set/);
  assert.throws(() => readDatabaseConfig({ DATABASE_URL: 'postgres://db/x' }), /mysql:/);
  assert.throws(() => readDatabaseConfig({ DATABASE_URL: 'mysql://db/x', DATABASE_TLS: 'yes' }), /DATABASE_TLS/);
  assert.throws(() => readSiteUrl({ SITE_URL: 'status.example.com' }), /SITE_URL/);
  assert.throws(() => readPort({ PORT: 'abc' }), /PORT/);
});

test('settings are read, and SITE_URL loses its trailing slash', () => {
  const config = readDatabaseConfig({ DATABASE_URL: 'mysql://db/x', DATABASE_TLS: 'true' });
  assert.deepEqual(config, { url: 'mysql://db/x', tls: true });
  assert.equal(readSiteUrl({ SITE_URL: 'https://status.example.com/' }), 'https://status.example.com');
  assert.equal(readPort({}), 3020);
});

test('every monitored site has its own id and an https address', () => {
  assert.equal(new Set(sites.map(site => site.id)).size, sites.length);
  for (const site of sites) assert.equal(new URL(site.url).protocol, 'https:');
});

test('any saved theme other than light or dark means system', () => {
  assert.equal(parseTheme('light'), 'light');
  assert.equal(parseTheme('dark'), 'dark');
  for (const value of ['system', '', 'Dark', null, undefined]) assert.equal(parseTheme(value), 'system');
});

test("the database's sign-in key is only accepted without TLS on this computer", () => {
  assert.equal(connectionOptions({ url: 'mysql://u@localhost/x', tls: false }).allowPublicKeyRetrieval, true);
  assert.equal(connectionOptions({ url: 'mysql://u@db.example.com/x', tls: false }).allowPublicKeyRetrieval, undefined);
  assert.ok(connectionOptions({ url: 'mysql://u@db.example.com/x', tls: true }).ssl);
});

test('the privacy page lists every storage key the theme script uses', () => {
  const script = readFileSync('public/theme.js', 'utf8');
  const keys = new Set([...script.matchAll(/localStorage\.\w+\('([^']+)'/g)].map(match => match[1]));
  assert.deepEqual([...keys], ['theme']);
  for (const key of keys) assert.ok(privacyPage.includes(`<code>${key}</code>`));
});
