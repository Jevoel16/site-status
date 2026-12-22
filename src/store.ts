import mysql from 'mysql2/promise';
import type { ConnectionOptions, Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type { Check, FailureReason } from './checker.ts';
import type { DatabaseConfig } from './config.ts';
import { schema } from './schema.ts';
import type { FirstFailure, SiteState, SiteStatus } from './site-state.ts';

export type Outage = { siteId: string; startedAt: Date; reason: FailureReason; httpStatus: number | null } & (
  { status: 'open' } | { status: 'resolved'; endedAt: Date }
);

export interface DayCount {
  siteId: string;
  /** Calendar day in Philippine time, as YYYY-MM-DD. */
  day: string;
  total: number;
  failed: number;
}

export interface SiteRecord {
  siteId: string;
  state: SiteState;
  lastResponseMs: number | null;
}

interface SiteRow extends RowDataPacket {
  id: string;
  status: SiteStatus;
  last_checked_at: Date | null;
  first_failure_at: Date | null;
  first_failure_reason: FailureReason | null;
  first_failure_http_status: number | null;
}

interface OutageRow extends RowDataPacket {
  site_id: string;
  started_at: Date;
  ended_at: Date | null;
  reason: FailureReason;
  http_status: number | null;
}

const QUERY_TIMEOUT_MS = 8_000;

export type Store = ReturnType<typeof createStore>;
type SiteTransaction = ReturnType<typeof siteTransaction>;

export function connectionOptions({ url, tls }: DatabaseConfig): ConnectionOptions {
  const onThisComputer = ['localhost', '127.0.0.1'].includes(new URL(url).hostname);
  return {
    uri: url,
    timezone: 'Z',
    // MySQL 8 sends its public key to sign in without TLS. That is only safe when no network is involved.
    ...(onThisComputer && { allowPublicKeyRetrieval: true }),
    ...(tls && { ssl: { minVersion: 'TLSv1.2' } }),
  };
}

export function createStore(config: DatabaseConfig) {
  const pool = mysql.createPool({
    ...connectionOptions(config),
    connectionLimit: 5,
    connectTimeout: QUERY_TIMEOUT_MS,
  });

  return {
    close: () => pool.end(),

    async setUp(): Promise<void> {
      for (const statement of schema) await pool.query(statement);
    },

    async ping(): Promise<void> {
      await pool.query({ sql: 'SELECT 1', timeout: QUERY_TIMEOUT_MS });
    },

    /** Runs `work` with the site's row locked, so two checker runs can't both act on the same state. */
    async withSite<T>(siteId: string, work: (tx: SiteTransaction) => Promise<T>): Promise<T> {
      await pool.execute('INSERT IGNORE INTO sites (id) VALUES (?)', [siteId]);
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        const result = await work(siteTransaction(connection, siteId));
        await connection.commit();
        return result;
      } catch (error) {
        await connection.rollback();
        throw error;
      } finally {
        connection.release();
      }
    },

    listSites: () => listSites(pool),
    countChecksByDay: (since: Date) => countChecksByDay(pool, since),
    listOutages: (since: Date) => listOutages(pool, since),
  };
}

function siteTransaction(connection: PoolConnection, siteId: string) {
  return {
    async readState(): Promise<SiteState> {
      const [rows] = await connection.execute<SiteRow[]>('SELECT * FROM sites WHERE id = ? FOR UPDATE', [siteId]);
      return toState(rows[0]);
    },

    async saveState(state: SiteState): Promise<void> {
      const lastCheckedAt = state.status === 'unknown' ? null : state.lastCheckedAt;
      const failure = 'firstFailure' in state ? state.firstFailure : { at: null, reason: null, httpStatus: null };
      await connection.execute(
        `UPDATE sites SET status = ?, last_checked_at = ?, first_failure_at = ?,
           first_failure_reason = ?, first_failure_http_status = ? WHERE id = ?`,
        [state.status, lastCheckedAt, failure.at, failure.reason, failure.httpStatus, siteId]
      );
    },

    async addCheck(check: Check): Promise<void> {
      await connection.execute(
        'INSERT INTO checks (site_id, checked_at, result, http_status, response_ms) VALUES (?, ?, ?, ?, ?)',
        [siteId, check.checkedAt, check.result, check.httpStatus, check.responseMs]
      );
    },

    async openOutage(failure: FirstFailure): Promise<void> {
      await connection.execute('INSERT INTO outages (site_id, started_at, reason, http_status) VALUES (?, ?, ?, ?)', [
        siteId,
        failure.at,
        failure.reason,
        failure.httpStatus,
      ]);
    },

    /** Only an open outage can be resolved, so resolving twice is rejected. */
    async closeOutage(endedAt: Date): Promise<void> {
      const [result] = await connection.execute<ResultSetHeader>(
        "UPDATE outages SET status = 'resolved', ended_at = ? WHERE site_id = ? AND status = 'open'",
        [endedAt, siteId]
      );
      if (result.affectedRows !== 1) {
        throw new Error(`Expected one open outage for ${siteId}, found ${result.affectedRows}`);
      }
    },
  };
}

async function listSites(pool: Pool): Promise<SiteRecord[]> {
  const [rows] = await pool.query<(SiteRow & { response_ms: number | null })[]>({
    sql: `SELECT sites.*, checks.response_ms FROM sites
          LEFT JOIN checks ON checks.site_id = sites.id AND checks.checked_at = sites.last_checked_at`,
    timeout: QUERY_TIMEOUT_MS,
  });
  return rows.map(row => ({ siteId: row.id, state: toState(row), lastResponseMs: row.response_ms }));
}

async function countChecksByDay(pool: Pool, since: Date): Promise<DayCount[]> {
  const [rows] = await pool.query<(RowDataPacket & { siteId: string; day: string; total: number; failed: string })[]>(
    {
      sql: `SELECT site_id AS siteId, DATE_FORMAT(checked_at + INTERVAL 8 HOUR, '%Y-%m-%d') AS day,
              COUNT(*) AS total, SUM(result <> 'ok') AS failed
            FROM checks WHERE checked_at >= ? GROUP BY siteId, day`,
      timeout: QUERY_TIMEOUT_MS,
    },
    [since]
  );
  return rows.map(row => ({ siteId: row.siteId, day: row.day, total: row.total, failed: Number(row.failed) }));
}

async function listOutages(pool: Pool, since: Date): Promise<Outage[]> {
  const [rows] = await pool.query<OutageRow[]>(
    {
      sql: `SELECT site_id, started_at, ended_at, reason, http_status FROM outages
            WHERE status = 'open' OR ended_at >= ? ORDER BY started_at DESC LIMIT 500`,
      timeout: QUERY_TIMEOUT_MS,
    },
    [since]
  );
  return rows.map(row => {
    const base = {
      siteId: row.site_id,
      startedAt: row.started_at,
      reason: row.reason,
      httpStatus: row.http_status,
    };
    return row.ended_at ? { ...base, status: 'resolved', endedAt: row.ended_at } : { ...base, status: 'open' };
  });
}

function toState(row: SiteRow | undefined): SiteState {
  if (!row || row.status === 'unknown') return { status: 'unknown' };
  const { status, last_checked_at: lastCheckedAt, first_failure_at: at, first_failure_reason: reason } = row;
  if (!lastCheckedAt) throw new Error(`Site ${row.id} is ${status} but has no check time`);
  if (status === 'up') return { status, lastCheckedAt };
  if (!at || !reason) throw new Error(`Site ${row.id} is ${status} but has no first failure`);
  return { status, lastCheckedAt, firstFailure: { at, reason, httpStatus: row.first_failure_http_status } };
}
