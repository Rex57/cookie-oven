# Cookie Oven: run plan

Ordered kiss-harness runs that build [the system design](cookie-extension.md). Each run starts in a new session with its request below; harness step 1 reads this brief and the design document and asks only what is still open.

Before run 1 (kiss-harness "Before the first run"): `main` has no commit yet, and HEAD is on the throwaway branch `prototype/popup-ui`. Create a clean `main` with `git switch --orphan main` (this removes the prototype files from the working tree; they stay on their branch), then the facts file, the git-ignore lines and the CodeGraph index.

## 1. Core: presets and the pop-up answer on Chromium
- **Deliverable:** Cookie Oven loads as an unpacked MV3 extension in Chrome. A plain popup (no art yet) lists the four presets and saves the choice; "Pause on this site" works; on a page with a consent pop-up, autoconsent rejects it (Ordinary, Plain, Custom) or accepts it (Extra Chocochip), and hides a pop-up it cannot answer.
- **Builds on:** Presets; Pop-up engine and cookie list; autoconsent in Manifest V3; Pop-ups with no answer rule; Pause on a site; the stack (Modules and interfaces: presets, site, settings, consent, background, build).
- **Depends on:** none.
- **Request:** "Build run 1 of docs/design/cookie-extension-run-plan.md: the repo skeleton (package.json, TypeScript, esbuild with the Svelte plugin, manifest.chromium.json, MIT LICENSE, a short README), the modules presets, site, settings and consent and the background wiring from docs/design/cookie-extension.md, and a plain Svelte popup that sets the preset and the pause. Tracer bullet first: the unpacked extension answers the pop-up on a local test page in Playwright."

## 2. The cleanup and the consent reset
- **Deliverable:** with Ordinary, a known Marketing cookie (for example `_fbp`) set on a test page is gone at once; with Plain, a known Analytics cookie (`_ga`) is also gone; a login cookie (also every cookie of a login site such as facebook.com) or an unknown cookie stays. The first sweep deletes refused known cookies already in the browser; until run 4's setup page, it runs at install. A change to a stricter preset deletes the consent-tool cookies once, and the pop-up comes back with the new answer.
- **Builds on:** Cookie list matching rule; Cleanup: when and on which cookies; Cleanup prior art; Sites that already hold a consent answer; Private windows (Modules and interfaces: classifier, cleanup; Data: cookie-table.json).
- **Depends on:** 1.
- **Request:** "Build run 2 of docs/design/cookie-extension-run-plan.md: the classifier (cookie table built from the vendored Open Cookie Database JSON by the matching rule in docs/design/cookie-extension.md) and the cleanup module (onCookieChanged, sweep, resetConsentCookies), wired into the background."

## 3. The Ingredients ledger
- **Deliverable:** the plain popup shows the six counts for this site and for all time; a tracker a site sets again counts once per browser session; private windows record nothing; closing the browser clears the per-site counts.
- **Builds on:** Ingredients; Private windows (Modules and interfaces: ledger; Data).
- **Depends on:** 2.
- **Request:** "Build run 3 of docs/design/cookie-extension-run-plan.md: the ledger module and its calls from consent and cleanup, with the counts in the plain popup."

## 4. The Cookie Oven UI
- **Deliverable:** the popup and the setup page as in the prototype on the branch `prototype/popup-ui` (prototypes/popup-svelte): the palette (warm white, black, burnt orange) and Bodoni Moda italic, bundled; the turning cookie, a new random cookie at each order (kept in storage.local `bake`); the "?" help marks; the pause animation (random crack, crumbs, two pieces apart until resume); "Make an order" with the phone and the swipe cards (Toppings for Custom); the oven, the door and the tray; the Ingredients page with jars, bag, butter wrap, egg tray and shaker, with hover and focus details; the setup page with "Start baking", which runs the first sweep and the consent reset in place of run 2's run at install; new SVG art and the oven toolbar icon at 16, 32, 48 and 128 px; reduce motion stops all animation. The run ends only when the owner approves the art.
- **Builds on:** Popup and setup screen design; Final art (owner answer Q41) (Modules and interfaces: ui).
- **Depends on:** 3.
- **Request:** "Build run 4 of docs/design/cookie-extension-run-plan.md: the Svelte popup and setup page from the prototype on the branch prototype/popup-ui, rebuilt as product code on the real settings and ledger (palette, font, help marks, pause split and random bake as in the ui module of docs/design/cookie-extension.md), with new SVG art; the owner approves the art at the end of the run."

## 5. Chromium release
- **Deliverable:** a release zip from `npm run build -- --target chromium` that passes a Load unpacked check; the privacy policy page (GitHub Pages) and the same text in the extension; the store text, the permission reasons and the screenshots; the license notices (autoconsent MPL-2.0, Open Cookie Database Apache-2.0, tldts MIT, Bodoni Moda OFL-1.1); the weekly bump workflow for autoconsent and the cookie list; a CI workflow that runs `npm run check` on each push and pull request. The owner creates the store accounts, runs the hand searches, and says when to push the public repo and upload.
- **Builds on:** Store release checklist; Rule updates and release rhythm; Languages (Security; Privacy; Observability).
- **Depends on:** 4.
- **Request:** "Build run 5 of docs/design/cookie-extension-run-plan.md: the release build, the privacy page and in-product disclosure, the store package, the weekly bump workflow (its test fails on a new list name that is a plain word or holds a session, opt-out or consent word, until a person sorts that name) and the CI workflow. Any push or upload is the owner's gate."

## 6. Safari (version 2)
- **Deliverable:** "Cookie Oven for Safari" runs on a real Mac and iPhone from Xcode: the pop-up answer (eval rules with world "MAIN"), the cleanup on cookies.onChanged (or the page-load fallback if the device test fails), the setup step for "Allow on all websites"; an App Store submission package. The owner has joined the Apple Developer Program and made the app record.
- **Builds on:** Safari: cleanup trigger and autoconsent eval; Safari: packaging, account and setup.
- **Depends on:** 5.
- **Request:** "Build run 6 of docs/design/cookie-extension-run-plan.md: the Safari target with xcrun safari-web-extension-packager, the Safari setup step, and the device tests on a Mac and an iPhone."
