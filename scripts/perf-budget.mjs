#!/usr/bin/env node
/**
 * Initial-JS budget guard. The storefront is a public bookstore: every extra
 * kilobyte on the critical path is paid by every visitor on every first visit.
 *
 * Reads the built `dist/index.html`, takes the entry script + its module
 * preloads (the chunks a browser downloads before React can paint) and fails
 * when their gzipped total exceeds the budget. Run after `npm run build`.
 */
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { resolve } from 'node:path';

const BUDGET_KB = 210;
const dist = resolve(process.cwd(), 'dist');
let html;
try {
  html = readFileSync(resolve(dist, 'index.html'), 'utf8');
} catch {
  console.error('No dist/index.html — run `npm run build` first.');
  process.exit(2);
}

const assets = [
  ...html.matchAll(/<script[^>]+src="\/(assets\/[^"]+\.js)"/g),
  ...html.matchAll(/<link[^>]+rel="modulepreload"[^>]+href="\/(assets\/[^"]+\.js)"/g),
].map((match) => match[1]);
const unique = [...new Set(assets)];
if (!unique.length) {
  console.error('No entry/preload chunks found in dist/index.html.');
  process.exit(2);
}

let total = 0;
console.log('== initial JS budget ==');
for (const asset of unique.sort()) {
  const file = resolve(dist, asset);
  const bytes = gzipSync(readFileSync(file)).length;
  total += bytes;
  console.log(`  ${String((bytes / 1024).toFixed(1)).padStart(6)} kB  ${asset}`);
}
console.log(`  ${'-'.repeat(9)}`);
console.log(`  ${(total / 1024).toFixed(1)} kB / ${BUDGET_KB} kB budget`);
if (total > BUDGET_KB * 1024) {
  console.error('FAIL: the storefront critical path grew past the budget.');
  process.exit(1);
}
console.log('OK');
