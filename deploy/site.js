// WRLD.AI design system site: theme, copy buttons, menu and header.
// Loaded in <head> without defer, so the theme is set before the first paint.

const THEME_KEY = 'wrld-ai-theme';
// The surface-0 token of each theme. Not read from the page, because the
// stylesheets may still be loading.
const BROWSER_COLORS = { dark: '#0F0F0F', light: '#FFFFFF' };
const root = document.documentElement;

// Storage can be blocked. The theme then lasts until the page is closed.
function savedTheme() {
  try {
    return localStorage.getItem(THEME_KEY);
  } catch {
    return null;
  }
}

function saveTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Nothing to do: the page itself already shows the new theme.
  }
}

function firstTheme() {
  const saved = savedTheme();
  if (saved === 'dark' || saved === 'light') return saved;
  return matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

function showTheme(theme) {
  root.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').content = BROWSER_COLORS[theme];
}

function toggleTheme() {
  showTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');
  saveTheme(root.dataset.theme);
}

showTheme(firstTheme());

document.addEventListener('DOMContentLoaded', () => {
  setUpThemeToggle();
  setUpCopyButtons();
  setUpMenu();
  setUpHeader();
});

function setUpThemeToggle() {
  const button = document.querySelector('[data-theme-toggle]');
  const showState = () => button?.setAttribute('aria-pressed', String(root.dataset.theme === 'light'));
  showState();
  button?.addEventListener('click', () => {
    toggleTheme();
    showState();
  });
}

// data-copy holds the text, or data-copy-from the id of the element that does.
function setUpCopyButtons() {
  const status = document.querySelector('[data-copy-status]');
  for (const button of document.querySelectorAll('[data-copy], [data-copy-from]')) {
    const label = button.querySelector('[data-copy-label]');
    const idle = label.textContent;
    let timer;
    button.addEventListener('click', async () => {
      const { copy, copyFrom } = button.dataset;
      let result = 'Copied';
      try {
        await navigator.clipboard.writeText(copy ?? document.getElementById(copyFrom).textContent);
      } catch {
        result = 'Copy failed';
      }
      label.textContent = result;
      status.textContent = copy ? `${result}: ${copy}` : result;
      clearTimeout(timer);
      timer = setTimeout(() => {
        label.textContent = idle;
        status.textContent = '';
      }, 2000);
    });
  }
}

// The phone menu is a native popover: opening, Escape and outside taps need no
// script. It also has to close when a link leads to a section it covers, and
// when keyboard focus moves on to something behind it.
function setUpMenu() {
  const menu = document.getElementById('menu');
  const close = () => menu.matches(':popover-open') && menu.hidePopover();
  menu?.addEventListener('click', (event) => {
    if (event.target.closest('a')) close();
  });
  document.addEventListener('focusin', (event) => {
    if (menu && !event.target.closest('#menu, [popovertarget="menu"]')) close();
  });
}

function setUpHeader() {
  const header = document.querySelector('[data-header]');
  const update = () => header?.toggleAttribute('data-scrolled', window.scrollY > 8);
  update();
  window.addEventListener('scroll', update, { passive: true });
}
