import { test as base, chromium, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..', '..');
const dist = join(root, 'dist', 'chromium');
const pages = join(import.meta.dirname, 'pages');

export const test = base.extend<{ context: BrowserContext; worker: Worker; extensionId: string; server: string; openPopup: () => Promise<Page> }>({
  context: async ({}, use) => {
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
    });
    await use(context);
    await context.close();
  },
  // The extension's service worker: worker.evaluate runs code with the chrome API, as the extension.
  worker: async ({ context }, use) => {
    await use(context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker')));
  },
  extensionId: async ({ worker }, use) => {
    await use(new URL(worker.url()).host);
  },
  // Opens the popup page in an inactive tab, so the active tab of the window stays the test page (Playwright cannot click the toolbar icon).
  openPopup: async ({ context, worker, extensionId }, use) => {
    await use(async () => {
      const [page] = await Promise.all([
        context.waitForEvent('page'),
        worker.evaluate((url) => chrome.tabs.create({ url, active: false }), `chrome-extension://${extensionId}/popup.html`),
      ]);
      await page.waitForLoadState();
      return page;
    });
  },
  // Serves test/e2e/pages on 127.0.0.1 at a free port.
  server: async ({}, use) => {
    const server = createServer(async (req, res) => {
      const name = new URL(req.url ?? '/', 'http://x').pathname.slice(1);
      try {
        const body = await readFile(join(pages, name.replace(/[^\w.-]/g, '')));
        res.writeHead(200, { 'content-type': 'text/html' }).end(body);
      } catch {
        res.writeHead(404).end();
      }
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const { port } = server.address() as { port: number };
    await use(`http://127.0.0.1:${port}`);
    server.close();
  },
});

export { expect } from '@playwright/test';
