import { renderLayout, securityHeaders } from './html.ts';
import type { PageOptions } from './html.ts';
import { privacyPage } from './render-privacy.ts';
import { renderStatus } from './render-status.ts';
import type { Site } from './sites.ts';
import { loadStatusPage } from './status-page.ts';
import type { Store } from './store.ts';

interface AppOptions {
  store: Store;
  sites: readonly Site[];
  siteUrl: string;
}

/** Web-standard Request in, Response out, so the local server and Vercel run the same code. */
export function createApp({ store, sites, siteUrl }: AppOptions) {
  return async function handle(request: Request): Promise<Response> {
    try {
      const response = await route(new URL(request.url).pathname, request.method);
      return request.method === 'HEAD' ? new Response(null, response) : response;
    } catch (error) {
      console.error('Request failed:', error instanceof Error ? error.message : error);
      return html(503, {
        path: null,
        title: 'Status unavailable',
        description: 'The status page could not load its data.',
        main: `<h1>The status page can’t load its data</h1>
<p class="lead">This says nothing about the sites themselves. Try again in a minute.</p>
<p><a class="action" href="/">Try again</a></p>`,
      });
    }
  };

  async function route(path: string, method: string): Promise<Response> {
    if (method !== 'GET' && method !== 'HEAD') {
      return new Response('Method not allowed', { status: 405, headers: { ...securityHeaders, allow: 'GET, HEAD' } });
    }
    switch (path) {
      case '/': {
        const page = await loadStatusPage(store, sites, new Date());
        return html(200, {
          path: '/',
          title: 'Site status and outage history | Sprucetrap',
          description: `Current state, ${sites.length} sites, 60 days of uptime history and every outage, checked every 10 minutes.`,
          main: renderStatus(page),
        });
      }
      case '/privacy':
        return html(200, {
          path: '/privacy',
          title: 'Privacy | Sprucetrap site status',
          description: 'What this status page stores in your browser, what its host receives, and how to reach me.',
          main: privacyPage,
        });
      case '/health':
        return health();
      case '/robots.txt':
        return text(`User-agent: *\nAllow: /\n\nSitemap: ${siteUrl}/sitemap.xml\n`, 'text/plain');
      case '/sitemap.xml':
        return text(
          `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${siteUrl}/</loc></url><url><loc>${siteUrl}/privacy</loc></url></urlset>\n`,
          'application/xml'
        );
      default:
        return html(404, {
          path: null,
          title: 'Page not found',
          description: 'There is no page at this address.',
          main: `<h1>There’s no page here</h1>
<p><a class="action" href="/">See the site status</a></p>`,
        });
    }
  }

  async function health(): Promise<Response> {
    const headers = { ...securityHeaders, 'cache-control': 'no-store' };
    try {
      await store.ping();
      return Response.json({ status: 'ok' }, { headers });
    } catch {
      return Response.json({ status: 'database_unreachable' }, { status: 503, headers });
    }
  }

  function html(status: number, content: Omit<PageOptions, 'siteUrl'>): Response {
    return new Response(renderLayout({ siteUrl, ...content }), {
      status,
      headers: {
        ...securityHeaders,
        'content-type': 'text/html; charset=utf-8',
        // Vercel's cache answers repeat visits for a minute, so traffic never reaches the database directly
        'cache-control': status === 200 ? 'public, max-age=0, s-maxage=60' : 'no-store',
      },
    });
  }

  function text(body: string, type: string): Response {
    return new Response(body, {
      headers: {
        ...securityHeaders,
        'content-type': `${type}; charset=utf-8`,
        'cache-control': 'public, max-age=3600',
      },
    });
  }
}
