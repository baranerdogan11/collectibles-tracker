// Draws the app icons (public/icons/*.png and src/app/apple-icon.png) from one SVG, using the Playwright Chromium
// the e2e tests already need. Run from web/: `node scripts/make-icons.mjs`. A placeholder mark until the real logo
// (Feature 9). Colours are the ones in src/styles/tokens.css; images can't read CSS variables, so they are copied.
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const BG_FROM = '#0f0c29'; // --bg-base
const BG_TO = '#302b63';
const PINK = '#ff6ec4'; // --orb-1
const VIOLET = '#7873f5'; // --orb-2
const CYAN = '#00d4ff'; // --orb-3

/**
 * @param {object} o
 * @param {boolean} o.rounded  rounded corners (browsers show "any" icons as drawn; Android/iOS crop the others)
 * @param {number} o.markScale how much of the square the glass card fills (maskable icons keep to the middle 80%)
 */
function svg({ rounded, markScale }) {
  const card = 512 * markScale;
  const offset = (512 - card) / 2;
  const s = card / 300; // the mark below is drawn on a 300×300 grid
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${BG_FROM}"/><stop offset="1" stop-color="${BG_TO}"/></linearGradient>
    <linearGradient id="line" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="${PINK}"/><stop offset="1" stop-color="${VIOLET}"/></linearGradient>
    <filter id="blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="40"/></filter>
    <clipPath id="clip"><rect width="512" height="512" rx="${rounded ? 112 : 0}"/></clipPath>
  </defs>
  <g clip-path="url(#clip)">
    <rect width="512" height="512" fill="url(#bg)"/>
    <circle cx="110" cy="120" r="110" fill="${PINK}" opacity="0.45" filter="url(#blur)"/>
    <circle cx="420" cy="400" r="120" fill="${CYAN}" opacity="0.35" filter="url(#blur)"/>
    <g transform="translate(${offset} ${offset}) scale(${s})">
      <rect x="0" y="0" width="300" height="300" rx="56" fill="#ffffff" fill-opacity="0.15" stroke="#ffffff" stroke-opacity="0.45" stroke-width="6"/>
      <polyline points="54,214 110,168 150,190 238,92" fill="none" stroke="#ffffff" stroke-width="26" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="238" cy="92" r="24" fill="url(#line)" stroke="#ffffff" stroke-width="10"/>
    </g>
  </g>
</svg>`;
}

const OUTPUTS = [
  { file: 'public/icons/icon-192.png', size: 192, rounded: true, markScale: 0.62 },
  { file: 'public/icons/icon-512.png', size: 512, rounded: true, markScale: 0.62 },
  { file: 'public/icons/icon-maskable-512.png', size: 512, rounded: false, markScale: 0.5 },
  { file: 'src/app/apple-icon.png', size: 180, rounded: false, markScale: 0.56 }, // iOS rounds the corners itself
];

const browser = await chromium.launch(
  process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
);
const page = await browser.newPage({ deviceScaleFactor: 1 });
for (const { file, size, rounded, markScale } of OUTPUTS) {
  await page.setViewportSize({ width: size, height: size });
  const drawing = svg({ rounded, markScale }).replace('width="512" height="512"', `width="${size}" height="${size}"`);
  await page.setContent(`<html><body style="margin:0;background:transparent">${drawing}</body></html>`);
  writeFileSync(file, await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } }));
  console.log(`wrote ${file}`);
}
await browser.close();
