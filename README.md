# Cookie Oven

Cookie Oven is a Chrome extension (Manifest V3) that answers cookie consent pop-ups for you. You pick a preset once; on every site Cookie Oven accepts or rejects the pop-up from that preset. It uses the rules of DuckDuckGo's [autoconsent](https://github.com/duckduckgo/autoconsent) (MPL-2.0). It has no account, no telemetry, and sends no data off your device.

The design is in [docs/design/cookie-extension.md](docs/design/cookie-extension.md); terms are in [GLOSSARY.md](GLOSSARY.md).

## Build

Node 26 or later.

```sh
npm install
npm run build -- --target chromium
```

The unpacked extension is in `dist/chromium/`.

## Load it in Chrome

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select the `dist/chromium` folder.

## Test

`npm run check` runs the type check, the unit tests, the build and the Playwright tests. The first time, run `npx playwright install chromium`.

## License

MIT, see [LICENSE](LICENSE).
