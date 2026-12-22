/** Safe to run again on an existing database. TiDB reads the CHECK rules but only enforces them when told to. */
export const schema = [
  `CREATE TABLE IF NOT EXISTS sites (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    status ENUM('unknown', 'up', 'suspected', 'down') NOT NULL DEFAULT 'unknown',
    last_checked_at DATETIME(3) NULL,
    first_failure_at DATETIME(3) NULL,
    first_failure_reason ENUM('timeout', 'http_error', 'bad_redirect', 'unreachable') NULL,
    first_failure_http_status SMALLINT UNSIGNED NULL,
    CONSTRAINT sites_checked CHECK ((status = 'unknown') = (last_checked_at IS NULL)),
    CONSTRAINT sites_failure CHECK (
      (status IN ('suspected', 'down')) = (first_failure_at IS NOT NULL AND first_failure_reason IS NOT NULL)
    )
  )`,
  `CREATE TABLE IF NOT EXISTS checks (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    site_id VARCHAR(64) NOT NULL,
    checked_at DATETIME(3) NOT NULL,
    result ENUM('ok', 'timeout', 'http_error', 'bad_redirect', 'unreachable') NOT NULL,
    http_status SMALLINT UNSIGNED NULL,
    response_ms INT UNSIGNED NOT NULL,
    UNIQUE KEY checks_site_time (site_id, checked_at),
    KEY checks_time (checked_at, site_id, result),
    CONSTRAINT checks_site FOREIGN KEY (site_id) REFERENCES sites (id)
  )`,
  `CREATE TABLE IF NOT EXISTS outages (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    site_id VARCHAR(64) NOT NULL,
    status ENUM('open', 'resolved') NOT NULL DEFAULT 'open',
    started_at DATETIME(3) NOT NULL,
    ended_at DATETIME(3) NULL,
    reason ENUM('timeout', 'http_error', 'bad_redirect', 'unreachable') NOT NULL,
    http_status SMALLINT UNSIGNED NULL,
    UNIQUE KEY outages_site_start (site_id, started_at),
    KEY outages_start (started_at),
    KEY outages_end (status, ended_at),
    CONSTRAINT outages_site FOREIGN KEY (site_id) REFERENCES sites (id),
    CONSTRAINT outages_resolved CHECK ((status = 'open') = (ended_at IS NULL))
  )`,
];
