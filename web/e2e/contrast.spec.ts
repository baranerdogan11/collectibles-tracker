import { expect, test } from '@playwright/test';

// Guards the "unreadable glass" anti-goal: finds the brightest spot of the background (orbs included),
// lays the glass colour over it, and checks white and muted text there still reach 4.5:1.
// Keep GLASS_WHITE and MUTED_WHITE equal to --glass-bg and --text-muted in tokens.css.
const GLASS_WHITE = 0.15;
const MUTED_WHITE = 0.88;

function luminance([r, g, b]: number[]): number {
  const f = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r!) + 0.7152 * f(g!) + 0.0722 * f(b!);
}

function contrast(a: number, b: number): number {
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

test('text on glass stays readable over the brightest part of the background', async ({ page }) => {
  await page.goto('/');
  await page.addStyleTag({ content: 'main, nav, .skip-link { visibility: hidden }' });
  const shot = await page.screenshot();
  const pixels = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    return Array.from(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
  }, shot.toString('base64'));

  let brightest = [0, 0, 0];
  let brightestL = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const px = [pixels[i]!, pixels[i + 1]!, pixels[i + 2]!];
    const l = luminance(px);
    if (l > brightestL) [brightest, brightestL] = [px, l];
  }
  const glass = brightest.map((c) => c * (1 - GLASS_WHITE) + 255 * GLASS_WHITE);
  const muted = glass.map((c) => c * (1 - MUTED_WHITE) + 255 * MUTED_WHITE);

  expect(contrast(1, luminance(glass)), 'white text on glass').toBeGreaterThanOrEqual(4.5);
  expect(contrast(luminance(muted), luminance(glass)), 'muted text on glass').toBeGreaterThanOrEqual(4.5);
});
