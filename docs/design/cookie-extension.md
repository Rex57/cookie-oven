# Cookie Oven: system design

Version 1 (Chromium) and version 2 (Safari) of the Cookie Oven browser extension. Settled with the owner on 2026-12-02. Terms are in [GLOSSARY.md](../../GLOSSARY.md). The build order is in [cookie-extension-run-plan.md](cookie-extension-run-plan.md).

## Context

Every site asks about cookies. The reject path is often hidden, and some sites set tracking cookies after the user said no. Cookie Oven lets the user pick a **preset** once. On every site it gives the **consent pop-up** an answer from that preset (the **pop-up answer**), then deletes the known tracking cookies the preset refuses (the **cleanup**).

Prior art (decision "Prior art"): no tool does both. Consent-O-Matic answers pop-ups per type but has had no commit since 2025-11-07 and has no cleanup. Super Agent is paid and closed. DuckDuckGo's autoconsent is a library with daily rule releases but ships no product. Cookie AutoDelete deletes all cookies of a site after the tab closes, and answers no pop-ups.

Platforms (decision "Store and platform facts"): Chrome, Edge and Brave on the desktop first, from the Chrome Web Store and Edge Add-ons. Safari on macOS, iOS and iPadOS second, from the App Store as "Cookie Oven for Safari". Chrome on Android runs no extensions.

## Goals and non-goals

Goals:
1. A one-time setup: four presets (Extra Chocochip, Ordinary as the default, Plain, Custom).
2. The pop-up answer on every site, through autoconsent; a pop-up with no answer rule is hidden.
3. The cleanup: known Analytics and Marketing cookies the preset refuses are deleted at once, on every domain.
4. The Ingredients page: what Cookie Oven did, on this site and for all time; this is the "we check that it did" proof.
5. A pause for one site.
6. The cookie UI: page 1 shows only the turning cookie; ordering through a phone app; the oven; the Ingredients page with packages.
7. Version 1 in the Chrome Web Store and Edge Add-ons; version 2 in the App Store for Safari.

Hard limits: no account and no telemetry, and no data leaves the device; Manifest V3 with all code and rules in the package; MIT license, public repo Rex57/cookie-oven; TypeScript and esbuild, Svelte for the UI; fonts ship in the package (no font download); every choice has a text name and a keyboard path, and "reduce motion" stops all animation; the cleanup never deletes a Necessary, Functional or unknown cookie, nor any cookie of a **login site**.

Non-goals: Android and Firefox; preset sync between devices; a rule editor; paid features; a "report a site" button; languages other than English in version 1; 3D art.

## Modules and interfaces

Each runtime piece of the extension is one **module** with a small **interface**. The browser API objects (`chrome.cookies`, `chrome.storage`, `chrome.scripting`) are the **seams**: every module takes the API subset it needs as an argument and never reaches for the global. The real API is one **adapter**; the in-memory fake each test passes is the second. No module defines its own port types: the values stay in the form the platform gives them.

| Module | Interface | What it hides (depth) |
|---|---|---|
| **presets** | `PRESETS` (id, name, label); `policyFor(preset) → { answer: 'accept' \| 'reject', refused: Set<'analytics' \| 'marketing'> }`; `isStricter(from, to) → boolean` | The preset table (decision "Presets"). The one place a preset's meaning lives; the UI, the pop-up answer and the cleanup read it. |
| **classifier** | `classify(name, domain) → 'analytics' \| 'marketing' \| 'consent-tool' \| 'needed' \| 'unknown'`; build time: `buildCookieTable(openCookieDatabaseJson) → table` | The matching rule (decision "Cookie list matching rule", reopened in run 2): about 1,087 rules from names of 4+ characters (exact names and 4+ character prefixes), with no domain check; a name under 4 characters only on the domain the list gives for it, and `_ga` everywhere; the common-word and consent-tool filters; the needed-name veto; a cookie whose own name contains session, sess, auth, token, login, csrf, xsrf or jwt is never a delete class (the list marks generic login names such as `sessionid` and `auth_token` as Marketing). A plain-word list name (`data-`, `partner-`, `visitor`, `visitor_id`, `visitor-id`, `uuid`, `version`, `viewer`, `sync`, `hash`, `audit`, `audience`, `Conversion`, `DISPATCHER`, `lantern`, `pluto`, `guest_id`, `personalization_id`, `_routing_id`, `CAID`) matches only on its list host or a subdomain, as a short name does; with no list host it is never a delete class. An opt-out record (a name with optout, opt_out, opt-out or opout) is never deleted, by the cleanup or the consent reset. A cookie on a login site (Google, YouTube, Facebook, Messenger, Instagram, Threads, WhatsApp, X (Twitter), LinkedIn, Microsoft (Live, Bing), Yahoo, TikTok, Snapchat, Pinterest, Reddit, Amazon, Apple, GitHub and HubSpot, on any country domain) is always `needed`: the list marks login cookies such as Google's `SAPISID` and Facebook's `c_user` as Marketing. The consent-tool class: the list's names with consent, cmp, gdpr, optanon, cookielaw, usprivacy or didomi in them, or that start with `cky-`, without the opt-out records `usprivacy`, `mtm_consent_removed` and `dtm_gdpr_delete`. |
| **site** | `siteOf(urlOrCookieDomain) → registrable domain` | Public-suffix rules, through the `tldts` package. The one definition of "a site" for the pause and the counts. |
| **settings** | `readSettings(storage) → { preset, paused: string[], setupDone, seed }`; `finishSetup(storage, preset)`; `placeOrder(storage, preset, seed)`; `setPaused(storage, site, on)` | The storage keys in `storage.local`. The popup and setup page write through it; the background reacts to `storage.onChanged`. |
| **ledger** (Ingredients) | `record(storage, event)`; `readCounts(storage, site) → { site: Counts, all: Counts }` | The count rules (decision "Ingredients"): Flour = page visits with work, Sugar = pop-ups answered, Chocochips = Marketing trackers, Butter = Analytics trackers, Eggs = hidden pop-ups, Salt = unknown cookies left alone; a returned tracker counts once per site per browser session; nothing from private windows; per-site counts only in `storage.session`, totals in `storage.local`. |
| **cleanup** | `createCleanup({ cookies, storage }) → { onCookieChanged(changeInfo), sweep(), resetConsentCookies() }` | Decisions "Cleanup: when and on which cookies", "Sites that already hold a consent answer" and "Cleanup prior art": classify, check the preset and the pause, delete on every store with the exact `partitionKey`, treat a failed or null `remove` as a failure and confirm with a second read on Chrome, skip `overwrite` events, record to the ledger. The pause: `cookies.onChanged` names only the cookie's own domain, so a cookie is skipped when its own site or its partition's top site is paused; a third-party tracker set during a visit to a paused site is still deleted. |
| **consent** (pop-up answer) | Background: `handleConsentMessage(msg, sender, { runtime, scripting, storage }) → reply` (`runtime` gives the extension id for the sender check). Content script: starts `new AutoConsent(send)` and forwards messages. | autoconsent's message protocol (decision "autoconsent in Manifest V3"): `init` gets the compact rules filtered by the URL for a reject preset, or the full rules for accept, and a config (`autoAction` from `policyFor`, `enableCosmeticRules: true`, `enabled: false` when the tab's site is paused); `eval` runs `evalSnippets[id]` with `world: "MAIN"`, and an unknown id or a failed run gives `false`; results go to the ledger. After a hide (a hide-only rule with a reject preset), the content script removes a scroll lock (`overflow: hidden`) on `html` and `body`. |
| **background** | none (wiring only) | `onInstalled` opens the setup page; `cookies.onChanged` → cleanup; `runtime.onMessage` → consent; `storage.onChanged` with a stricter preset (one that refuses a type the old one allowed, or changes accept to reject) → `resetConsentCookies()` and `sweep()`. |
| **ui** | Two pages: `popup.html`, `setup.html` | Svelte; palette warm white #FFF8F2, black #190300, burnt orange #FB5E0D; Bodoni Moda italic for titles, cookie names and big buttons, upright sans for small text. Popup: the turning cookie (each order bakes a new random cookie: shape, bake colour, chip places; the chip count shows the preset); a "?" that rings and labels each control; "Pause on this site" (the cookie stops, cracks along a new random line, drops crumbs and breaks into two pieces that stay apart until the user resumes); "Make an order" (a phone with swipe cards and Toppings for Custom), the oven sequence, the Ingredients page (jars, bag, butter wrap, egg tray, shaker; hover and focus show the numbers). Setup: the swipe cards with Ordinary selected and "Start baking", which sets the preset and runs the first sweep and the consent reset; on Safari one more step for "Allow on all websites". |
| **build** | `npm run build -- --target chromium \| safari` → `dist/<target>/` and a zip | esbuild with the Svelte plugin; the cookie table from the vendored Open Cookie Database JSON; autoconsent's full `rules.json`; one manifest per target; the Safari target goes to `xcrun safari-web-extension-packager`. |

Test surface: each module is tested through the interface above. presets, classifier and site are pure. cleanup, ledger and settings take fake `cookies` and `storage` objects. consent and the UI are tested end to end: the unpacked extension in Chromium (Playwright) against a local page with a consent pop-up. Each harness run settles its own test seams.

Permissions (decision "autoconsent in Manifest V3"): host `*://*/*`, `scripting`, `storage`, `cookies`. Chrome shows one warning: "Read and change all your data on all websites".

## Data

| Where | Key | Shape | Lifetime |
|---|---|---|---|
| storage.local | `preset` | `{ kind: 'extra' \| 'ordinary' \| 'plain' \| 'custom', analytics: boolean, marketing: boolean }` | until the user changes it |
| storage.local | `paused` | registrable domains the user paused | until the user resumes each |
| storage.local | `setupDone` | boolean | install lifetime |
| storage.local | `bake` | `{ seed: number }`: the look of the last baked cookie | until the next order |
| storage.local | `totals` | `Counts` = `{ flour, sugar, chocochips, butter, eggs, salt }` | install lifetime |
| storage.session | `siteCounts` | `Record<site, Counts>` | until the browser closes |
| storage.session | `seen:<site>|<cookieName>` | `true`: one key per cookie name already counted on that site (the once-per-session rule); a full storage.session drops all of them and counting goes on | until the browser closes |
| storage.session | `pages` | `Record<tabId, { site, popup, flour }>`: each tab's current page and whether it has counted its pop-up and its Flour (at most one each per page load) | until the browser closes |
| storage.session | `resetUnfinished`, `sweepUnfinished` | `true` while the consent reset or a sweep runs; the next service-worker start finishes one that is still set | until the job ends |
| package | the cookie table, bundled into the background script | built from the vendored Open Cookie Database file (Apache-2.0) at build time | per release |
| package | autoconsent `rules.json` and `compact-rules.json`, bundled into the background script | full rules (about 1.2 MB, 1,712 rules in 18.16.0) for accept; compact rules (about 0.6 MB), filtered by the page URL, for reject (MPL-2.0) | per release |

The Open Cookie Database JSON is vendored in the repo and the build reads it from disk: builds are repeatable and make no network call. A weekly automated pull request bumps autoconsent and the vendored list; the owner publishes a store update by hand about once a month (decision "Rule updates and release rhythm").

## Rejected options

| Option | Reason | Decision |
|---|---|---|
| Fork Consent-O-Matic for per-type answers in the pop-up | No commit since 2025-11-07, no library, 201 rule files one person cannot keep current | Pop-up engine and cookie list |
| Download rule updates at runtime | Chrome bans an engine that runs commands fetched as data; hard limit | Rule updates and release rhythm |
| One-click install from GitHub | Chrome on Windows and macOS blocks off-store installs; Safari needs a signed app | Install without a store |
| The name "Cookie Factory" | The exact name is in the Chrome Web Store | Name check: Cookie Factory |
| Plain deletes Functional cookies (the first preset table) | The list's Functional holds login, session and consent cookies; users would be logged out | Presets |
| A domain check in the matching rule | The list's domain field is free text and wrong for first-party trackers such as `_fbp` | Cookie list matching rule |
| Delete at page load, at tab close, or after a delay with an open-tab check | The tracker is already sent; the delay is needed only when a tool deletes all of a site's cookies | Cleanup: when and on which cookies; Cleanup prior art |
| Per-site counts on disk | That is a browsing history | Ingredients |
| Leave a pop-up with no answer rule on screen | The user sees pop-ups the product promises to handle | Pop-ups with no answer rule |
| Filter out autoconsent's eval rules; ship only compact rules; ask for `tabs` or `webNavigation` | Loses about 60 rules (OneTrust, Cookiebot, Didomi); compact rules cannot accept; an extra "Read your browsing history" warning | autoconsent in Manifest V3 |
| Rust or Go core through WebAssembly; WXT or Plasmo; React; three.js | Browser APIs and autoconsent are JavaScript; no speed gain; fewer tools; the popup needs nothing more than Svelte | Stack (owner answers Q15 to Q17) |
| Concepts A (tray) and C (oven knob); order app as a menu list | The owner picked concept B and the swipe cards | Popup and setup screen design |
| A Safari-only cleanup path from the start; Safari below 18 | More code before a device test shows a need; older Safari skips HttpOnly cookies | Safari: cleanup trigger and autoconsent eval |
| App Store Connect zip upload | Forum reports of failures; Xcode is the proven route | Safari: packaging, account and setup |
| A message protocol between the popup and the background | Extension pages can read and write `chrome.storage` directly; the background reacts to `storage.onChanged` (cut in the ponytail pass of this document) | this document |
| Our own port interfaces around the browser APIs | The API objects already are the seam; tests pass fakes of the same shape (cut in the ponytail pass) | this document |
| Palettes 1 to 9 of the owner's designer reference | Cold greys, greens and blues; set 10 fits an oven and a cookie | Popup and setup screen design |
| Italic for all text; Playfair Display or Instrument Serif | Small italic text is hard to read; the owner picked Bodoni Moda | Popup and setup screen design |
| A crack that stays joined while the site is paused | The owner wants the two pieces apart | Popup and setup screen design |
| A step-by-step help tour | Each page has 3 to 5 controls, so all notes fit at once | Popup and setup screen design |
| An options page | The popup and the setup page hold every setting (cut in the ponytail pass) | this document |
| Delete every Analytics or Marketing name of the list on any domain (the first matching rule) | The list marks login cookies as Marketing (Google `HSID`, `SAPISID`, `__Secure-3PSID`; Facebook `c_user`, `datr`; X `auth_token`; LinkedIn `bcookie`; Instagram `sessionid`): the default preset would log users out | Cookie list matching rule (reopened in run 2) |
| Delete a listed cookie only off the list's own domain, with no login-site list | It keeps every ad-network cookie on its own domain, such as `IDE` on doubleclick.net | Cookie list matching rule (reopened in run 2) |
| Skip every name under 4 characters | It misses `_ga`, `IDE` and `fr` | Cookie list matching rule (reopened in run 2) |
| Match plain-word list names (`data-`, `version`, `guest_id`) on every domain | A site's own `data-theme` or `guest_id` cart cookie would be deleted; they match only on their list host | Cookie list matching rule (reopened in run 2) |
| Delete opt-out records that the list marks as trackers (`__gpi_optout`, `optimizelyOptOut`) | The tracker starts again once its opt-out record is gone | Cookie list matching rule (reopened in run 2) |
| Delete list names that look like sessions (`sessionid`, `auth_token`, `intercom-session-`) | `sessionid` is the default login cookie of every Django site; the default preset would log users out; 46 of 1,095 list names are kept instead | Cookie list matching rule (reopened in run 2) |
| Delete opt-out records at the consent reset (`usprivacy`, `mtm_consent_removed`, `dtm_gdpr_delete`) | Their delete can turn tracking back on with no pop-up | Sites that already hold a consent answer (reopened in run 2) |
| Full rules for every preset | 1.2 MB to every frame where the URL-filtered compact rules do; autoconsent's own extension splits them the same way | autoconsent in Manifest V3 (owner, run 1) |
| The rule files as separate package files, read at run time | Bundled rules keep the consent module testable under `node --test`; a cold start of the service worker costs about 100 ms (measured in run 1) | this document (run 1) |
| Leave the page's scroll lock after a hide | The user sees the page but cannot scroll it | Pop-ups with no answer rule (owner, run 1) |

## Security

- **Least privilege:** four permissions; no `tabs`, `webNavigation`, `externally_connectable` or `web_accessible_resources`. A web page has no way to message the extension.
- **Main-world code:** the background runs only `evalSnippets[id]`, functions from the package. An unknown snippet id is refused. No string from a page is ever executed.
- **Message checks:** the background accepts consent messages only from its own content script (`sender.id === chrome.runtime.id` and a `sender.tab`).
- **No remote code or data:** Svelte compiles to plain JavaScript with no `eval`; the default MV3 content security policy stays; rules and the cookie table ship in the package.
- **Wrong deletes:** the classifier never returns a delete class for a needed, consent-tool or unknown cookie, nor for any cookie of a login site; its tests hold the login cookies of Google, Facebook, X, LinkedIn and Instagram that the list marks Marketing.
- **Supply chain:** a lockfile; the weekly bump pull request is reviewed before merge; the license notices of autoconsent (MPL-2.0), the Open Cookie Database (Apache-2.0), tldts (MIT), the Svelte runtime (MIT) and the Bodoni Moda font (OFL-1.1) ship in the package (NOTICE.txt, written by the build from the bundle's packages).

## Privacy

- No account, no telemetry, and no network request of the extension's own.
- Cookie values are never read into storage or logs; only names are classified.
- Per-site counts live only in `storage.session` and are gone when the browser closes; disk holds only the totals, the preset, the paused sites and `setupDone`.
- Private windows: the extension works there when the user allows it, and records no counts (decision "Private windows").
- A privacy policy page on the repo's GitHub Pages, and the same text inside the extension (the Chrome Web Store asks for an in-product disclosure).

## Observability

There is no telemetry (hard limit). What is visible:
- To the user: the Ingredients page, on this site and for all time.
- To the developer: in development builds only (an esbuild `define`), the background logs each pop-up answer, hidden pop-up, delete and failed delete to the service-worker console, and autoconsent's `logs` config is on. Release builds log nothing.
- From users: GitHub issues and store reviews, read by the owner.
