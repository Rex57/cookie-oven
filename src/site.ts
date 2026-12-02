import { getDomain, getHostname } from 'tldts';

// The registrable domain; an IP address or a single-label host (localhost) has none, so it is its own site.
export function siteOf(urlOrCookieDomain: string): string {
  return getDomain(urlOrCookieDomain) ?? getHostname(urlOrCookieDomain) ?? urlOrCookieDomain;
}
