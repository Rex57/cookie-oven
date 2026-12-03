import { test as base, chromium, type BrowserContext, type Page, type Worker } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { createServer, type RequestListener } from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..', '..');
export const dist = join(root, 'dist', 'chromium');
const pages = join(import.meta.dirname, 'pages');

// Serves test/e2e/pages.
const pageHandler: RequestListener = async (req, res) => {
  const name = new URL(req.url ?? '/', 'http://x').pathname.slice(1);
  try {
    const body = await readFile(join(pages, name.replace(/[^\w.-]/g, '')));
    res.writeHead(200, { 'content-type': 'text/html' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
};

const isSetup = (p: Page) => p.url().endsWith('/setup.html');

export const test = base.extend<{ context: BrowserContext; worker: Worker; extensionId: string; setupPage: Page; server: string; facebook: string; openPopup: () => Promise<Page> }>({
  context: async ({}, use) => {
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      // facebook.com resolves to the test server, for the login-site cases; www.example.com too, for the store screenshots.
      args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`, '--host-resolver-rules=MAP facebook.com 127.0.0.1, MAP *.facebook.com 127.0.0.1, MAP www.example.com 127.0.0.1, MAP www.the-very-long-online-cookie-shop-name.com 127.0.0.1'],
      ignoreHTTPSErrors: true, // the facebook fixture's self-signed certificate
    });
    await use(context);
    await context.close();
  },
  // The extension's service worker: worker.evaluate runs code with the chrome API, as the extension.
  worker: async ({ context }, use) => {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    // An event before the worker's script has run is lost: wait for its listeners (the bundle takes a moment to start).
    await worker.evaluate(() => chrome.cookies.onChanged.hasListeners());
    // The install opens the setup tab (run 4, D2): wait for it, so a test's own page opens after it and stays the active tab.
    if (!context.pages().some(isSetup)) await context.waitForEvent('page', isSetup);
    await use(worker);
  },
  extensionId: async ({ worker }, use) => {
    await use(new URL(worker.url()).host);
  },
  // The setup tab the install opened.
  setupPage: async ({ context, worker }, use) => {
    const page = context.pages().find(isSetup)!;
    await page.waitForLoadState();
    await use(page);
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
    const server = createServer(pageHandler);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const { port } = server.address() as { port: number };
    await use(`http://127.0.0.1:${port}`);
    server.close();
  },
  // Serves test/e2e/pages as https://www.facebook.com:<port> (HSTS preload forces https there), with a self-signed certificate.
  facebook: async ({}, use) => {
    const dir = mkdtempSync(join(tmpdir(), 'cookie-oven-tls-'));
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=www.facebook.com', '-keyout', join(dir, 'key.pem'), '-out', join(dir, 'cert.pem')], { stdio: 'ignore' });
    const server = createHttpsServer({ key: await readFile(join(dir, 'key.pem')), cert: await readFile(join(dir, 'cert.pem')) }, pageHandler);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const { port } = server.address() as { port: number };
    await use(`https://www.facebook.com:${port}`);
    server.close();
  },
});

export { expect } from '@playwright/test';

// Linux headless Chromium draws no inactive tab: a new animation there never starts, and a click waits for a still
// element (the CI runner). A test that needs the popup drawn brings it to the front once it has read the active tab.
export async function front(popup: Page) {
  await popup.locator('.site').waitFor(); // shown when the popup has its settings and the active tab
  await popup.bringToFront();
}
