# Cookie Oven: store listing

The text for the Chrome Web Store and Edge Add-ons forms (D12). The owner approves it at the merge gate. The images are in
store/images; make them again with `npm run build -- --target chromium && SHOTS=store/images npx playwright test shots.spec.ts -g "store images"`.

## Title
Cookie Oven: cookie consent and cleanup

## Summary
Answers cookie pop-ups for you from one preset, and removes the ad and analytics trackers you refuse. Nothing leaves your device.

## Description
Cookie Oven answers cookie consent pop-ups for you, the same way on every site, from one choice you make once.

Pick your cookie:
- Extra Chocochip: accept all cookies.
- Ordinary: say no, and remove ad trackers.
- Plain: say no, and remove all trackers.
- Custom: make your own mix of analytics and marketing chips.

Cookie Oven clicks the answer on the pop-up for you, or hides the pop-up when it cannot answer it. It then removes the tracker cookies your choice refuses, and it never removes the cookies a site needs, such as your logins.

Pause it on one site with one click. See what it did in Ingredients: the pop-ups it answered and the trackers it removed, for this site or all time.

Private by design: no account, no server, no telemetry. Its rules and its cookie list are inside the extension, and nothing leaves your device. Every control has a text name and works with the keyboard.

## Category
Chrome Web Store: Privacy & Security. Edge Add-ons: Productivity.

## Single purpose
Cookie Oven answers cookie consent pop-ups and removes the tracker cookies the user refuses, from one preset the user picks.

## Permissions
- `*://*/*` (host permission, all sites): to answer cookie pop-ups and clean tracker cookies on every site the user visits; pop-ups appear on any site.
- `scripting`: to run the fixed functions of the bundled autoconsent rules, by their id, that some pop-ups need to be answered; no remote code.
- `storage`: to keep the user's preset, the paused sites, whether setup is done and the counts, on the device only.
- `cookies`: to read cookie names (never values) and remove the tracker cookies the user's preset refuses.

## Data use
- No user data is collected: Cookie Oven sends nothing off the device and has no server.
- No data is sold or transferred to third parties, and none is used for anything other than the single purpose.
- No data is used to decide credit or lending.
- Remote code: none; all code and rules are in the package.

## Privacy policy
https://rex57.github.io/cookie-oven/privacy.html

## Support
https://github.com/Rex57/cookie-oven/issues
