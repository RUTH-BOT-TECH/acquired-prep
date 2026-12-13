#!/usr/bin/env node
'use strict';

/**
 * Build the app for Vercel.
 *
 * Vercel ships whatever `dist/` is committed, and its build command for this
 * project is `mkdir -p public` — it does not compile anything. So the bundle
 * has to be built somewhere with the production env vars present, or
 * `import.meta.env.VITE_GOOGLE_CLIENT_ID` is inlined as "" and the Google
 * button ships disabled.
 *
 * That is exactly what happened: the sandbox has no .env, the bundle was built
 * there, and Google sign-in went to production switched off while every Vercel
 * env var looked correct.
 *
 * This script refuses to produce that bundle. It reads the value from the
 * environment, or falls back to .env.production.local if you keep one, and
 * fails loudly rather than baking an empty config.
 *
 *   node scripts/build-prod.js
 *   VITE_GOOGLE_CLIENT_ID=... node scripts/build-prod.js
 */

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

/** Read a key out of .env.production.local / .env.local, if present. */
function fromDotEnv(key) {
  for (const name of ['.env.production.local', '.env.local', '.env.production', '.env']) {
    const file = path.join(ROOT, name);
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && m[1] === key) return m[2].replace(/^["']|["']$/g, '').trim();
    }
  }
  return '';
}

const required = {
  VITE_GOOGLE_CLIENT_ID: 'Google sign-in',
};

const found = {};
const missing = [];

for (const [key, label] of Object.entries(required)) {
  const value = process.env[key] || fromDotEnv(key);
  if (!value) missing.push(`${key}  (${label})`);
  else found[key] = value;
}

if (missing.length) {
  console.error('');
  console.error('  Refusing to build: these production values are empty.');
  console.error('  A bundle built without them ships that feature switched off.');
  console.error('');
  for (const m of missing) console.error('    ' + m);
  console.error('');
  console.error('  Set them in the environment, or put them in .env.production.local:');
  console.error('    VITE_GOOGLE_CLIENT_ID=xxxx.apps.googleusercontent.com');
  console.error('');
  process.exit(1);
}

for (const [key, value] of Object.entries(found)) {
  const shown = value.length > 24 ? value.slice(0, 24) + '…' : value;
  console.log(`  ${key} = ${shown}`);
}

console.log('  building…');
execFileSync(process.execPath, [path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'build'], {
  cwd: ROOT,
  stdio: 'inherit',
  env: { ...process.env, ...found },
});

/**
 * Prove the values landed in the bundle. A build that silently drops them is
 * the exact failure this script exists to prevent, so it is checked, not
 * assumed.
 */
const assets = path.join(ROOT, 'dist', 'assets');
const bundles = fs.readdirSync(assets).filter((f) => /^index-.*\.js$/.test(f));
if (!bundles.length) {
  console.error('  no index bundle in dist/assets — build produced nothing');
  process.exit(1);
}

const js = fs.readFileSync(path.join(assets, bundles[bundles.length - 1]), 'utf8');
const missingInBundle = Object.entries(found).filter(([, value]) => !js.includes(value));

if (missingInBundle.length) {
  console.error('  the build did not inline:');
  for (const [k] of missingInBundle) console.error('    ' + k);
  process.exit(1);
}

console.log(`  ✓ dist/assets/${bundles[bundles.length - 1]} carries every required value`);

/**
 * Stamp the service worker and index.html with the bundle hash.
 *
 * Without this the shell cache keeps its old version string, a returning
 * visitor is served the previous build from the cache, and the new code only
 * appears once the cache happens to be evicted. Skipping it is how a fix ships
 * and still does not reach the phone that needed it.
 */
execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'postbuild.js')], {
  cwd: ROOT,
  stdio: 'inherit',
});
