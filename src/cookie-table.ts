import list from '../vendor/open-cookie-database.json' with { type: 'json' };
import { buildCookieTable } from './classifier.ts';

// scripts/build.ts swaps this file for the built table, so the raw list never ships (D9).
// A function, not a value: this file and classifier.ts import each other.
export default () => buildCookieTable(list);
