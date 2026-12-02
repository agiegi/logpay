// 見た目の切り替え。端末の設定に合わせるか, 手で選ぶ
export type Theme = 'auto' | 'light' | 'dark';

const KEY = 'logpay_theme';

// 画面の縁の色。index.css の --bg と合わせる
const BAR_LIGHT = '#fafaf9';
const BAR_DARK = '#17161a';

export const THEME_OPTIONS: { value: Theme; label: string }[] = [
  { value: 'auto', label: '端末に合わせる' },
  { value: 'light', label: 'ライト' },
  { value: 'dark', label: 'ダーク' },
];

export function isTheme(value: unknown): value is Theme {
  return value === 'auto' || value === 'light' || value === 'dark';
}

// 記録とは別に持つ。端末ごとの設定なので書き出しには入れない
export function loadTheme(): Theme {
  try {
    const raw = localStorage.getItem(KEY);
    return isTheme(raw) ? raw : 'auto';
  } catch {
    return 'auto';
  }
}

export function saveTheme(theme: Theme): void {
  try {
    if (theme === 'auto') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, theme);
  } catch {
    // 保存できなくても切り替えは効くので, そのまま進む
  }
}

// 端末がダークかどうか。分からなければライト扱い
export function prefersDark(): boolean {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch {
    return false;
  }
}

export function resolveTheme(theme: Theme): 'light' | 'dark' {
  return theme === 'auto' ? (prefersDark() ? 'dark' : 'light') : theme;
}

// html に印を付ける。色は CSS 側がこの印を見て決める
export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  if (theme === 'auto') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', theme);

  setBarColor(resolveTheme(theme) === 'dark' ? BAR_DARK : BAR_LIGHT);
}

// ホーム画面から開いたときの上下の帯の色
function setBarColor(color: string): void {
  let meta = document.querySelector('meta[name="theme-color"]');
  if (meta === null) {
    meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', color);
}

// 「端末に合わせる」のときだけ, 端末側の切り替えに付いていく
export function watchSystemTheme(onChange: () => void): () => void {
  let mq: MediaQueryList;
  try {
    mq = window.matchMedia('(prefers-color-scheme: dark)');
  } catch {
    return () => {};
  }
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}
