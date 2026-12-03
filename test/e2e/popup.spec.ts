import { test, expect, front } from './fixtures.ts';

const stored = (worker: import('@playwright/test').Worker): Promise<Record<string, any>> =>
  worker.evaluate(() => chrome.storage.local.get(['preset', 'paused', 'bake']));

// Waits for every animation that moves this element (its own and its ancestors').
const settled = (el: import('@playwright/test').Locator) =>
  el.evaluate((node) => Promise.all(document.getAnimations().filter((a) => (a.effect as KeyframeEffect).target?.contains(node)).map((a) => a.finished)));

test('Make an order, a drag to Plain and the order save Plain, write a new bake seed and show a cookie with 0 chips', async ({ context, worker, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  await expect(popup.getByRole('img', { name: 'Ordinary cookie with 5 chips' })).toBeVisible();
  await popup.getByRole('button', { name: 'Make an order' }).click();
  const phone = popup.getByRole('dialog', { name: 'Order a cookie' });
  const card = phone.getByRole('group', { name: /^Ordinary/ });
  // the phone flies in: the drag starts when its entry has ended (fix FL-1: a box read mid-flight put the press on the backdrop)
  await settled(phone);
  const box = (await card.boundingBox())!;
  await popup.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await popup.mouse.down();
  await popup.mouse.move(box.x + box.width / 2 - 100, box.y + box.height / 2, { steps: 5 });
  await popup.mouse.up();
  await expect(phone.getByRole('group', { name: /^Plain/ })).toBeVisible();
  await phone.getByRole('button', { name: 'Place order: Plain' }).click();
  await expect.poll(async () => (await stored(worker)).preset?.kind).toBe('plain');
  const { bake } = await stored(worker);
  expect(bake.seed).toBeGreaterThan(0);
  await expect(popup.getByRole('img', { name: 'Plain cookie with 0 chips' })).toBeVisible({ timeout: 10_000 });
  await expect(phone).toHaveCount(0);
  // the cookie keeps its look: a new popup draws the same seed
  const again = await openPopup();
  await expect(again.getByRole('img', { name: 'Plain cookie with 0 chips' })).toBeVisible();
  expect((await stored(worker)).bake).toEqual(bake);
});

test('keyboard only: Make an order, the arrow keys to Plain, Enter on Place order', async ({ context, worker, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  await popup.getByRole('button', { name: 'Make an order' }).focus();
  await popup.keyboard.press('Enter');
  const phone = popup.getByRole('dialog', { name: 'Order a cookie' });
  await expect(phone.getByRole('group', { name: /^Ordinary/ })).toBeFocused();
  await popup.keyboard.press('ArrowRight');
  await expect(phone.getByRole('group', { name: /^Plain/ })).toBeFocused();
  for (const name of ['Previous card', 'Next card', 'Place order: Plain']) {
    await popup.keyboard.press('Tab');
    await expect(phone.getByRole('button', { name })).toBeFocused();
  }
  await popup.keyboard.press('Enter');
  await expect.poll(async () => (await stored(worker)).preset?.kind).toBe('plain');
  expect((await stored(worker)).bake?.seed).toBeGreaterThan(0);
  await expect(popup.getByRole('img', { name: 'Plain cookie with 0 chips' })).toBeVisible({ timeout: 10_000 });
});

test('Esc closes the phone with no order, and the focus goes back to Make an order', async ({ context, worker, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  await popup.getByRole('button', { name: 'Make an order' }).click();
  await popup.keyboard.press('ArrowRight');
  await popup.keyboard.press('Escape');
  await expect(popup.getByRole('dialog', { name: 'Order a cookie' })).toHaveCount(0);
  await expect(popup.getByRole('button', { name: 'Make an order' })).toBeFocused();
  expect(await stored(worker)).toEqual({});
});

test('Custom with Analytics chips on and Marketing chips off saves analytics true and marketing false; Site settings is shown locked', async ({ context, worker, server, openPopup }) => {
  await worker.evaluate(() => chrome.storage.local.set({ preset: { kind: 'extra', analytics: false, marketing: true } }));
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  await popup.getByRole('button', { name: 'Make an order' }).click();
  const phone = popup.getByRole('dialog', { name: 'Order a cookie' });
  await phone.getByRole('button', { name: 'Previous card' }).click(); // Extra Chocochip wraps round to Custom
  await expect(phone.getByRole('group', { name: /^Custom/ })).toBeVisible();
  await expect(phone.getByRole('switch', { name: /^Site settings/ })).toBeChecked();
  await expect(phone.getByRole('switch', { name: /^Site settings/ })).toBeDisabled();
  await phone.getByRole('switch', { name: /^Analytics chips/ }).check();
  await phone.getByRole('switch', { name: /^Marketing chips/ }).uncheck();
  await phone.getByRole('button', { name: 'Place order: Custom' }).click();
  await expect.poll(async () => (await stored(worker)).preset).toEqual({ kind: 'custom', analytics: true, marketing: false });
  await expect(popup.getByRole('img', { name: 'Custom cookie with 5 chips' })).toBeVisible({ timeout: 10_000 });
});

test('reduced motion: an order ends with the new cookie and no animation runs', async ({ context, worker, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  await popup.emulateMedia({ reducedMotion: 'reduce' });
  await popup.reload();
  const none = () => popup.evaluate(() => document.getAnimations().length);
  await popup.getByRole('button', { name: 'Make an order' }).click();
  const phone = popup.getByRole('dialog', { name: 'Order a cookie' });
  await expect(phone).toBeVisible();
  expect(await none()).toBe(0);
  await phone.getByRole('button', { name: 'Next card' }).click();
  await phone.getByRole('button', { name: 'Place order: Plain' }).click();
  await expect(popup.getByRole('img', { name: 'Plain cookie with 0 chips' })).toBeVisible();
  await expect(popup.getByRole('button', { name: 'Make an order' })).toBeEnabled();
  expect(await none()).toBe(0);
  expect((await stored(worker)).preset.kind).toBe('plain');
});

test('failure path: when the storage write fails, the popup says the order was not saved and keeps the old cookie', async ({ context, worker, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  await expect(popup.getByRole('img', { name: 'Ordinary cookie with 5 chips' })).toBeVisible();
  await popup.evaluate(() => (chrome.storage.local.set = () => Promise.reject(new Error('QUOTA_BYTES quota exceeded'))));
  await popup.getByRole('button', { name: 'Make an order' }).click();
  const phone = popup.getByRole('dialog', { name: 'Order a cookie' });
  await phone.getByRole('button', { name: 'Next card' }).click();
  await phone.getByRole('button', { name: 'Place order: Plain' }).click();
  await expect(popup.getByRole('alert')).toHaveText('Your order was not saved: QUOTA_BYTES quota exceeded');
  // read once, with no retry: no oven starts and Make an order is ready again
  expect(await popup.getByRole('img', { name: /^The oven/ }).count()).toBe(0);
  expect(await popup.getByRole('button', { name: 'Make an order' }).isEnabled()).toBe(true);
  await expect(popup.getByRole('img', { name: 'Ordinary cookie with 5 chips' })).toBeVisible();
  await expect(popup.getByRole('heading', { name: 'Ordinary' })).toBeVisible();
  expect(await stored(worker)).toEqual({});
});

test('the popup shows 127.0.0.1 and the cookie; Pause on this site saves the pause, shows two pieces, and the reloaded Complianz copy gets no click', async ({ context, worker, server, openPopup }) => {
  const page = await context.newPage();
  await page.goto(`${server}/complianz.html`);
  await expect.poll(() => page.evaluate(() => (window as any).clicks), { timeout: 10_000 }).toEqual(['deny']);
  const [clickMs] = await page.evaluate(() => (window as any).clickTimes);
  test.info().annotations.push({ type: 'unpaused click ms', description: String(Math.round(clickMs)) });
  expect(clickMs).toBeLessThan(2_500); // half the 5 s no-click window below (flake rule: a bound at least 2 times the slowest seen)
  const popup = await openPopup();
  await expect(popup.getByText('127.0.0.1', { exact: true })).toBeVisible();
  await expect(popup.getByRole('img', { name: 'Ordinary cookie with 5 chips' })).toBeVisible();
  await expect(popup.locator('.half')).toHaveCount(0);
  const pause = popup.getByRole('button', { name: 'Pause on this site' });
  await expect(pause).toHaveAttribute('aria-pressed', 'false');
  await pause.click();
  await expect(pause).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await stored(worker)).paused).toEqual(['127.0.0.1']);
  await expect(popup.getByRole('img', { name: 'Ordinary cookie with 5 chips, broken in two: Cookie Oven is paused on this site' })).toBeVisible();
  await expect(popup.locator('.half')).toHaveCount(2);
  await expect(popup.getByText('Paused on this site', { exact: true })).toBeVisible();
  await page.reload();
  await page.waitForTimeout(5_000);
  expect(await page.evaluate(() => (window as any).clicks)).toEqual([]);
  await expect(page.locator('.cmplz-cookiebanner')).toBeVisible();
});

test('keyboard: a reopened popup of a paused site shows the pieces apart; Enter on Pause resumes, joins them and removes the pause', async ({ context, worker, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  await popup.keyboard.press('Tab');
  await expect(popup.getByRole('button', { name: 'Help: what each control does' })).toBeFocused();
  await popup.keyboard.press('Tab');
  await expect(popup.getByRole('button', { name: 'Pause on this site' })).toBeFocused();
  await popup.keyboard.press('Enter');
  await expect.poll(async () => (await stored(worker)).paused).toEqual(['127.0.0.1']);
  await popup.close();

  const again = await openPopup();
  await expect(again.getByRole('button', { name: 'Pause on this site' })).toHaveAttribute('aria-pressed', 'true');
  await expect(again.locator('.half')).toHaveCount(2);
  // apart at once: each piece has its gap transform, with no split animation
  expect(await again.locator('.half').evaluateAll((els) => els.map((e) => getComputedStyle(e).transform !== 'none' && e.getAnimations().length === 0))).toEqual([true, true]);
  await again.getByRole('button', { name: 'Pause on this site' }).focus();
  await again.keyboard.press('Space');
  await expect.poll(async () => (await stored(worker)).paused).toEqual([]);
  await expect(again.locator('.half')).toHaveCount(0);
  await expect(again.getByRole('img', { name: 'Ordinary cookie with 5 chips' })).toBeVisible();
  await expect(again.getByRole('button', { name: 'Pause on this site' })).toHaveAttribute('aria-pressed', 'false');
});

test('beside a page that is not http or https, Pause on this site is disabled, with a text that says why', async ({ context, openPopup }) => {
  await (await context.newPage()).goto('about:blank');
  const popup = await openPopup();
  await expect(popup.getByText('Cookie Oven does not run on this page.', { exact: true })).toBeVisible();
  const pause = popup.getByRole('button', { name: 'Pause on this site' });
  await expect(pause).toBeDisabled();
  await expect(pause).toHaveAccessibleDescription('Cookie Oven does not run on this page.');
  await expect(pause).toHaveAttribute('aria-pressed', 'false');
});

test('"?" shows a note for each control; Esc closes it and the focus is on "?" again', async ({ context, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  const helpButton = popup.getByRole('button', { name: 'Help: what each control does' });
  await helpButton.click();
  const help = popup.getByRole('dialog', { name: 'What each control does' });
  await expect(help.getByRole('listitem')).toHaveText([
    /The site in this tab\./,
    /Turn Cookie Oven off on this site only\./,
    /Your cookie\./,
    /Finish the setup/, // setupDone is false in a new profile
    /Pick a new cookie/,
    /See what Cookie Oven did\./,
  ]);
  await expect(help.getByRole('button', { name: 'Got it' })).toBeFocused();
  await popup.keyboard.press('Escape');
  await expect(help).toHaveCount(0);
  await expect(helpButton).toBeFocused();
  await helpButton.press('Enter');
  await help.getByRole('button', { name: 'Got it' }).click();
  await expect(help).toHaveCount(0);
  await expect(helpButton).toBeFocused();
});

test('reduced motion: the cookie does not turn, and after pause and resume no animation runs', async ({ context, worker, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  await popup.emulateMedia({ reducedMotion: 'reduce' });
  await popup.reload();
  const none = () => popup.evaluate(() => document.getAnimations().length);
  await expect(popup.getByRole('img', { name: 'Ordinary cookie with 5 chips' })).toBeVisible();
  expect(await none()).toBe(0);
  await popup.getByRole('button', { name: 'Pause on this site' }).click();
  await expect(popup.locator('.half')).toHaveCount(2);
  expect(await none()).toBe(0);
  await popup.getByRole('button', { name: 'Pause on this site' }).click();
  await expect(popup.locator('.half')).toHaveCount(0);
  await expect(popup.locator('.cookie > svg:not(.shadow)')).toHaveCSS('visibility', 'visible'); // the whole cookie is back
  expect(await none()).toBe(0);
  await expect.poll(async () => (await stored(worker)).paused).toEqual([]);
});

test('without reduced motion the cookie turns', async ({ context, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  await expect(popup.getByRole('img', { name: 'Ordinary cookie with 5 chips' })).toBeVisible();
  const names = await popup.evaluate(() => document.getAnimations().map((a) => (a as CSSAnimation).animationName ?? ''));
  expect(names.filter((n) => n.endsWith('-spin'))).toHaveLength(1); // svelte scopes the keyframes name
});

test('resume: the pieces slide back, and every frame shows the cookie or its two pieces (fix F1)', async ({ context, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  const pause = popup.getByRole('button', { name: 'Pause on this site' });
  await pause.click();
  await expect(popup.locator('.half')).toHaveCount(2);
  await popup.waitForTimeout(1_500); // the split ends (560 ms delay + 480 ms)
  const frames = popup.evaluate(
    () =>
      new Promise<{ blank: number[]; slid: boolean }>((resolve) => {
        const blank: number[] = [];
        let slid = false;
        const t0 = performance.now();
        const tick = () => {
          const whole = document.querySelector('.cookie > svg:not(.shadow):not(.half):not(.crack)')!;
          const halves = [...document.querySelectorAll('.half')];
          if (getComputedStyle(whole).visibility === 'hidden' && halves.length !== 2) blank.push(Math.round(performance.now() - t0));
          if (halves.some((h) => h.getAnimations().length)) slid = true;
          if (performance.now() - t0 < 700) setTimeout(tick, 30);
          else resolve({ blank, slid });
        };
        tick();
      }),
  );
  await pause.click();
  expect(await frames).toEqual({ blank: [], slid: true });
  await expect(popup.locator('.half')).toHaveCount(0);
});

test('the crack line is clipped to the cookie outline (fix F2)', async ({ context, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  await popup.getByRole('button', { name: 'Pause on this site' }).click();
  await expect(popup.locator('.crack .gap')).toHaveCount(1);
  expect(
    await popup.evaluate(() => {
      const holder = document.querySelector('.crack .gap')!.closest('[clip-path]');
      const id = holder?.getAttribute('clip-path')?.match(/#([^)]+)/)?.[1];
      const outline = id && document.getElementById(id)?.querySelector('path');
      return outline ? [outline.getAttribute('d'), /^rotate\(/.test(outline.getAttribute('transform') ?? '')] : null;
    }),
  ).toEqual([await popup.locator('.body > path').first().getAttribute('d'), true]);
});

// The animated properties on an element and on each ancestor up to main: [tag.class, properties][].
const moving = (el: import('@playwright/test').Locator) =>
  el.evaluate((node) => {
    const out: [string, string[]][] = [];
    for (let n: Element | null = node; n && n.tagName !== 'MAIN'; n = n.parentElement) {
      const props = n.getAnimations().flatMap((a) => (a.effect as KeyframeEffect).getKeyframes().flatMap((k) => Object.keys(k).filter((p) => !['offset', 'easing', 'composite', 'computedOffset'].includes(p))));
      if (props.length) out.push([`${n.tagName.toLowerCase()}.${n.classList[0] ?? ''}`, [...new Set(props)]]);
    }
    return out;
  });

test('Ingredients: only the cookie rolls; the name and the buttons fade (fix F3)', async ({ context, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  const cookie = popup.getByRole('img', { name: 'Ordinary cookie with 5 chips' });
  await expect(cookie).toBeVisible();
  await popup.getByRole('button', { name: 'Ingredients' }).click();
  const [cookieMoves, nameMoves, buttonMoves] = await Promise.all([moving(cookie), moving(popup.getByRole('heading', { name: 'Ordinary' })), moving(popup.getByRole('button', { name: 'Make an order' }))]);
  expect(cookieMoves.filter(([el]) => el.startsWith('section'))).toEqual([]); // the page itself does not turn
  expect(cookieMoves.some(([, props]) => props.includes('transform'))).toBe(true);
  expect(nameMoves.flatMap(([, p]) => p)).toEqual(['opacity']);
  expect(buttonMoves.flatMap(([, p]) => p)).toEqual(['opacity']);
});

test('the tray and the new cookie stay above the preset name during the bake (fix F5)', async ({ context, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  await popup.getByRole('button', { name: 'Make an order' }).click();
  await popup.getByRole('button', { name: 'Place order: Ordinary' }).click();
  // the tray at its end: out, with its transition done (read in the page, frame by frame)
  const [trayBottom, nameTop] = await popup.evaluate(
    () =>
      new Promise<number[]>((resolve) => {
        const tick = () => {
          const tray = document.querySelector('[aria-label="The new cookie on the tray"]')?.closest('.tray');
          if (tray?.classList.contains('out') && !tray.getAnimations().length) resolve([tray.getBoundingClientRect().bottom, document.querySelector('h2')!.getBoundingClientRect().top]);
          else requestAnimationFrame(tick);
        };
        tick();
      }),
  );
  expect(trayBottom).toBeLessThanOrEqual(nameTop);
});

test('a double click on Place order places one order (fix F10)', async ({ context, worker, server, openPopup }) => {
  await worker.evaluate(() => {
    (self as any).bakeWrites = 0;
    chrome.storage.onChanged.addListener((c) => c.bake && (self as any).bakeWrites++);
  });
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  await popup.getByRole('button', { name: 'Make an order' }).click();
  const phone = popup.getByRole('dialog', { name: 'Order a cookie' });
  await settled(phone);
  await phone.getByRole('button', { name: 'Next card' }).click();
  await phone.getByRole('button', { name: 'Place order: Plain' }).dblclick();
  // the new cookie comes 2.7 s after the order is saved; a second order would be saved before it
  await expect(popup.getByRole('img', { name: 'Plain cookie with 0 chips' })).toBeVisible({ timeout: 10_000 });
  expect(await worker.evaluate(() => (self as any).bakeWrites)).toBe(1);
});

test('focus stays inside the order phone and the Help dialog; Tab from the last control wraps (fix F11)', async ({ context, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  const inside = (dialog: string) => popup.evaluate((name) => !!document.activeElement?.closest(`[aria-label="${name}"]`), dialog);
  await popup.getByRole('button', { name: 'Make an order' }).click();
  const phone = popup.getByRole('dialog', { name: 'Order a cookie' });
  await settled(phone);
  await phone.getByRole('button', { name: 'Place order: Ordinary' }).focus();
  await popup.keyboard.press('Tab');
  expect(await inside('Order a cookie')).toBe(true);
  await phone.getByRole('button', { name: 'Close' }).focus();
  await popup.keyboard.press('Shift+Tab');
  expect(await inside('Order a cookie')).toBe(true);
  await expect(popup.getByRole('button', { name: 'Help: what each control does' })).toHaveJSProperty('inert', false);
  expect(await popup.locator('header').evaluate((h) => (h as HTMLElement).inert)).toBe(true);
  await popup.keyboard.press('Escape');

  await popup.getByRole('button', { name: 'Help: what each control does' }).click();
  await expect(popup.getByRole('button', { name: 'Got it' })).toBeFocused();
  await popup.keyboard.press('Tab');
  expect(await inside('What each control does')).toBe(true);
  await popup.keyboard.press('Shift+Tab');
  expect(await inside('What each control does')).toBe(true);
});

test('Finish setup focuses the open setup tab and opens no second one (fix F15)', async ({ context, worker, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  const setupTabs = () => worker.evaluate(async () => (await chrome.tabs.query({})).filter((t) => t.url?.endsWith('/setup.html')).map((t) => t.active));
  expect(await setupTabs()).toEqual([false]);
  await popup.getByRole('button', { name: 'Finish setup' }).click();
  await expect.poll(setupTabs).toEqual([true]);
  await popup.getByRole('button', { name: 'Finish setup' }).click();
  await popup.waitForTimeout(500);
  expect(await setupTabs()).toEqual([true]);
  expect(context.pages().filter((p) => p.url().endsWith('/setup.html'))).toHaveLength(1);
});

// The boxes of the Help notes and of the controls they mark: no note may cover a marked control.
const helpOverlaps = (popup: import('@playwright/test').Page) =>
  popup.evaluate(() => {
    const box = (e: Element) => e.getBoundingClientRect();
    const hit = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const marks = [...document.querySelectorAll('[data-help]')].filter((e) => e.getClientRects().length);
    const notes = [...document.querySelectorAll('[role="dialog"] li')];
    return notes.flatMap((n) => marks.filter((m) => hit(box(n), box(m))).map((m) => `${n.textContent!.trim().slice(0, 20)} covers ${m.getAttribute('data-help')!.slice(0, 20)}`));
  });

test('Help notes do not cover the controls they explain, on the home page with Finish setup and on Ingredients (fix F6)', async ({ context, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  await front(popup);
  await expect(popup.getByRole('button', { name: 'Finish setup' })).toBeVisible();
  await popup.waitForTimeout(1_000); // the cookie's and the buttons' entry ends
  await popup.getByRole('button', { name: 'Help: what each control does' }).click();
  await expect(popup.getByRole('dialog', { name: 'What each control does' }).getByRole('listitem')).toHaveCount(6);
  expect(await helpOverlaps(popup)).toEqual([]);
  await popup.keyboard.press('Escape');
  await popup.getByRole('button', { name: 'Ingredients' }).click();
  await popup.waitForTimeout(1_500); // the packages' entry ends
  await popup.getByRole('button', { name: 'Help: what each control does' }).click();
  await expect(popup.getByRole('dialog', { name: 'What each control does' }).getByRole('listitem')).toHaveCount(5); // site, pause, back, period, packages
  expect(await helpOverlaps(popup)).toEqual([]);
});

test('the popup opens with the cookie and both buttons in place: no intro at the first render (N1)', async ({ context, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  await expect(popup.getByRole('button', { name: 'Make an order' })).toBeAttached();
  // every 30 ms for 400 ms: the cookie and both buttons are there, and nothing moves or fades them
  const frames = await popup.evaluate(async () => {
    const still = (sel: string) => {
      const el = document.querySelector(sel);
      if (!el) return `${sel} missing`;
      for (let e: Element | null = el; e; e = e.parentElement) if (e.getAnimations().length) return `${sel} animates`;
      return '';
    };
    const out: string[] = [];
    for (let t = 0; t < 400; t += 30) {
      out.push(...['[data-help^="Your cookie"]', '.actions button:first-child', '.actions button:last-child'].map(still).filter(Boolean));
      await new Promise((r) => setTimeout(r, 30));
    }
    return out;
  });
  expect(frames).toEqual([]);
});

test('back on My cookie, the name and Finish setup fade in after the packages have gone (N2)', async ({ context, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  await popup.getByRole('button', { name: 'Ingredients' }).click();
  await popup.waitForTimeout(1_500);
  // each frame while a package still flies out: the caption and Finish setup are not yet shown
  const seen = await popup.evaluate(async () => {
    (document.querySelector('.back') as HTMLElement).click();
    const out: string[] = [];
    const op = (el: Element | null) => (el ? Math.min(...[el, el.parentElement!].map((e) => +getComputedStyle(e).opacity)) : 0);
    for (let i = 0; i < 40; i++) {
      await new Promise(requestAnimationFrame);
      if (!document.querySelector('.cell')) break;
      for (const sel of ['h2', '.finish']) if (op(document.querySelector(sel)) > 0.05 && document.querySelector(sel)?.closest('.home')) out.push(`${sel} ${op(document.querySelector(sel)).toFixed(2)}`);
    }
    return out;
  });
  expect(seen).toEqual([]);
  await expect(popup.getByRole('heading', { name: 'Ordinary' })).toBeVisible();
});

// For each Help note: is its centre nearer to its own control than to every other marked control?
const farNotes = (popup: import('@playwright/test').Page) =>
  popup.evaluate(() => {
    const marks = [...document.querySelectorAll('[data-help]')].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect());
    const notes = [...document.querySelectorAll('[role="dialog"] li')].map((e) => e.getBoundingClientRect());
    const dist = (x: number, y: number, r: DOMRect) => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
    return notes.flatMap((n, i) => {
      const [x, y] = [n.left + n.width / 2, n.top + n.height / 2];
      const own = dist(x, y, marks[i]);
      return marks.flatMap((m, j) => (j !== i && dist(x, y, m) < own ? [`note ${i + 1} is nearer to control ${j + 1}`] : []));
    });
  });

test('each Help note sits nearer to its own control than to any other, on the home page and on Ingredients (N3)', async ({ context, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  await front(popup);
  await expect(popup.getByRole('button', { name: 'Finish setup' })).toBeVisible();
  await popup.waitForTimeout(1_000);
  await popup.getByRole('button', { name: 'Help: what each control does' }).click();
  await expect(popup.getByRole('dialog', { name: 'What each control does' }).getByRole('listitem')).toHaveCount(6);
  expect(await farNotes(popup)).toEqual([]);
  await popup.keyboard.press('Escape');
  await popup.getByRole('button', { name: 'Ingredients' }).click();
  await popup.waitForTimeout(1_500);
  await popup.getByRole('button', { name: 'Help: what each control does' }).click();
  await expect(popup.getByRole('dialog', { name: 'What each control does' }).getByRole('listitem')).toHaveCount(5);
  expect(await farNotes(popup)).toEqual([]);
});

test('the site name lines up with the logo, 360 px wide; in Help its badge sits outside the name (F7)', async ({ context, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  await popup.setViewportSize({ width: 360, height: 560 });
  const textLeft = () => popup.locator('.site span').evaluate((s) => {
    const r = document.createRange();
    r.selectNodeContents(s);
    return r.getBoundingClientRect().left;
  });
  const logoLeft = await popup.locator('header img').evaluate((i) => i.getBoundingClientRect().left);
  expect(await textLeft()).toBe(logoLeft);
  await popup.getByRole('button', { name: 'Help: what each control does' }).click();
  await expect(popup.getByRole('button', { name: 'Got it' })).toBeFocused();
  const covered = await popup.locator('.site span').evaluate((s) => {
    const r = document.createRange();
    r.selectNodeContents(s);
    const t = r.getBoundingClientRect();
    return [...document.querySelectorAll('.badge')].map((b) => b.getBoundingClientRect()).filter((b) => b.left < t.right && t.left < b.right && b.top < t.bottom && t.top < b.bottom).length;
  });
  expect(covered).toBe(0);
});

test('a long site name: in Help no badge covers a control, the name or another badge, and no note covers another note (F8)', async ({ context, server, openPopup }) => {
  await (await context.newPage()).goto(`http://www.the-very-long-online-cookie-shop-name.com:${new URL(server).port}/blank.html`);
  const popup = await openPopup();
  await popup.setViewportSize({ width: 360, height: 560 });
  await expect(popup.locator('.site span')).toContainText('the-very-long-online-cookie-shop-name');
  await popup.getByRole('button', { name: 'Help: what each control does' }).click();
  await expect(popup.getByRole('button', { name: 'Got it' })).toBeFocused();
  const bad = await popup.evaluate(() => {
    const hit = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const badges = [...document.querySelectorAll('.badge')].map((b) => b.getBoundingClientRect());
    const marks = [...document.querySelectorAll('[data-help]')].filter((e) => e.getClientRects().length);
    const notes = [...document.querySelectorAll('[role="dialog"] li')].map((e) => e.getBoundingClientRect());
    const text = (e: Element) => (e.matches('.site span') ? (() => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); })() : e.getBoundingClientRect());
    const out: string[] = [];
    badges.forEach((b, i) => {
      marks.forEach((m, j) => (j !== i || m.matches(".site span")) && hit(b, text(m)) && out.push(`badge ${i + 1} covers control ${j + 1}`));
      badges.forEach((o, j) => j > i && hit(b, o) && out.push(`badge ${i + 1} covers badge ${j + 1}`));
    });
    notes.forEach((n, i) => notes.forEach((o, j) => j > i && hit(n, o) && out.push(`note ${i + 1} covers note ${j + 1}`)));
    return out;
  });
  expect(bad).toEqual([]);
});

test('a crowded popup (a wide system font): on Ingredients no Help note covers a control or another note (CI)', async ({ context, server, openPopup }) => {
  await (await context.newPage()).goto(`${server}/blank.html`);
  const popup = await openPopup();
  await front(popup);
  // text wider than the platform fonts at 11 px: the good spots of the notes do not all fit
  await popup.addStyleTag({ content: '.note { font-size: 13px !important; line-height: 16px !important; }' });
  await popup.getByRole('button', { name: 'Ingredients' }).click();
  await popup.waitForTimeout(1_500); // the packages' entry ends
  await popup.getByRole('button', { name: 'Help: what each control does' }).click();
  await expect(popup.getByRole('dialog', { name: 'What each control does' }).getByRole('listitem')).toHaveCount(5);
  expect(await helpOverlaps(popup)).toEqual([]);
  const notesHit = await popup.evaluate(() => {
    const n = [...document.querySelectorAll('[role="dialog"] li')].map((e) => e.getBoundingClientRect());
    return n.flatMap((a, i) => n.flatMap((b, j) => (j > i && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom ? [`note ${i + 1} covers note ${j + 1}`] : [])));
  });
  expect(notesHit).toEqual([]);
});
