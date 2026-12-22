import { createHash } from 'node:crypto';

export const escapeHtml = (text: string) => text.replace(/[&<>"']/g, character => `&#${character.charCodeAt(0)};`);

/** Runs before first paint so a saved theme doesn't flash. The rest of the picker is in public/theme.js. */
const themeScript =
  "try{const t=localStorage.getItem('theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch{}";

const themeScriptHash = createHash('sha256').update(themeScript).digest('base64');

export const securityHeaders = {
  'content-security-policy': [
    "default-src 'none'",
    `script-src 'self' 'sha256-${themeScriptHash}'`,
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self'",
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; '),
  'strict-transport-security': 'max-age=63072000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
};

const themes = [
  {
    value: 'system',
    label: 'System',
    icon: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  },
  {
    value: 'light',
    label: 'Light',
    icon: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  },
  { value: 'dark', label: 'Dark', icon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z"/>' },
];

const themePicker = `<div class="theme-picker" role="group" aria-label="Theme">
${themes
  .map(
    ({ value, label, icon }) =>
      `<button type="button" data-theme-choice="${value}" aria-label="${label}" title="${label}" aria-pressed="${value === 'system'}"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">${icon}</svg></button>`
  )
  .join('\n')}
</div>`;

export interface PageOptions {
  siteUrl: string;
  title: string;
  description: string;
  main: string;
  /** The page's own path. Null for error pages, which stay out of search results. */
  path: '/' | '/privacy' | null;
}

export function renderLayout({ siteUrl, title, description, main, path }: PageOptions): string {
  const meta = {
    title: escapeHtml(title),
    description: escapeHtml(description),
    url: escapeHtml(`${siteUrl}${path ?? '/'}`),
  };
  const structuredData = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: title,
    description,
    url: `${siteUrl}${path ?? '/'}`,
    author: { '@type': 'Person', name: 'Sprucetrap', url: 'https://github.com/Jevoel16' },
  }).replaceAll('<', '\\u003c');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${meta.title}</title>
<meta name="description" content="${meta.description}">
${
  path
    ? `<link rel="canonical" href="${meta.url}">
<meta property="og:type" content="website">
<meta property="og:title" content="${meta.title}">
<meta property="og:description" content="${meta.description}">
<meta property="og:url" content="${meta.url}">
<meta property="og:image" content="${escapeHtml(siteUrl)}/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Status page listing seven sites with 60 days of history each">
<meta name="twitter:card" content="summary_large_image">
<script type="application/ld+json">${structuredData}</script>`
    : '<meta name="robots" content="noindex">'
}
<script>${themeScript}</script>
<link rel="preload" href="/fonts/bricolage-grotesque-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/styles.css">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<script type="module" src="/theme.js"></script>
</head>
<body>
<a class="skip-link" href="#main">Skip to content</a>
<header class="site-header">
<a class="brand" href="/">Sprucetrap site status</a>
${themePicker}
</header>
<main id="main">
${main}
</main>
<footer class="site-footer">
<nav aria-label="About this site"><a href="/privacy"${path === '/privacy' ? ' aria-current="page"' : ''}>Privacy</a></nav>
<p>Your theme choice is saved in this browser.</p>
<p>Built by <a href="https://github.com/Jevoel16">Sprucetrap</a>. <a href="https://github.com/Jevoel16/site-status/blob/main/LICENSE">License</a></p>
</footer>
</body>
</html>
`;
}
