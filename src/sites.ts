export interface Site {
  /** Stored with every check, so never change it once the site has history. */
  id: string;
  name: string;
  url: string;
}

/** The sites to monitor. Use the final address: a redirect to another host counts as a failure. */
export const sites: readonly Site[] = [
  { id: 'portfolio', name: 'Portfolio', url: 'https://www.jevoelorbilla.dev/' },
  { id: 'gpa-calculator', name: 'GPA Calculator', url: 'https://gpa-calculator.jevoelorbilla.dev/' },
  { id: 'hati', name: 'Hati', url: 'https://hati.jevoelorbilla.dev/' },
  { id: 'cryp-cross', name: 'Cryp-Cross', url: 'https://cryp-cross.jevoelorbilla.dev/' },
  { id: 'rankit', name: 'RankIT', url: 'https://rankit.jevoelorbilla.dev/' },
  { id: 'hashbond', name: 'HashBond', url: 'https://hashbond.jevoelorbilla.dev/' },
  { id: 'itd112', name: 'PH Agro-Climate Viz', url: 'https://itd112.jevoelorbilla.dev/' },
];

export const CHECK_INTERVAL_MINUTES = 10;
export const CHECK_TIMEOUT_MS = 10_000;
/** GitHub often starts scheduled runs late, so a few missed runs are normal. */
export const STALE_AFTER_MINUTES = 45;
export const HISTORY_DAYS = 60;
