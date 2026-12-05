/* RNOL Plotting Trainer — translations core.
   English (lang/en.js) is the source of truth; lang/nl.js and lang/de.js
   translate it key by key. `tools/i18n-check.js` keeps them in step. */
(function (global) {
  'use strict';
  const SUPPORTED = ['en', 'nl', 'de'];
  const STORE_KEY = 'rnol-lang';
  const dicts = {};
  const listeners = [];
  let lang = 'en';

  function add(code, dict) { dicts[code] = dict; }
  function has(key) { return !!(dicts[lang] && dicts[lang][key] != null) || !!(dicts.en && dicts.en[key] != null); }

  // t('key', { name: value }) fills {name} placeholders. A key missing in
  // the active language falls back to English, then to the key itself.
  function t(key, params) {
    let s = dicts[lang] && dicts[lang][key];
    if (s == null) s = dicts.en && dicts.en[key];
    if (s == null) { console.warn('I18n: missing key ' + key); return key; }
    return params ? s.replace(/\{(\w+)\}/g, (m, k) => (k in params ? params[k] : m)) : s;
  }

  function pick(code) {
    const c = String(code || '').toLowerCase().split(/[-_]/)[0];
    return SUPPORTED.includes(c) ? c : null;
  }

  // Saved choice wins; otherwise the first browser language we support.
  function detect() {
    try { const saved = pick(localStorage.getItem(STORE_KEY)); if (saved) return saved; } catch (e) { /* private mode */ }
    const prefs = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language];
    for (const p of prefs) { const c = pick(p); if (c) return c; }
    return 'en';
  }

  // Fill static markup: data-i18n sets the content, data-i18n-<attr> sets
  // that attribute (placeholder, alt, content, aria-label, title).
  function apply(root) {
    (root || document).querySelectorAll('*').forEach(el => {
      for (const a of Array.from(el.attributes)) {
        if (a.name === 'data-i18n') el.innerHTML = t(a.value);
        else if (a.name.startsWith('data-i18n-')) el.setAttribute(a.name.slice(10), t(a.value));
      }
    });
    document.documentElement.lang = lang;
  }

  function setLang(code, save) {
    const c = pick(code) || 'en';
    if (c === lang && !save) return;
    lang = c;
    if (save !== false) { try { localStorage.setItem(STORE_KEY, c); } catch (e) { /* ignore */ } }
    listeners.forEach(fn => fn(lang));
  }

  function onChange(fn) { listeners.push(fn); }
  function init() { lang = detect(); document.documentElement.lang = lang; }

  global.I18n = { SUPPORTED, add, t, has, apply, setLang, onChange, init, get lang() { return lang; }, _dicts: dicts };
})(typeof window !== 'undefined' ? window : globalThis);
