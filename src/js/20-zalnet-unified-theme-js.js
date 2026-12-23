
(function() {
const APP_ID = 'balju';
const PREF_KEY = 'zalnet_app_theme_pref';
const DEFAULT_ACCENT = '#14b8a6';
const DEFAULT_ACCENT_RGB = '20, 184, 166';
const DEFAULT_ICON_BG = 'linear-gradient(135deg, #2dd4bf 0%, #0d9488 100%)';
const DEFAULT_LIGHT_TEXT = '#0f766e';
const DEFAULT_DARK_TEXT = '#2dd4bf';

const PALETTE_BY_HEX = {
'#f97316': { iconBg: 'linear-gradient(135deg, #fb923c 0%, #ea580c 100%)', lightText: '#c2410c', darkText: '#fb923c' },
'#0ea5e9': { iconBg: 'linear-gradient(135deg, #38bdf8 0%, #0284c7 100%)', lightText: '#0369a1', darkText: '#38bdf8' },
'#8b5cf6': { iconBg: 'linear-gradient(135deg, #a78bfa 0%, #7c3aed 100%)', lightText: '#6d28d9', darkText: '#c4b5fd' },
'#10b981': { iconBg: 'linear-gradient(135deg, #34d399 0%, #059669 100%)', lightText: '#047857', darkText: '#34d399' },
'#f59e0b': { iconBg: 'linear-gradient(135deg, #fbbf24 0%, #d97706 100%)', lightText: '#b45309', darkText: '#fbbf24' },
'#14b8a6': { iconBg: 'linear-gradient(135deg, #2dd4bf 0%, #0d9488 100%)', lightText: '#0f766e', darkText: '#2dd4bf' },
'#6366f1': { iconBg: 'linear-gradient(135deg, #818cf8 0%, #4f46e5 100%)', lightText: '#4338ca', darkText: '#a5b4fc' },
'#f43f5e': { iconBg: 'linear-gradient(135deg, #fb7185 0%, #e11d48 100%)', lightText: '#be123c', darkText: '#fb7185' },
'#64748b': { iconBg: 'linear-gradient(135deg, #64748b 0%, #334155 100%)', lightText: '#334155', darkText: '#94a3b8' }
};
let launcherTheme = null;
function getSystemTheme() {
return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
}
function getSavedPref() {
try {
const v = window.localStorage.getItem(PREF_KEY);
return (v === 'light' || v === 'dark' || v === 'sync') ? v : 'sync';
} catch (_) { return 'sync'; }
}
function applyAccentVars(payload) {
const root = document.documentElement;
const accent = (payload && payload.accent) || DEFAULT_ACCENT;
const rgb = (payload && payload.accentRgb) || DEFAULT_ACCENT_RGB;
const matched = PALETTE_BY_HEX[String(accent).toLowerCase()];
const iconBg = (payload && payload.iconBg) || (matched && matched.iconBg) || DEFAULT_ICON_BG;
const lightText = (payload && payload.accentTextLight) || (matched && matched.lightText) || DEFAULT_LIGHT_TEXT;
const darkText = (payload && payload.accentTextDark) || (matched && matched.darkText) || DEFAULT_DARK_TEXT;
root.style.setProperty('--z-accent', accent);
root.style.setProperty('--z-accent-rgb', rgb);
root.style.setProperty('--z-icon-bg', iconBg);
root.style.setProperty('--z-accent-text-light', lightText);
root.style.setProperty('--z-accent-text-dark', darkText);
root.style.setProperty('--z-accent-text', root.classList.contains('zalnet-dark') ? darkText : lightText);
}
function syncToggleUI(pref) {
document.querySelectorAll('.zalnet-theme-opt').forEach((btn) => {
const active = btn.getAttribute('data-theme-pref') === pref;
btn.classList.toggle('is-active', active);
btn.setAttribute('aria-pressed', active ? 'true' : 'false');
});
}
function applyUnifiedTheme(prefOverride) {
const pref = prefOverride || getSavedPref();
const resolved = pref === 'sync' ? (launcherTheme || getSystemTheme()) : pref;
const isDark = resolved === 'dark';
const root = document.documentElement;
root.classList.toggle('zalnet-dark', isDark);
root.classList.toggle('zalnet-light', !isDark);
root.classList.toggle('dark', isDark);
root.setAttribute('data-zalnet-theme', resolved);
root.setAttribute('data-zalnet-pref', pref);
const lt = root.style.getPropertyValue('--z-accent-text-light') || DEFAULT_LIGHT_TEXT;
const dt = root.style.getPropertyValue('--z-accent-text-dark') || DEFAULT_DARK_TEXT;
root.style.setProperty('--z-accent-text', isDark ? dt : lt);
syncToggleUI(pref);
}
window.setZalnetAppThemePref = function(pref) {
if (pref !== 'sync' && pref !== 'light' && pref !== 'dark') return;
try { window.localStorage.setItem(PREF_KEY, pref); } catch (_) {}
applyUnifiedTheme(pref);
};

if (window.__ZALNET_INITIAL_THEME__) {
if (window.__ZALNET_INITIAL_THEME__.theme === 'dark' || window.__ZALNET_INITIAL_THEME__.theme === 'light') {
launcherTheme = window.__ZALNET_INITIAL_THEME__.theme;
}
applyAccentVars(window.__ZALNET_INITIAL_THEME__);
} else {
applyAccentVars(null);
}
applyUnifiedTheme();


window.addEventListener('message', function(ev) {
const msg = ev.data;
if (!msg || typeof msg !== 'object') return;
if (msg.type === 'ZALNET_THEME_SYNC') {
if (msg.theme === 'dark' || msg.theme === 'light') launcherTheme = msg.theme;
applyAccentVars(msg);
applyUnifiedTheme();
}
});
if (window.matchMedia) {
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function() {
if (getSavedPref() === 'sync' && !launcherTheme) applyUnifiedTheme('sync');
});
}
try {
if (window.parent && window.parent !== window) {
window.parent.postMessage({ type: 'ZALNET_THEME_REQUEST', appId: APP_ID }, '*');
}
} catch (_) {}
})();
