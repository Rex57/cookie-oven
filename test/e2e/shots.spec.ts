import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { dist, expect, test } from './fixtures.ts';

// Screenshots for the owner (spec: seam 3, no pixel test). Runs only with SHOTS=<folder>.
test.skip(!process.env.SHOTS, 'set SHOTS to a folder to save the screenshots');

test('popup states', async ({ context, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  await popup.setViewportSize({ width: 380, height: 560 });
  const shot = (name: string) => popup.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
  await popup.waitForTimeout(500);
  await shot('popup-home');
  await popup.getByRole('button', { name: 'Pause on this site' }).click();
  await popup.waitForTimeout(250);
  await shot('popup-crack-mid');
  await popup.waitForTimeout(1_200);
  await shot('popup-paused');
  await popup.getByRole('button', { name: 'Help: what each control does' }).click();
  await popup.waitForTimeout(300);
  await shot('popup-help');
});

test('order states', async ({ context, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  await popup.setViewportSize({ width: 380, height: 560 });
  const shot = (name: string) => popup.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
  await popup.getByRole('button', { name: 'Make an order' }).click();
  await popup.waitForTimeout(700);
  await shot('order-phone');
  await popup.getByRole('button', { name: 'Previous card' }).click();
  await popup.waitForTimeout(400);
  await shot('order-phone-extra');
  await popup.getByRole('button', { name: 'Place order: Extra Chocochip' }).click();
  await popup.waitForTimeout(500);
  await shot('order-oven');
  await popup.waitForTimeout(1_000);
  await shot('order-oven-open');
  await popup.waitForTimeout(1_000);
  await shot('order-tray');
  await popup.waitForTimeout(2_000);
  await shot('order-served');
});

test('ingredients', async ({ context, worker, server, openPopup }) => {
  const page = await context.newPage();
  await page.goto(`${server}/blank.html`);
  await page.evaluate(() => ['_fbp', '_ga', 'theme'].forEach((n) => (document.cookie = `${n}=1; path=/`)));
  await worker.evaluate(() => chrome.storage.local.set({ totals: { flour: 214, sugar: 187, chocochips: 1032, butter: 644, eggs: 23, salt: 2410 } }));
  const popup = await openPopup();
  await popup.setViewportSize({ width: 380, height: 560 });
  await popup.getByRole('button', { name: 'Ingredients' }).click();
  await popup.waitForTimeout(1_200);
  await popup.screenshot({ path: `${process.env.SHOTS}/ingredients-site.png` });
  await popup.getByRole('button', { name: 'All time' }).click();
  await popup.getByRole('button', { name: /^Chocochips:/ }).hover();
  await popup.waitForTimeout(300);
  await popup.screenshot({ path: `${process.env.SHOTS}/ingredients-all.png` });
});

// T-6 (D5): the store images in ${SHOTS} (store/images): five 1280 x 800 screenshots, each a real screen of the built
// extension on a palette background with one caption, and the other images the two stores ask for.
const pngSize = (b: Buffer) => [b.readUInt32BE(16), b.readUInt32BE(20)];
const STORE_SIZES: Record<string, [number, number]> = {
  'icon-128.png': [128, 128], // Chrome Web Store: the store icon (the package's own)
  'edge-logo-300.png': [300, 300], // Edge Add-ons: the extension logo
  'promo-small-440x280.png': [440, 280], // both stores: the small promotional tile (no text)
};

test('store images', async ({ context, worker, server, openPopup, setupPage }) => {
  const dir = process.env.SHOTS!;
  mkdirSync(dir, { recursive: true });
  const canvas = await context.newPage();
  // A screen on a 1280 x 800 picture in the palette, with its caption.
  const frame = async (name: string, png: Buffer, caption: string) => {
    await canvas.setViewportSize({ width: 1280, height: 800 });
    await canvas.setContent(`<body style="margin:0;width:1280px;height:800px;display:flex;align-items:center;justify-content:center;gap:72px;background:#fff8f2;font-family:Georgia,serif">
      <h1 style="width:420px;margin:0;font-size:54px;line-height:1.15;font-style:italic;font-weight:600;color:#190300">${caption}</h1>
      <img src="data:image/png;base64,${png.toString('base64')}" style="max-height:660px;border-radius:18px;box-shadow:0 24px 60px rgba(25,3,0,.18),0 0 0 1px rgba(25,3,0,.08)"></body>`);
    await canvas.screenshot({ path: join(dir, `${name}.png`) });
  };
  await setupPage.setViewportSize({ width: 480, height: 640 });
  await expect(setupPage.getByRole('group', { name: /^Ordinary/ })).toBeVisible();
  await setupPage.waitForTimeout(500);
  await frame('1-setup', await setupPage.screenshot(), 'Pick one cookie for every site.');

  const page = await context.newPage();
  await page.goto(`http://www.example.com:${new URL(server).port}/blank.html`); // F3: a real-looking site, served by the fixture server
  await worker.evaluate(() => chrome.storage.local.set({ setupDone: true, totals: { flour: 214, sugar: 187, chocochips: 1032, butter: 644, eggs: 23, salt: 2410 } }));
  const popup = await openPopup();
  await popup.setViewportSize({ width: 380, height: 560 });
  await popup.waitForTimeout(800);
  await frame('2-popup', await popup.screenshot(), 'Your cookie answers the pop‑ups for you.');
  await popup.getByRole('button', { name: 'Make an order' }).click();
  await popup.waitForTimeout(700);
  await popup.getByRole('button', { name: 'Previous card' }).click();
  await popup.waitForTimeout(500);
  await frame('3-order', await popup.screenshot(), 'Change your mind any time: order a new cookie.');
  await popup.keyboard.press('Escape');
  await popup.getByRole('button', { name: 'Ingredients' }).click();
  await popup.waitForTimeout(1_200); // the packages fly in
  await popup.getByRole('button', { name: 'All time' }).click();
  await popup.waitForTimeout(1_500); // the packages fill
  await frame('4-ingredients', await popup.screenshot(), 'See the pop‑ups answered and the trackers removed.');
  await popup.getByRole('button', { name: /My cookie/ }).click();
  await popup.waitForTimeout(1_200);
  await popup.getByRole('button', { name: 'Help: what each control does' }).click();
  await popup.waitForTimeout(500);
  // F3: the popup shows example.com, and no Help badge covers it
  const name = await popup.locator('.site span').evaluate((s) => {
    const r = document.createRange();
    r.selectNodeContents(s);
    const t = r.getBoundingClientRect();
    const hit = [...document.querySelectorAll('.badge')].map((b) => b.getBoundingClientRect()).filter((b) => b.left < t.right && t.left < b.right && b.top < t.bottom && t.top < b.bottom);
    return { text: s.textContent, covered: hit.length };
  });
  expect(name).toEqual({ text: 'example.com', covered: 0 });
  await frame('5-help', await popup.screenshot(), 'Every control explains itself.');

  const oven = `data:image/svg+xml;base64,${readFileSync(join(dist, '../../src/icons/oven.svg')).toString('base64')}`;
  // F2: the Chrome Web Store icon: 96 x 96 art centred on a clear 128 x 128 canvas (16 px of padding)
  await canvas.setViewportSize({ width: 128, height: 128 });
  await canvas.setContent(`<body style="margin:0;width:128px;height:128px;display:grid;place-items:center;background:transparent"><img src="${oven}" width="96" height="96"></body>`);
  await canvas.screenshot({ path: join(dir, 'icon-128.png'), omitBackground: true });
  // the box of its non-clear pixels, read back from the file
  const icon = readFileSync(join(dir, 'icon-128.png')).toString('base64');
  const bbox = await canvas.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height });
    const g = c.getContext('2d')!;
    g.drawImage(img, 0, 0);
    const { data } = g.getImageData(0, 0, c.width, c.height);
    let [x0, y0, x1, y1] = [c.width, c.height, -1, -1];
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (data[(y * c.width + x) * 4 + 3] > 0) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
    return [x0, y0, x1 + 1, y1 + 1];
  }, icon);
  expect(Math.min(...bbox), `icon art box ${bbox}`).toBeGreaterThanOrEqual(16);
  expect(Math.max(...bbox), `icon art box ${bbox}`).toBeLessThanOrEqual(112);
  for (const [name, w, h, bg, art] of [['edge-logo-300', 300, 300, '#fff8f2', 232], ['promo-small-440x280', 440, 280, '#fb5e0d', 200]] as const) {
    await canvas.setViewportSize({ width: w, height: h });
    await canvas.setContent(`<body style="margin:0;width:${w}px;height:${h}px;display:grid;place-items:center;background:${bg}"><img src="${oven}" width="${art}" height="${art}"></body>`);
    await canvas.screenshot({ path: join(dir, `${name}.png`) });
  }

  for (const f of readdirSync(dir).filter((f) => f.endsWith('.png'))) {
    expect(pngSize(readFileSync(join(dir, f))), f).toEqual(STORE_SIZES[f] ?? [1280, 800]);
  }
  expect(readdirSync(dir).filter((f) => /^\d-.*\.png$/.test(f))).toHaveLength(5);
});
