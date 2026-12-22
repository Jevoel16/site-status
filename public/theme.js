/** Anything but a saved light or dark means "follow the device". */
export function parseTheme(/** @type {string | null | undefined} */ value) {
  return value === 'light' || value === 'dark' ? value : 'system';
}

function readTheme() {
  try {
    return parseTheme(localStorage.getItem('theme'));
  } catch {
    return 'system';
  }
}

/** @param {'system' | 'light' | 'dark'} theme */
function applyTheme(theme) {
  if (theme === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  for (const button of document.querySelectorAll('[data-theme-choice]')) {
    button.setAttribute('aria-pressed', String(button.getAttribute('data-theme-choice') === theme));
  }
}

/** @param {'system' | 'light' | 'dark'} theme */
function saveTheme(theme) {
  try {
    if (theme === 'system') localStorage.removeItem('theme');
    else localStorage.setItem('theme', theme);
  } catch {
    // Storage can be blocked. The theme still applies to this page.
  }
}

if (typeof document !== 'undefined') {
  applyTheme(readTheme());
  document.addEventListener('click', event => {
    const button = event.target instanceof Element ? event.target.closest('[data-theme-choice]') : null;
    if (!button) return;
    const theme = parseTheme(button.getAttribute('data-theme-choice'));
    saveTheme(theme);
    applyTheme(theme);
  });
}
