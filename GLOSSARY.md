# Cookie extension

A browser extension that applies one cookie choice, made once, to every site the user visits.

## Language

**Preset**:
The one cookie choice the user makes at setup; the extension applies it to every site.
_Avoid_: settings, profile, configuration

**Cookie type**:
A group of cookies by purpose: Necessary, Functional (site settings and the technical cookies a site needs), Analytics or Marketing.
_Avoid_: cookie category, purpose

**Consent pop-up**:
The banner a site shows to ask the user for cookie consent.
_Avoid_: cookie banner, cookie notice, CMP

**Pop-up answer**:
The reply the extension gives in a consent pop-up: accept or reject.
_Avoid_: opt-in, opt-out, auto-consent

**Cleanup**:
The deletion of known Analytics or Marketing cookies that the preset refuses, after a site sets them anyway.
_Avoid_: safety net, cookie cleaner, enforcement

**Extra Chocochip**:
The preset that accepts all cookies.
_Avoid_: Accept all (as a preset name)

**Ordinary**:
The default preset: it rejects the pop-up, and its cleanup deletes known Marketing cookies.
_Avoid_: Reject all (as a preset name)

**Plain**:
The preset that rejects the pop-up, and whose cleanup deletes known Analytics and Marketing cookies.
_Avoid_: Necessary only (as a preset name), strict mode

**Custom**:
The preset in which the user turns Analytics and Marketing on or off; shown as a jar.
_Avoid_: advanced, manual

**Ingredients**:
The counts the extension popup shows for this site and for all time, each as a baking ingredient.
_Avoid_: analytics, statistics, stats

**Known cookie**:
A cookie whose name the cookie list maps to a cookie type.
_Avoid_: classified cookie

**Consent-tool cookie**:
A cookie in which a consent pop-up stores the user's answer.
_Avoid_: consent cookie, CMP cookie

**Hidden pop-up**:
A consent pop-up the extension hides because it has no rule to answer it.
_Avoid_: cosmetic rule, blocked pop-up

**Order**:
The user's choice of a preset in the popup. Each order bakes a new cookie, which keeps its look until the next order.
_Avoid_: purchase, selection

**Paused site**:
A site where the user turned Cookie Oven off: no pop-up answer and no cleanup there. Its cookie shows broken in two.
_Avoid_: whitelisted site, allowlisted site, disabled site

**Login site**:
A site where people log in, such as Google or Facebook. Cookie Oven never deletes a cookie of a login site, because the cookie list marks some login cookies as tracking.
_Avoid_: trusted site, safe site
