import { readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { createApp } from './app.ts';
import { readDatabaseConfig, readPort, readSiteUrl } from './config.ts';
import { sites } from './sites.ts';
import { createStore } from './store.ts';

const types: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

// Vercel serves public/ itself. Locally, only files listed at startup can be requested.
const publicFiles = new Set(
  readdirSync('public', { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => `${entry.parentPath}/${entry.name}`.replaceAll('\\', '/').replace(/^public/, ''))
);

const port = readPort();
const store = createStore(readDatabaseConfig());
const handle = createApp({ store, sites, siteUrl: readSiteUrl() });

const server = createServer(async (request, reply) => {
  const path = request.url?.split('?')[0] ?? '/';
  if (publicFiles.has(path)) {
    reply.setHeader('content-type', types[extname(path)] ?? 'application/octet-stream');
    reply.setHeader('x-content-type-options', 'nosniff');
    reply.end(readFileSync(`public${path}`));
    return;
  }
  const url = URL.parse(path, `http://localhost:${port}`) ?? new URL(`http://localhost:${port}/not-found`);
  const response = await handle(new Request(url, { method: request.method === 'TRACE' ? 'POST' : request.method }));
  reply.writeHead(response.status, Object.fromEntries(response.headers));
  reply.end(await response.text());
});

server.listen(port, () => console.log(`Status page on http://localhost:${port}`));

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    server.close();
    void store.close();
  });
}
