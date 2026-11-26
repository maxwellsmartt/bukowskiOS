import { describe, expect, it } from "vitest";

import { findAssetImportGuards, isMissingValuePlaceholder } from "@shared/lib/assetImportGuards";

const row = (overrides: Partial<Parameters<typeof findAssetImportGuards>[0]["rows"][number]> = {}) => ({
  rowNumber: 1,
  name: "SMALLHD CINE 24",
  internalCode: "20194",
  serialNumber: "24DS221670029",
  categoryId: "cat-mon",
  ...overrides,
});

describe("isMissingValuePlaceholder", () => {
  it("recognizes the three spellings the sheets used", () => {
    // 21 rows said POR DEFINIR, 8 used a dash or an asterisk, the rest were blank.
    expect(isMissingValuePlaceholder("POR DEFINIR")).toBe(true);
    expect(isMissingValuePlaceholder("-")).toBe(true);
    expect(isMissingValuePlaceholder("*")).toBe(true);
    expect(isMissingValuePlaceholder("")).toBe(true);
    expect(isMissingValuePlaceholder("N/A")).toBe(true);
    expect(isMissingValuePlaceholder("  pendiente ")).toBe(true);
  });

  it("does not mistake a real code for a placeholder", () => {
    expect(isMissingValuePlaceholder("20194")).toBe(false);
    expect(isMissingValuePlaceholder("TMP-VTR-001")).toBe(false);
    expect(isMissingValuePlaceholder("1265")).toBe(false);
  });
});

describe("findAssetImportGuards", () => {
  it("says nothing about a clean file", () => {
    expect(
      findAssetImportGuards({
        rows: [row(), row({ rowNumber: 2, internalCode: "20195", serialNumber: "24DS221670030" })],
      }),
    ).toEqual([]);
  });

  it("catches a serial dragged down the column", () => {
    // The real one: 13DS222570029 on 12 units across 5 different models.
    const guards = findAssetImportGuards({
      rows: [
        row({ rowNumber: 1, name: "SMALLHD CINE 13", internalCode: "20100", serialNumber: "13DS222570029" }),
        row({ rowNumber: 2, name: "ATOMOS SUMO 19", internalCode: "20101", serialNumber: "13DS222570029" }),
        row({ rowNumber: 3, name: "APOLLO 7", internalCode: "20102", serialNumber: "13DS222570029" }),
      ],
    });

    const serialGuard = guards.find((guard) => guard.kind === "serialRepeatedInFile");
    expect(serialGuard).toBeTruthy();
    expect(serialGuard?.values.serial).toBe("13DS222570029");
    expect(serialGuard?.values.rows).toBe(3);
    expect(String(serialGuard?.values.examples)).toContain("SMALLHD CINE 13");
  });

  it("ignores a repeated placeholder serial, which is not a repeated serial", () => {
    const guards = findAssetImportGuards({
      rows: [
        row({ rowNumber: 1, internalCode: "20100", serialNumber: "N/A" }),
        row({ rowNumber: 2, internalCode: "20101", serialNumber: "N/A" }),
        row({ rowNumber: 3, internalCode: "20102", serialNumber: "" }),
      ],
    });
    expect(guards.find((guard) => guard.kind === "serialRepeatedInFile")).toBeUndefined();
  });

  it("catches a case number used as an asset code", () => {
    // Six Teradek units carried 1265, the number of the case they lived in.
    const guards = findAssetImportGuards({
      rows: [row({ name: "TERADEK SERV PRO", internalCode: "1265" })],
      existingGroupCodes: [{ code: "1265", kind: "case" }],
    });

    const codeGuard = guards.find((guard) => guard.kind === "codeMatchesGroup");
    expect(codeGuard).toBeTruthy();
    expect(codeGuard?.values.code).toBe("1265");
    expect(codeGuard?.values.groupKind).toBe("case");
  });

  it("counts rows with no category", () => {
    const guards = findAssetImportGuards({
      rows: [row(), row({ rowNumber: 2, internalCode: "20195", serialNumber: "", categoryId: "" })],
    });

    const categoryGuard = guards.find((guard) => guard.kind === "rowsWithoutCategory");
    expect(categoryGuard?.values).toEqual({ count: 1, total: 2 });
  });

  it("catches a code that is really a way of saying there is none", () => {
    const guards = findAssetImportGuards({
      rows: [
        row({ rowNumber: 1, internalCode: "POR DEFINIR", serialNumber: "" }),
        row({ rowNumber: 2, internalCode: "-", serialNumber: "" }),
      ],
    });

    const placeholderGuard = guards.find((guard) => guard.kind === "codePlaceholder");
    expect(placeholderGuard?.values.count).toBe(2);
    expect(String(placeholderGuard?.values.spellings)).toContain("POR DEFINIR");
  });

  it("reports every problem a file has at once, not just the first", () => {
    const guards = findAssetImportGuards({
      rows: [
        row({ rowNumber: 1, internalCode: "POR DEFINIR", serialNumber: "AAA111", categoryId: "" }),
        row({ rowNumber: 2, internalCode: "1265", serialNumber: "AAA111" }),
      ],
      existingGroupCodes: [{ code: "1265", kind: "case" }],
    });

    expect(guards.map((guard) => guard.kind).sort()).toEqual([
      "codeMatchesGroup",
      "codePlaceholder",
      "rowsWithoutCategory",
      "serialRepeatedInFile",
    ]);
  });
});
