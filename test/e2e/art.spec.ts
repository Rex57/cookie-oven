import { test, expect, front } from './fixtures.ts';

// Art round 1 (owner decision ART-1): the butter stick, the open oven door, the baking tray.

test('the butter is a wrapped stick as tall and as wide as its neighbours (A1)', async ({ context, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  await popup.getByRole('button', { name: 'Ingredients' }).click();
  await expect(popup.getByRole('button', { name: /^Butter:/ })).toBeVisible();
  // the painted box of each package drawing, in its own units (the same viewBox for all six)
  const boxes = await popup.locator('.pkg').evaluateAll((els) =>
    els.map((e) => {
      const b = e.querySelector('svg')!.getBBox();
      return [e.getAttribute('aria-label')!.split(':')[0], b.width, b.height];
    }),
  );
  const butter = boxes.find(([n]) => n === 'Butter')!;
  for (const [name, w, h] of boxes.filter(([n]) => n === 'Sugar' || n === 'Chocochips' || n === 'Eggs')) {
    expect(+butter[2], `butter height vs ${name}`).toBeGreaterThanOrEqual(0.85 * +h);
    expect(+butter[1], `butter width vs ${name}`).toBeGreaterThanOrEqual(0.75 * +w);
  }
  await expect(popup.getByRole('button', { name: /^Butter:/ }).locator('text')).toHaveText('Butter');
});

// The oven's state once the tray is out and every transition has ended.
const trayOut = (popup: import('@playwright/test').Page) =>
  popup.evaluate(
    () =>
      new Promise<Record<string, DOMRect>>((resolve) => {
        const tick = () => {
          const oven = document.querySelector('.oven');
          const tray = oven?.querySelector('.tray.out');
          if (tray && !document.getAnimations().length) {
            const box = (s: string) => oven!.querySelector(s)!.getBoundingClientRect();
            resolve({ front: box('svg.base'), door: box('svg.door'), pan: box('.tray .pan'), cookie: box('.tray .cookie .body'), name: document.querySelector('h2')!.getBoundingClientRect() });
          } else requestAnimationFrame(tick);
        };
        tick();
      }),
  );

const bake = async (popup: import('@playwright/test').Page) => {
  await front(popup);
  await popup.getByRole('button', { name: 'Make an order' }).click();
  await popup.getByRole('button', { name: 'Place order: Ordinary' }).click();
  return trayOut(popup);
};

test('the open oven door turns down and shows below the oven front (A2)', async ({ context, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const b = await bake(await openPopup());
  // the door hangs below its hinge (the bottom of the oven window, 176 px down the 200 px front), tall enough to see its window
  expect(b.door.bottom).toBeGreaterThan(b.front.top + 176 + 40);
  expect(b.door.height).toBeGreaterThanOrEqual(40);
});

test('the cookie lies on a baking tray, with no gap, above the preset name (A3)', async ({ context, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const b = await bake(await openPopup());
  // the cookie rests on the tray: its bottom is inside the tray, behind the front rim; no gap
  expect(b.pan.height, 'a tray with a raised rim, not a flat bar').toBeGreaterThanOrEqual(18);
  expect(b.cookie.bottom).toBeGreaterThan(b.pan.top + 4);
  expect(b.cookie.bottom).toBeLessThanOrEqual(b.pan.bottom);
  expect(b.pan.width).toBeGreaterThan(b.cookie.width);
  expect(b.pan.bottom).toBeLessThanOrEqual(b.name.top);
});
