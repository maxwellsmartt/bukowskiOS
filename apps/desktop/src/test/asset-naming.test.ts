import { describe, expect, it } from "vitest";

import { composeAssetName, findAssetNameWarnings, stripTrailingQuantity } from "@shared/lib/assetNaming";

// Every case here is a real row from the technicians' August sheets, which is
// what the formula in the manual was written against.
describe("composeAssetName", () => {
  it("builds the manual's own example from its parts", () => {
    expect(composeAssetName({ brand: "SmallHD", model: 'Cine 24"' })).toBe('SMALLHD CINE 24"');
  });

  it("puts the brand first even when it was typed last", () => {
    // The sheet had STREAMDECK ELGATO. With brand and model as separate fields
    // the order is not something the technician can get wrong.
    expect(composeAssetName({ brand: "Elgato", model: "Stream Deck" })).toBe("ELGATO STREAM DECK");
  });

  it("supplies the brand a bare model was missing", () => {
    // The sheet had LW-PX300 with no brand at all.
    expect(composeAssetName({ brand: "Epson", model: "LW-PX300" })).toBe("EPSON LW-PX300");
  });

  it("keeps the quantity out of the name", () => {
    // The sheet had SDI CABLES 12" - 4, where the 4 was how many.
    expect(composeAssetName({ brand: "", model: 'Cable SDI 12" - 4' })).toBe('CABLE SDI 12"');
  });

  it("uppercases and drops accents so search matches either spelling", () => {
    expect(composeAssetName({ brand: "", model: "Baterías de reserva" })).toBe("BATERIAS DE RESERVA");
  });

  it("does not repeat a brand the model already carries", () => {
    expect(composeAssetName({ brand: "Teradek", model: "Teradek Bolt 4K" })).toBe("TERADEK BOLT 4K");
  });

  it("adds the distinguishing feature only when given", () => {
    expect(composeAssetName({ brand: "Atomos", model: "Shogun", feature: "7 pulgadas" })).toBe(
      "ATOMOS SHOGUN 7 PULGADAS",
    );
    expect(composeAssetName({ brand: "Atomos", model: "Shogun", feature: "" })).toBe("ATOMOS SHOGUN");
  });

  it("collapses the mixed quote characters the sheets used", () => {
    expect(composeAssetName({ brand: "SmallHD", model: "702” Touch" })).toBe('SMALLHD 702" TOUCH');
  });

  it("returns empty when there is nothing to build from", () => {
    expect(composeAssetName({})).toBe("");
    expect(composeAssetName({ brand: "  ", model: null })).toBe("");
  });
});

describe("stripTrailingQuantity", () => {
  it("removes a count at the end, however it was written", () => {
    expect(stripTrailingQuantity('CABLE SDI 12" - 4')).toBe('CABLE SDI 12"');
    expect(stripTrailingQuantity("SMALL BAG x2")).toBe("SMALL BAG");
    expect(stripTrailingQuantity("THUMBSCREW (4)")).toBe("THUMBSCREW");
    expect(stripTrailingQuantity("GOBO NEGRO 5 uds")).toBe("GOBO NEGRO");
  });

  it("leaves a number that is part of the model alone", () => {
    // These are the reason the pattern only looks at the very end: a number in
    // the middle is nearly always the model.
    expect(stripTrailingQuantity("EPSON LW-PX300")).toBe("EPSON LW-PX300");
    expect(stripTrailingQuantity('SMALLHD CINE 24"')).toBe('SMALLHD CINE 24"');
    expect(stripTrailingQuantity("TERADEK BOLT 4K")).toBe("TERADEK BOLT 4K");
    expect(stripTrailingQuantity("MODULO VTR 01")).toBe("MODULO VTR 01");
  });
});

describe("findAssetNameWarnings", () => {
  it("says nothing about a well-formed name", () => {
    expect(findAssetNameWarnings('SMALLHD CINE 24"', { brand: "SmallHD", model: 'Cine 24"' })).toEqual([]);
  });

  it("flags a quantity left inside the name", () => {
    expect(findAssetNameWarnings('CABLE SDI 12" - 4', { brand: "" })).toContain("quantityInName");
  });

  it("flags a brand that is present but not first", () => {
    expect(findAssetNameWarnings("STREAMDECK ELGATO", { brand: "Elgato" })).toContain("brandNotFirst");
  });

  it("does not flag ordering for a descriptive name that never names the brand", () => {
    // "LAPTOP DE QTAKE G" is how that machine is known on set. The inventory is
    // full of these and they are a naming choice, not a mistake.
    const warnings = findAssetNameWarnings("LAPTOP DE QTAKE G", { brand: "Lenovo" });
    expect(warnings).not.toContain("brandNotFirst");
  });

  it("flags a missing brand", () => {
    expect(findAssetNameWarnings("LW-PX300", { brand: "" })).toContain("missingBrand");
  });

  it("flags mixed case", () => {
    expect(findAssetNameWarnings("Small bag", { brand: "" })).toContain("notUppercase");
  });

  it("stays quiet on an empty name, so a half-filled form does not shout", () => {
    expect(findAssetNameWarnings("", { brand: "Epson" })).toEqual([]);
    expect(findAssetNameWarnings("   ", { brand: "Epson" })).toEqual([]);
  });
});
