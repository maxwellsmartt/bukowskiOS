/**
 * Guards that catch, in the CSV preview, the mistakes the August sheets
 * actually contained — before anything is written.
 *
 * Each one exists because of a counted error in
 * `.intake/caso-estudio-porto-rico/evidencia-hojas.json`, taken from the
 * technicians' own sheets rather than from the repaired database:
 *
 *   * 8 serials on more than one row, the worst on 12 — a cell dragged down.
 *   * 24 codes repeated across 66 rows, the worst on 9; the 1265 case was the
 *     case number used as the code for everything inside it.
 *   * 530 of 857 rows with no category.
 *   * Three different spellings of "this has no code yet": 21 `POR DEFINIR`,
 *     8 a dash or an asterisk, and the rest simply blank.
 *
 * The preview is the right place: it runs before the import commits, which is
 * the one moment where saying "this looks wrong" costs nothing. None of these
 * block — a technician who cannot import writes the inventory somewhere else,
 * and then it is not in the system at all.
 */

/** The three ways the sheets wrote "no value", plus the ones people reach for. */
const MISSING_VALUE_SPELLINGS = new Set([
  "",
  "-",
  "--",
  "---",
  "*",
  "?",
  "N/A",
  "NA",
  "N.A.",
  "NONE",
  "NINGUNO",
  "PORDEFINIR",
  "DEFINIR",
  "PENDIENTE",
  "SINCODIGO",
  "SINSERIAL",
  "TBD",
]);

/**
 * Whether a cell means "there is no value here". A code written `POR DEFINIR`
 * is not a code, and treating it as one is how 21 Teradek units ended up
 * sharing a code that said nothing.
 */
export const isMissingValuePlaceholder = (value: string | null | undefined) =>
  MISSING_VALUE_SPELLINGS.has(
    (value ?? "")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/\s+/g, "")
      .trim()
      .toUpperCase(),
  );

export type AssetImportGuardRow = {
  rowNumber: number;
  name: string;
  internalCode: string;
  serialNumber: string;
  categoryId: string;
};

export type AssetImportGuardInput = {
  rows: AssetImportGuardRow[];
  /** Codes of existing groups, so a case number used as a code is caught. */
  existingGroupCodes?: Array<{ code: string; kind: string }>;
};

export type AssetImportGuard = {
  kind: "serialRepeatedInFile" | "codeMatchesGroup" | "rowsWithoutCategory" | "codePlaceholder";
  /** Filled into the matching i18n string; also readable on its own. */
  values: Record<string, string | number>;
};

const normalize = (value: string | null | undefined) => (value ?? "").trim().toUpperCase();

export const findAssetImportGuards = ({ rows, existingGroupCodes }: AssetImportGuardInput): AssetImportGuard[] => {
  const guards: AssetImportGuard[] = [];

  // 1. The same serial on more than one row. A serial identifies one physical
  //    object, so this is always a fill-down and never a real reading.
  const rowsBySerial = new Map<string, AssetImportGuardRow[]>();
  for (const row of rows) {
    const serial = normalize(row.serialNumber);
    if (!serial || isMissingValuePlaceholder(serial)) {
      continue;
    }
    rowsBySerial.set(serial, [...(rowsBySerial.get(serial) ?? []), row]);
  }
  const repeatedSerials = [...rowsBySerial.entries()]
    .filter(([, matches]) => matches.length > 1)
    .sort((left, right) => right[1].length - left[1].length);

  if (repeatedSerials.length) {
    const [worstSerial, worstRows] = repeatedSerials[0];
    guards.push({
      kind: "serialRepeatedInFile",
      values: {
        count: repeatedSerials.length,
        serial: worstSerial,
        rows: worstRows.length,
        examples: worstRows
          .slice(0, 3)
          .map((row) => row.name || `fila ${row.rowNumber}`)
          .join(", "),
      },
    });
  }

  // 2. A code that is really a group's code. Six Teradek units carried 1265,
  //    the number of the case they were stored in.
  const groupCodeIndex = new Map((existingGroupCodes ?? []).map((group) => [normalize(group.code), group]));
  const codeCollisions = rows
    .map((row) => ({ row, group: groupCodeIndex.get(normalize(row.internalCode)) }))
    .filter((entry): entry is { row: AssetImportGuardRow; group: { code: string; kind: string } } => Boolean(entry.group));

  if (codeCollisions.length) {
    const first = codeCollisions[0];
    guards.push({
      kind: "codeMatchesGroup",
      values: {
        count: codeCollisions.length,
        code: first.group.code,
        groupKind: first.group.kind === "case" ? "case" : "kit",
        name: first.row.name || `fila ${first.row.rowNumber}`,
      },
    });
  }

  // 3. Rows with no category. Flagged, not refused: a category can be fixed
  //    later, a row that never got imported cannot.
  const withoutCategory = rows.filter((row) => !normalize(row.categoryId));
  if (withoutCategory.length) {
    guards.push({
      kind: "rowsWithoutCategory",
      values: { count: withoutCategory.length, total: rows.length },
    });
  }

  // 4. A code that is one of the spellings of "no code yet". Left as written it
  //    becomes a literal code shared by every row that used the same word.
  const placeholderCoded = rows.filter(
    (row) => normalize(row.internalCode) && isMissingValuePlaceholder(row.internalCode),
  );
  if (placeholderCoded.length) {
    guards.push({
      kind: "codePlaceholder",
      values: {
        count: placeholderCoded.length,
        spellings: [...new Set(placeholderCoded.map((row) => row.internalCode.trim()))].slice(0, 3).join(", "),
      },
    });
  }

  return guards;
};
