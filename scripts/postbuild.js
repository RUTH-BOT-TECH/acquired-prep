#!/usr/bin/env node
/**
 * Stamp the service worker and the HTML shell with this build's identity.
 *
 * Why this exists
 *   public/sw.js had `const VERSION = 'acquired-v1'` hardcoded. Every deploy
 *   therefore produced a byte-identical worker with the same cache names, and
 *   its `activate` handler only deletes caches that are NOT `acquired-v1-*`.
 *   Nothing was ever purged. A phone that visited once kept serving the shell
 *   and bundle it cached weeks earlier, no matter what was deployed.
 *
 * What this does
 *   1. Reads the bundle hash vite just emitted (e.g. index-BoQ7YjBf.js).
 *   2. Rewrites dist/sw.js with VERSION = that hash, so every deploy ships a
 *      genuinely new worker with new cache names. New worker => old caches
 *      deleted on activate => phone sees the new build.
 *   3. Replaces __BUILD_ID__ in dist/index.html so the inline bootstrap can
 *      tell whether this page is from a newer build than the phone has seen.
 *
 * Run automatically by `npm run build`.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

const indexPath = path.join(DIST, 'index.html');
const swPath = path.join(DIST, 'sw.js');
const publicSw = path.join(ROOT, 'public', 'sw.js');

if (!fs.existsSync(indexPath)) {
  console.error('postbuild: dist/index.html missing — run vite build first');
  process.exit(1);
}

let html = fs.readFileSync(indexPath, 'utf8');

const m = html.match(/assets\/index-([A-Za-z0-9_-]+)\.js/);
if (!m) {
  console.error('postbuild: could not find the bundle hash in dist/index.html');
  process.exit(1);
}
const BUILD = m[1];

// 1. the worker gets a per-build identity
let sw = fs.readFileSync(fs.existsSync(publicSw) ? publicSw : swPath, 'utf8');
if (!sw.includes("const VERSION = 'acquired-v1';")) {
  console.warn('postbuild: VERSION placeholder not found in sw.js — check public/sw.js');
}
sw = sw.replace("const VERSION = 'acquired-v1';", `const VERSION = 'acquired-${BUILD}';`);
sw = sw.replace('__BUILD_ID__', BUILD);
fs.writeFileSync(swPath, sw);

// 2. the shell carries the build id for the bootstrap to compare
if (!html.includes('__BUILD_ID__')) {
  console.warn('postbuild: __BUILD_ID__ token missing from index.html');
}
html = html.replace(/__BUILD_ID__/g, BUILD);
fs.writeFileSync(indexPath, html);

/* 3. Prove the bundle can actually show a Google button.
 *
 * `vite build` inlines import.meta.env.VITE_GOOGLE_CLIENT_ID at build time. Run
 * without that variable present and older bundles shipped `const clientId = ""`
 * — the Google button renders disabled and the site looks broken, with nothing
 * in the logs to say why. It has happened at least twice.
 *
 * The page can now also fetch the client id at runtime from
 * /auth/google/status (the server holds the real value), so a missing baked-in
 * id is a warning, not a death sentence — as long as that fallback is present.
 * If BOTH are missing we refuse to leave a broken bundle sitting in dist/ to be
 * deployed.
 *
 * This check lives in postbuild rather than in build-prod so that it runs for
 * EVERY build, including plain `npm run build`.
 */
const bundleDir = path.join(DIST, 'assets');
const jsBundles = fs.existsSync(bundleDir)
  ? fs.readdirSync(bundleDir).filter((f) => /^index-.*\.js$/.test(f))
  : [];
const bundleSource = jsBundles.length
  ? fs.readFileSync(path.join(bundleDir, jsBundles[jsBundles.length - 1]), 'utf8')
  : '';
const bakedId = /"([0-9A-Za-z_-]+\.apps\.googleusercontent\.com)"/.exec(bundleSource);
const runtimeFallback = bundleSource.includes('auth/google/status');

if (!bakedId && !runtimeFallback) {
  console.error('');
  console.error('  postbuild: this bundle cannot show a Google button.');
  console.error('  No client id was baked in AND the runtime /auth/google/status');
  console.error('  fallback is missing. Refusing to leave it in dist/.');
  console.error('');
  console.error('  Rebuild with the value present:');
  console.error('    VITE_GOOGLE_CLIENT_ID=…apps.googleusercontent.com npm run build:prod');
  console.error('');
  process.exit(1);
}

console.log(`postbuild: stamped build ${BUILD} into sw.js and index.html`);
if (bakedId) console.log(`postbuild: Google client id present (${bakedId[1].slice(0, 24)}…)`);
else console.log('postbuild: Google client id not baked in — the page will fetch it from /auth/google/status');
