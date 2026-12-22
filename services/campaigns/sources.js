// Campaign sources (21 Dec 2026): a campaign takes one or more lead sources (match.sources); a campaign saved before
// keeps one match.source and is read as a list of one. Pure (no database).
// docs/client-features-2026-12/campaign-sources-logic-2026-12-21.md
import { sourceKey } from '../salesFunnel/clean.js';

export const MAX_SOURCES = 10;

/** A list of sources: trimmed, no empties, the first spelling of each (case and extra spaces ignored). */
export function cleanSources(list) {
  const seen = new Map();
  for (const x of Array.isArray(list) ? list : [list]) {
    const t = String(x ?? '').trim().replace(/\s+/g, ' ');
    const k = sourceKey(t);
    if (k && !seen.has(k)) seen.set(k, t);
  }
  return [...seen.values()];
}

/** The campaign's sources: match.sources when it has any, else the old single match.source. */
export const sourcesOf = (campaign) => {
  const m = campaign?.match || {};
  return cleanSources(Array.isArray(m.sources) && m.sources.length ? m.sources : [m.source]);
};

/** The same, as matching keys. */
export const sourceKeysOf = (campaign) => new Set(sourcesOf(campaign).map(sourceKey));
