import { test } from './fixtures.ts';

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
