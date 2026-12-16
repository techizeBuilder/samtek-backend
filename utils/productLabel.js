// Feature 68 (16 Dec 2026): how a product or plant reads in ONE line (decision A, refined with the user).
// docs/client-features-2026-12/68-product-variant-identity-logic.md, 68-product-variant-slice1-plan.md
// Screens show two rows (name, then variant) wherever they can; this one-line text is for the places that can't:
// a plain dropdown, a sentence in a notice or message, the lead's "Product Required" text.
//   Product: the Variant alone when it starts with the name's first two words (the whole name when it has one word),
//            ignoring case and spaces: the client's variants are full names ("TRAY DRYER" → "TRAY DRYER 6 TRAY").
//            Otherwise "Name – Variant" ("TRAY DRYER – 6 TRAY"). No variant: the name.
//   Plant:   "Name – Production" ("Spice processing plant manual – 100 kg/hr"), or the name.
// The same code is in the client: client/src/lib/productLabel.js.
const squash = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const words = (s) => squash(s).toLowerCase().split(' ').filter(Boolean);

/** A product's variant, from the R&D list (variant) or the stored item (machineDetails.variant). */
export const variantOf = (x) => squash(x?.variant ?? x?.machineDetails?.variant ?? '');

/** Does the variant already carry the name (its first two words)? */
export function variantIsFullName(name, variant) {
  const n = words(name), v = words(variant);
  const head = n.slice(0, Math.min(2, n.length));
  return head.length > 0 && v.length >= head.length && head.every((w, i) => v[i] === w);
}

/** One line for a product: "TRAY DRYER 6 TRAY", "TRAY DRYER – 6 TRAY", "DRUM ROASTER". */
export function productLabel(x) {
  const name = squash(x?.name), variant = variantOf(x);
  if (!variant) return name;
  if (!name || variantIsFullName(name, variant)) return variant;
  return `${name} – ${variant}`;
}

/** One line for a plant: "Spice processing plant manual – 100 kg/hr". */
export function plantLabel(p) {
  const name = squash(p?.name), prod = squash(p?.productionRate);
  return prod ? `${name} – ${prod}` : name;
}
