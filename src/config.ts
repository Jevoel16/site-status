export interface DatabaseConfig {
  url: string;
  tls: boolean;
}

type Env = Record<string, string | undefined>;

/** Fails at startup with the name of the missing key, never its value. */
export function readDatabaseConfig(env: Env = process.env): DatabaseConfig {
  const url = env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set. The keys are listed in .env.example.');
  if (URL.parse(url)?.protocol !== 'mysql:') throw new Error('DATABASE_URL must start with mysql://');
  const tls = env.DATABASE_TLS ?? 'false';
  if (tls !== 'true' && tls !== 'false') throw new Error('DATABASE_TLS must be true or false.');
  return { url, tls: tls === 'true' };
}

/** The public address without a trailing slash, for canonical links and the sitemap. */
export function readSiteUrl(env: Env = process.env): string {
  const url = URL.parse(env.SITE_URL ?? '');
  if (!url?.protocol.startsWith('http')) {
    throw new Error('SITE_URL must be a full address, for example http://localhost:3020');
  }
  return url.origin;
}

export function readPort(env: Env = process.env): number {
  const port = Number(env.PORT ?? 3020);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be a number from 1 to 65535.');
  return port;
}
