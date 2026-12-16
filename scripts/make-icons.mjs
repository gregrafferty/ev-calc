// Renders icons/icon.svg to the PNG sizes the manifest lists. Needs Playwright
// (dev only; the app itself has no dependencies). Usage: node scripts/make-icons.mjs
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

// require() so a globally installed Playwright is found too.
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = resolve(import.meta.dirname, '..', 'icons');
const svg = await readFile(resolve(dir, 'icon.svg'), 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage();
const jobs = [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  // Maskable: full-bleed background, artwork inside the 80% safe zone.
  ['maskable-512.png', 512, true],
];
for (const [name, size, maskable] of jobs) {
  await page.setViewportSize({ width: size, height: size });
  const inner = maskable ? svg.replace('rx="112"', 'rx="0"').replace('r="176"', 'r="150"') : svg;
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${inner}`);
  await page.screenshot({ path: resolve(dir, name), omitBackground: true });
  console.log('wrote', name);
}
await browser.close();
