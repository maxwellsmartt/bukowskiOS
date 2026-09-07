import { describe, expect, it } from "vitest";

import { updateProjectSchema, updateProjectUnitSchema } from "@contracts";

describe("updateProjectSchema", () => {
  it("accepts cascadeDates so a date-window save is not rejected by the strict schema", () => {
    const result = updateProjectSchema.safeParse({
      projectId: "project-1",
      code: "PTR",
      name: "Porto Rico",
      status: "paused",
      startDate: "2026-07-13",
      endDate: "2026-10-13",
      hasPreproduction: true,
      preproductionStartDate: "2026-07-06",
      preproductionEndDate: "2026-07-12",
      colorKey: "slate",
      cascadeDates: true,
    });

    expect(result.success).toBe(true);
  });

  it("still rejects genuinely unknown keys", () => {
    const result = updateProjectSchema.safeParse({
      projectId: "project-1",
      code: "PTR",
      name: "Porto Rico",
      somethingBogus: 1,
    });

    expect(result.success).toBe(false);
  });
});

describe("updateProjectUnitSchema", () => {
  // Same failure as above, one level down: the unit editor sends
  // cascadeCrewDates on every save, the strict schema did not list it, and so
  // every unit edit was rejected with "Unexpected field(s): cascadeCrewDates"
  // before it ever reached the service — which does read the flag.
  it("accepts the payload the unit editor actually sends", () => {
    const result = updateProjectUnitSchema.safeParse({
      projectId: "project-1",
      unitId: "unit-1",
      code: "MAIN",
      name: "Main Unit",
      sortOrder: 1,
      colorKey: undefined,
      startDate: "2026-08-24",
      endDate: "2026-10-30",
      windows: [{ startDate: "2026-08-24", endDate: "2026-10-30", sortOrder: 0, label: "MAIN" }],
      notes: undefined,
      statusAction: "none",
      cascadeCrewDates: false,
    });

    expect(result.success).toBe(true);
  });

  it("accepts the wrap action, which cascades the dates to the crew", () => {
    const result = updateProjectUnitSchema.safeParse({
      projectId: "project-1",
      unitId: "unit-1",
      code: "MAIN",
      name: "Main Unit",
      sortOrder: 1,
      statusAction: "mark_wrapped",
      cascadeCrewDates: true,
    });

    expect(result.success).toBe(true);
  });

  it("still rejects genuinely unknown keys", () => {
    const result = updateProjectUnitSchema.safeParse({
      projectId: "project-1",
      unitId: "unit-1",
      code: "MAIN",
      name: "Main Unit",
      sortOrder: 1,
      somethingBogus: 1,
    });

    expect(result.success).toBe(false);
  });
});
