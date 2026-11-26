/**
 * Builds an asset name from the fields it is made of, instead of asking the
 * technician to remember a formula.
 *
 * The inventory manual spends a full page on `MARCA + MODELO + RASGO` and on
 * the six ways the sheets broke it: `LW-PX300` with no brand, `STREAMDECK
 * ELGATO` with the brand last, `SDI CABLES 12" - 4` with the quantity inside
 * the name, `Small bag` in mixed case. 151 of the 411 loaded assets break the
 * formula in at least one of those ways.
 *
 * None of that is a discipline problem: `name` is one free-text box, so
 * everything lands in it. Composing the name from `brand` and `model` makes the
 * formula structural — the brand cannot come last because it is a separate
 * field that goes first, and the quantity cannot get in because it has a field
 * of its own.
 *
 * This only ever supplies a DEFAULT for a new asset. Names already in the
 * inventory are left exactly as the technicians wrote them: "LAPTOP DE QTAKE G"
 * is how that machine is known on set, and a manual that says "respect the
 * equipment's name" means this one too.
 */

/** Strips accents so searching BATERIAS finds BATERÍAS, as the manual asks. */
const withoutAccents = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "");

/**
 * A trailing count the technician meant as "how many", not as part of the name:
 * `CABLE SDI 12" - 4`, `SMALL BAG x2`, `THUMBSCREW (4)`, `GOBO NEGRO 5 uds`.
 * The quantity has its own field, so this never belongs in the name.
 *
 * Only a count at the very end, and a BARE number only when a dash or comma
 * sets it apart. That separator is what tells `CABLE SDI 12" - 4` (a count)
 * from `MODULO VTR 01` and `TERADEK BOLT 4K` (part of the name), where the
 * number follows a plain space.
 */
const trailingQuantity = new RegExp(
  [
    "[\\s]*[-–—·,;]+\\s*\\d+", //            "... - 4"
    "\\s+x\\s*\\d+", //                      "... x2"
    "\\s*[([]\\s*(?:x\\s*)?\\d+\\s*[)\\]]", // "... (4)"
    "\\s+\\d+\\s*(?:u|un|uds?|unidades?|pcs?|pzs?)", // "... 5 uds"
  ]
    .map((alternative) => `(?:${alternative})`)
    .join("|")
    .concat("\\s*$"),
  "i",
);

export const stripTrailingQuantity = (value: string) => value.replace(trailingQuantity, "").trim();

/** Collapses whitespace, normalizes the quote characters the sheets mix, uppercases. */
export const normalizeAssetNamePart = (value: string) =>
  withoutAccents(value)
    .replace(/[”“]/g, '"')
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();

export type AssetNameParts = {
  brand?: string | null;
  model?: string | null;
  /** Only when brand and model still do not tell two units apart. */
  feature?: string | null;
};

/**
 * `BRAND MODEL FEATURE`, normalized — the manual's own example is SMALLHD +
 * CINE 24" → `SMALLHD CINE 24"`.
 *
 * A part the model already repeats is dropped, so a technician who types the
 * brand into the model box as well does not get `EPSON EPSON LW-PX300`.
 */
/** Whether `phrase` appears in `text` as a whole run of words, not mid-word. */
const containsPhrase = (text: string, phrase: string) =>
  text === phrase || text.startsWith(`${phrase} `) || text.endsWith(` ${phrase}`) || text.includes(` ${phrase} `);

export const composeAssetName = ({ brand, model, feature }: AssetNameParts): string => {
  const parts = [brand, model, feature]
    .map((part) => normalizeAssetNamePart(stripTrailingQuantity(part ?? "")))
    .filter(Boolean);

  // A technician who types the brand into the model box as well should not get
  // "TERADEK TERADEK BOLT 4K". Checked both ways round, because the repeat can
  // be the shorter part (brand) or the longer one (a model carrying the brand).
  return parts
    .reduce<string[]>((kept, part) => {
      if (kept.some((previous) => containsPhrase(previous, part))) {
        return kept;
      }
      return [...kept.filter((previous) => !containsPhrase(part, previous)), part];
    }, [])
    .join(" ");
};

export type AssetNameWarning = "quantityInName" | "brandNotFirst" | "missingBrand" | "notUppercase";

/**
 * What is off about a hand-typed name. These are warnings, never blocks: a
 * technician in set who cannot save an asset because the app dislikes the name
 * will write it somewhere else instead, and then it is not in the inventory at
 * all. An asset recorded imperfectly beats one that does not exist.
 */
export const findAssetNameWarnings = (name: string, parts: AssetNameParts): AssetNameWarning[] => {
  const trimmed = name.trim();
  if (!trimmed) {
    return [];
  }

  const warnings: AssetNameWarning[] = [];
  const normalized = normalizeAssetNamePart(trimmed);
  const brand = normalizeAssetNamePart(parts.brand ?? "");

  if (stripTrailingQuantity(trimmed) !== trimmed) {
    warnings.push("quantityInName");
  }

  if (!brand) {
    warnings.push("missingBrand");
  } else if (!normalized.startsWith(brand)) {
    // Only when the brand IS in the name but not at the front. A descriptive
    // name that never mentions the brand ("LAPTOP DE QTAKE G") is a naming
    // choice, not an ordering mistake, and the inventory is full of them.
    if (normalized.includes(brand)) {
      warnings.push("brandNotFirst");
    }
  }

  if (trimmed !== trimmed.toUpperCase()) {
    warnings.push("notUppercase");
  }

  return warnings;
};
