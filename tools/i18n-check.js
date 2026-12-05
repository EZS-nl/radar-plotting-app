#!/usr/bin/env node
/* Keeps nl and de in step with English (lang/en.js leads).
 *
 *   node tools/i18n-check.js              check; exit 1 on any problem
 *   node tools/i18n-check.js --accept nl  confirm nl is up to date with the
 *                                         current English (de, or "all" too)
 *
 * It reports, per language:
 *   missing  a key English has and the language doesn't
 *   extra    a key the language has and English doesn't
 *   args     {placeholders} that differ from English
 *   stale    English changed after the translation was last confirmed
 *            (also RNOL-Errata.md against RNOL-Errata.nl.md and .de.md)
 *
 * lang/sync.json holds, per language and key, a hash of the English text the
 * translation was confirmed against. Change English, update the translations,
 * then --accept; the diff of sync.json shows which keys were confirmed.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const LANGS = ['nl', 'de'];
const SYNC = path.join(ROOT, 'lang', 'sync.json');

function load(code) {
  const dicts = {};
  const sandbox = { I18n: { add: (c, d) => { dicts[c] = d; } } };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'lang', code + '.js'), 'utf8'), sandbox, { filename: code + '.js' });
  return dicts[code];
}
const ERRATA = { file: 'RNOL-Errata.md', nl: 'RNOL-Errata.nl.md', de: 'RNOL-Errata.de.md' };
const ERRATA_KEY = 'file:RNOL-Errata.md';
const errataHash = () => crypto.createHash('sha1').update(fs.readFileSync(path.join(ROOT, ERRATA.file), 'utf8')).digest('hex').slice(0, 8);
const hash = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 8);
const holes = (s) => (s.match(/\{\w+\}/g) || []).sort().join(' ');

const en = load('en');
const dicts = Object.fromEntries(LANGS.map(l => [l, load(l)]));
const sync = fs.existsSync(SYNC) ? JSON.parse(fs.readFileSync(SYNC, 'utf8')) : {};

const argv = process.argv.slice(2);
if (argv[0] === '--accept') {
  const which = argv[1] === 'all' ? LANGS : [argv[1]];
  if (!which.every(l => LANGS.includes(l))) { console.error('usage: i18n-check.js --accept <nl|de|all>'); process.exit(2); }
  for (const l of which) {
    sync[l] = {};
    for (const k of Object.keys(en)) sync[l][k] = hash(en[k]);
    sync[l][ERRATA_KEY] = errataHash();
  }
  const sorted = Object.fromEntries(Object.keys(sync).sort().map(l => [l, Object.fromEntries(Object.keys(sync[l]).sort().map(k => [k, sync[l][k]]))]));
  fs.writeFileSync(SYNC, JSON.stringify(sorted, null, 1) + '\n');
  console.log('confirmed ' + which.join(', ') + ' against the current English');
  process.exit(0);
}

let problems = 0;
for (const l of LANGS) {
  const d = dicts[l], lock = sync[l] || {};
  const out = [];
  for (const k of Object.keys(en)) {
    if (d[k] == null) { out.push(`  missing  ${k}`); continue; }
    if (holes(d[k]) !== holes(en[k])) out.push(`  args     ${k}: en {${holes(en[k])}} vs ${l} {${holes(d[k])}}`);
    else if (lock[k] !== hash(en[k])) out.push(`  stale    ${k}: English changed since this was confirmed`);
  }
  for (const k of Object.keys(d)) if (en[k] == null) out.push(`  extra    ${k}`);
  if (!fs.existsSync(path.join(ROOT, ERRATA[l]))) out.push(`  missing  ${ERRATA[l]}`);
  else if (lock[ERRATA_KEY] !== errataHash()) out.push(`  stale    ${ERRATA[l]}: ${ERRATA.file} changed since this was confirmed`);
  if (out.length) { problems += out.length; console.log(`${l}: ${out.length} to do\n${out.join('\n')}`); }
  else console.log(`${l}: in step with English (${Object.keys(en).length} keys)`);
}
if (problems) { console.log('\nUpdate the translations, then: node tools/i18n-check.js --accept <lang>'); process.exit(1); }
