import { describe, expect, it } from "vitest";
import { createAssetMutationService } from "../../electron/main/services/data/assetMutationService";
import { createCatalogMutationService } from "../../electron/main/services/data/catalogMutationService";
import { createFoundationReadService } from "../../electron/main/services/data/foundationReadService";
import { createProjectMutationService } from "../../electron/main/services/data/projectMutationService";
import { createTestDatabase } from "./helpers/createTestDatabase";

describe("foundation read service", () => {
  it("hydrates shell, imported assets and finance snapshots from the local foundation database", () => {
    const { cleanup, database } = createTestDatabase("bukowski-foundation-test");
    const reads = createFoundationReadService(database);
    const overviewSnapshot = reads.getOverviewSnapshot();

    expect(reads.getShellBootstrap().workspaceName).toBe("Metadata Cine");
    expect(overviewSnapshot.cards.overdueReturns.label).toBe("Overdue returns");
    expect(overviewSnapshot.cards.openPackingSlips.label).toBe("Open packing slips");
    expect(overviewSnapshot.cards.activeIncidents.label).toBe("Active incidents");
    expect(overviewSnapshot.cards.maintenanceWatch.label).toBe("Maintenance watch");
    expect(reads.getAssetSummary().totalAssets).toBeTruthy();
    expect(reads.getAssetSummary().assignedAssets).toBeTruthy();
    expect(reads.getAssets().length).toBeGreaterThan(780);
    expect(reads.getAssetDetail("asset-legacy-rentman-1").asset?.code).toBe("485");
    expect(reads.getAssetDetail("asset-legacy-rentman-1").asset?.quantity).toBe(2);
    expect(reads.getAssetDetail("asset-legacy-rentman-1").legacy?.folderPath).toBe("Gripería/Tripodes");
    expect(reads.getAssetDetail("asset-legacy-rentman-1").editor?.primaryCodeValue).toBeTruthy();
    expect(reads.getAssetDetail("asset-legacy-rentman-1").scannableCodes.length).toBeGreaterThan(0);
    expect(reads.getAssetDetail("asset-legacy-rentman-1").timeline.length).toBeGreaterThan(0);
    expect(reads.getPackingSlips().length).toBeGreaterThan(0);
    expect(reads.getPackingSlipDetail("packing-1042").slip?.number).toBe("PS-1042");
    expect(reads.getPackingSlipDetail("packing-1042").slip?.primaryCodeValue).toBeTruthy();
    expect(reads.getPackingSlipDetail("packing-1042").items.length).toBeGreaterThan(0);
    const auroraDetail = reads.getProjectDetail("project-aurora");
    expect(auroraDetail.project?.name).toBe("Aurora Campaign");
    expect(auroraDetail.project?.client).toBe("Altura");
    expect(auroraDetail.assets.length).toBeGreaterThan(0);
    expect(auroraDetail.incidents.length).toBeGreaterThan(0);
    expect(auroraDetail.incidents[0]?.assetCode).toBeTruthy();
    expect(auroraDetail.incidents[0]?.asset).toBeTruthy();
    expect(auroraDetail.incidents[0]?.asset).not.toBe(auroraDetail.incidents[0]?.assetCode);
    expect(auroraDetail.metrics).toHaveLength(4);
    expect(reads.getCatalogSnapshot().clients.length).toBeGreaterThan(0);
    expect(reads.getCatalogSnapshot().crewMembers.length).toBeGreaterThan(0);
    expect(reads.getCatalogSnapshot().categories.length).toBeGreaterThan(0);
    expect(reads.getFinanceOverview().metrics).toHaveLength(5);
    expect(reads.getFinanceOverview().activePeriodLabel).toBeTruthy();
    expect(reads.getFinanceOverview().monthlyBurn).toHaveLength(6);
    expect(Array.isArray(reads.getFinanceOverview().categoryBreakdown)).toBe(true);
    expect(reads.getFinanceEntries()).toHaveLength(2);
    expect(reads.getFinanceEntries({ projectId: "project-aurora", search: "", sortBy: "date", sortDirection: "desc" })).toHaveLength(2);
    expect(reads.getFinanceEntries({ projectId: "project-wave", search: "", sortBy: "date", sortDirection: "desc" })).toHaveLength(0);

    cleanup();
  });

  it("redacts project detail financial fields when finance visibility is disabled", () => {
    const { cleanup, database } = createTestDatabase("bukowski-foundation-project-finance-redaction");
    const reads = createFoundationReadService(database);

    const restrictedDetail = reads.getProjectDetail("project-aurora", { includeFinancials: false });

    expect(restrictedDetail.project?.exposure).toBe("—");
    expect(restrictedDetail.budget.totalEntries).toBe("—");
    expect(restrictedDetail.budget.reserve).toBe("—");
    expect(restrictedDetail.budget.exposure).toBe("—");
    expect(restrictedDetail.assets.length).toBeGreaterThan(0);
    expect(restrictedDetail.incidents.length).toBeGreaterThan(0);
    expect(restrictedDetail.assets.every((asset) => asset.replacementValue === "—")).toBe(true);
    expect(restrictedDetail.incidents.every((incident) => incident.costEstimate === "—")).toBe(true);
    expect(restrictedDetail.metrics.map((metric) => metric.label)).not.toContain("Incident exposure");
    expect(restrictedDetail.metrics.map((metric) => metric.label)).not.toContain("Replacement at risk");

    cleanup();
  });

  it("builds timeline windows from range, scale and anchor date without changing project data", () => {
    const { cleanup, database } = createTestDatabase("bukowski-foundation-timeline");
    const reads = createFoundationReadService(database);

    const weeklyTimeline = reads.getScheduleTimeline("90d", "week", "2026-04-10");
    const dailyTimeline = reads.getScheduleTimeline("30d", "day", "2026-04-10");
    const monthlyTimeline = reads.getScheduleTimeline("6m", "month", "2026-06-15");
    const shiftedTimeline = reads.getScheduleTimeline("90d", "week", "2026-07-10");
    const pagedTimeline = reads.getScheduleTimeline("90d", "week", "2026-04-10", { limit: 1, offset: 1 });

    expect(weeklyTimeline.anchorDate).toBe("2026-04-10");
    expect(weeklyTimeline.scale).toBe("week");
    expect(dailyTimeline.scale).toBe("day");
    expect(monthlyTimeline.scale).toBe("month");
    expect(dailyTimeline.rangeStart).toBe("2026-04-04");
    expect(weeklyTimeline.rangeStart).toBe("2026-03-23");
    expect(dailyTimeline.markers.length).toBeGreaterThan(weeklyTimeline.markers.length);
    expect(monthlyTimeline.markers.length).toBeLessThan(weeklyTimeline.markers.length);
    expect(shiftedTimeline.rangeStart).not.toBe(weeklyTimeline.rangeStart);
    expect(shiftedTimeline.projects).toHaveLength(weeklyTimeline.projects.length);
    expect(shiftedTimeline.unscheduled).toHaveLength(weeklyTimeline.unscheduled.length);
    expect(weeklyTimeline.limit).toBe(24);
    expect(weeklyTimeline.offset).toBe(0);
    expect(weeklyTimeline.totalProjects).toBe(weeklyTimeline.projects.length);
    expect(weeklyTimeline.visibleProjects).toBe(weeklyTimeline.projects.length);
    expect(weeklyTimeline.hasMoreProjects).toBe(false);
    expect(weeklyTimeline.projects[0]?.assignedAssetCount).toBeTypeOf("number");
    expect(weeklyTimeline.projects[0]?.crewAssignmentCount).toBeTypeOf("number");
    expect(weeklyTimeline.projects[0]?.activeIncidentCount).toBeTypeOf("number");
    expect(weeklyTimeline.projects[0]?.conflictCount).toBeTypeOf("number");
    expect(weeklyTimeline.projects[0]?.units[0]?.conflictCount).toBeTypeOf("number");
    expect(Array.isArray(weeklyTimeline.projects[0]?.incidentMarkers ?? [])).toBe(true);
    expect(pagedTimeline.limit).toBe(1);
    expect(pagedTimeline.offset).toBe(1);
    expect(pagedTimeline.visibleProjects).toBe(1);
    expect(pagedTimeline.totalProjects).toBeGreaterThanOrEqual(pagedTimeline.visibleProjects);
    expect(pagedTimeline.hasMoreProjects).toBe(pagedTimeline.totalProjects > pagedTimeline.offset + pagedTimeline.visibleProjects);

    cleanup();
  });

  it("scopes the schedule timeline to the requested workspace", () => {
    const { cleanup, database } = createTestDatabase("bukowski-foundation-timeline-workspace");
    const reads = createFoundationReadService(database);

    database
      .prepare(
        `
          INSERT INTO workspaces (id, name, slug, base_currency, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
      )
      .run("workspace-timeline-other", "Other Workspace", "other-workspace", "USD", "2026-04-10T00:00:00.000Z", "2026-04-10T00:00:00.000Z");
    database
      .prepare(
        `
          INSERT INTO projects (
            id,
            workspace_id,
            code,
            name,
            client_name,
            status,
            start_date,
            end_date,
            description,
            created_at,
            updated_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        "project-other-workspace",
        "workspace-timeline-other",
        "OTHER",
        "Other workspace project",
        "Other Client",
        "Prep",
        "2026-04-14",
        "2026-04-28",
        null,
        "2026-04-10T00:00:00.000Z",
        "2026-04-10T00:00:00.000Z",
      );

    const defaultTimeline = reads.getScheduleTimeline("90d", "week", "2026-04-10", { workspaceId: "workspace-metadata" });
    const otherTimeline = reads.getScheduleTimeline("90d", "week", "2026-04-10", { workspaceId: "workspace-timeline-other" });

    expect(defaultTimeline.projects.some((project) => project.id === "project-other-workspace")).toBe(false);
    expect(otherTimeline.projects.map((project) => project.id)).toEqual(["project-other-workspace"]);

    cleanup();
  });

  it("scopes the RMA snapshot to the requested workspace", () => {
    const { cleanup, database } = createTestDatabase("bukowski-foundation-rma-workspace");
    const reads = createFoundationReadService(database);

    database
      .prepare(
        `
          INSERT INTO workspaces (id, name, slug, base_currency, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
      )
      .run("workspace-rma-empty", "RMA Empty", "rma-empty", "USD", "2026-04-10T00:00:00.000Z", "2026-04-10T00:00:00.000Z");

    expect(reads.getRmaSnapshot({ workspaceId: "workspace-metadata" }).cases.length).toBeGreaterThan(0);
    expect(reads.getRmaSnapshot({ workspaceId: "workspace-rma-empty" }).cases).toEqual([]);
    expect(reads.getRmaSnapshot({ workspaceId: "workspace-rma-empty" }).maintenanceAssets).toEqual([]);

    cleanup();
  });

  it("scopes global search and catalog reads to the requested workspace", () => {
    const { cleanup, database } = createTestDatabase("bukowski-foundation-search-catalog-workspace");
    const reads = createFoundationReadService(database);
    const now = "2026-04-10T00:00:00.000Z";

    database
      .prepare(
        `
          INSERT INTO workspaces (id, name, slug, base_currency, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
      )
      .run("workspace-search-other", "Search Other", "search-other", "USD", now, now);
    database
      .prepare(
        `
          INSERT INTO projects (
            id,
            workspace_id,
            code,
            name,
            client_name,
            status,
            start_date,
            end_date,
            description,
            created_at,
            updated_at
          )
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        "project-search-other",
        "workspace-search-other",
        "ONLYOTHER",
        "Only Other Workspace Project",
        "Other Client",
        "Prep",
        "2026-04-14",
        "2026-04-28",
        null,
        now,
        now,
      );
    database
      .prepare(
        `
          INSERT INTO clients (id, workspace_id, name, contact_name, email, phone, notes, is_active, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
        `,
      )
      .run("client-search-other", "workspace-search-other", "Only Other Catalog Client", null, null, null, null, now, now);

    const defaultSearch = reads.getGlobalSearch({ workspaceId: "workspace-metadata", query: "Only Other", recentEntityKeys: [] });
    const otherSearch = reads.getGlobalSearch({ workspaceId: "workspace-search-other", query: "Only Other", recentEntityKeys: [] });
    const defaultCatalog = reads.getCatalogSnapshot({
      workspaceId: "workspace-metadata",
      entityType: "client",
      search: "Only Other",
      sortBy: "name",
      sortDirection: "asc",
    });
    const otherCatalog = reads.getCatalogSnapshot({
      workspaceId: "workspace-search-other",
      entityType: "client",
      search: "Only Other",
      sortBy: "name",
      sortDirection: "asc",
    });

    expect(defaultSearch.flatMap((group) => group.results).some((result) => result.entityId === "project-search-other")).toBe(false);
    expect(otherSearch.flatMap((group) => group.results).some((result) => result.entityId === "project-search-other")).toBe(true);
    expect(defaultCatalog.clients.some((client) => client.id === "client-search-other")).toBe(false);
    expect(otherCatalog.clients.map((client) => client.id)).toEqual(["client-search-other"]);

    cleanup();
  });

  it("does not leak linked kit metadata from another workspace into catalog asset options", () => {
    const { cleanup, database } = createTestDatabase("bukowski-foundation-catalog-kit-workspace");
    const reads = createFoundationReadService(database);
    const now = "2026-04-15T12:00:00.000Z";

    database
      .prepare(
        `
          INSERT INTO workspaces (id, name, slug, base_currency, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
      )
      .run("workspace-kit-other", "Kit Other", "kit-other", "USD", now, now);
    database
      .prepare(
        `
          INSERT INTO kits (id, workspace_id, code, name, description, notes, is_active, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
        `,
      )
      .run("kit-other-workspace", "workspace-kit-other", "OTHERKIT", "Other Workspace Kit", null, null, now, now);
    database
      .prepare("INSERT INTO kit_assets (kit_id, asset_id, quantity, added_at) VALUES (?, ?, ?, ?)")
      .run("kit-other-workspace", "asset-smallhd-cine7", 1, now);

    const defaultCatalog = reads.getCatalogSnapshot({
      workspaceId: "workspace-metadata",
      entityType: "kit",
      search: "",
      sortBy: "name",
      sortDirection: "asc",
    });
    const defaultAssetOption = defaultCatalog.assetOptions.find((asset) => asset.id === "asset-smallhd-cine7");
    const otherCatalog = reads.getCatalogSnapshot({
      workspaceId: "workspace-kit-other",
      entityType: "kit",
      search: "",
      sortBy: "name",
      sortDirection: "asc",
    });

    expect(defaultAssetOption?.linkedKitCodes).not.toContain("OTHERKIT");
    expect(otherCatalog.kits.map((kit) => kit.code)).toEqual(["OTHERKIT"]);

    cleanup();
  });

  it("hides archived projects from default lists and timeline until explicitly included", () => {
    const { cleanup, database } = createTestDatabase("bukowski-foundation-archived-projects");
    const reads = createFoundationReadService(database);
    const mutations = createProjectMutationService(database, { createBackupBeforeDelete: () => undefined });

    expect(reads.getProjects().some((project) => project.id === "project-aurora")).toBe(true);
    expect(reads.getScheduleTimeline("90d", "week").projects.some((project) => project.id === "project-aurora")).toBe(true);

    mutations.archiveProject({ projectId: "project-aurora" });

    expect(reads.getProjects().some((project) => project.id === "project-aurora")).toBe(false);
    expect(
      reads.getProjects({ search: "", sortBy: "name", sortDirection: "asc", includeArchived: true }).some((project) => project.id === "project-aurora" && project.isArchived),
    ).toBe(true);
    expect(reads.getScheduleTimeline("90d", "week").projects.some((project) => project.id === "project-aurora")).toBe(false);

    mutations.unarchiveProject({ projectId: "project-aurora" });

    expect(reads.getProjects().some((project) => project.id === "project-aurora")).toBe(true);
    expect(reads.getScheduleTimeline("90d", "week").projects.some((project) => project.id === "project-aurora")).toBe(true);

    cleanup();
  });

  it("exposes quantity buckets and reservation quantities across asset and project reads", () => {
    const { cleanup, database } = createTestDatabase("bukowski-foundation-quantity-reads");
    const reads = createFoundationReadService(database);
    const assetMutations = createAssetMutationService(database);
    const catalogMutations = createCatalogMutationService(database);

    catalogMutations.createEntity({
      workspaceId: "workspace-metadata",
      entityType: "kit",
      code: "READKIT",
      name: "Read Model Kit",
      assetSelections: [{ assetId: "asset-smallhd-cine7", quantity: 1 }],
    });

    assetMutations.assignMoveAssets({
      commandId: "cmd-foundation-quantity-read-1",
      workspaceId: "workspace-metadata",
      assetIds: ["asset-legacy-rentman-1"],
      assetSelections: [{ assetId: "asset-legacy-rentman-1", quantity: 1 }],
      mode: "assign",
      projectId: "project-aurora",
      assignedToUserId: "user-paola",
      targetLocationId: "loc-video-village",
      actorType: "user",
      sourceChannel: "desktop",
    });

    const assetRow = reads.getAssets().find((row) => row.id === "asset-legacy-rentman-1");
    const assetDetail = reads.getAssetDetail("asset-legacy-rentman-1");
    const kitMemberRow = reads.getAssets().find((row) => row.id === "asset-smallhd-cine7");
    const kitMemberDetail = reads.getAssetDetail("asset-smallhd-cine7");
    const projectDetail = reads.getProjectDetail("project-aurora");
    const projectAsset = projectDetail.assets.find((row) => row.id === "asset-legacy-rentman-1");
    const availability = reads.getAssetAvailability({ assetId: "asset-legacy-rentman-1" })[0];
    const reservations = reads.getAssetReservations({ assetId: "asset-legacy-rentman-1" });

    expect(assetRow?.totalQuantity).toBe(2);
    expect(assetRow?.quantity).toBe(1);
    expect(assetRow?.assignedQuantity).toBe(1);
    expect(assetRow?.checkedOutQuantity).toBe(0);
    expect(assetRow?.linkedKitCount).toBe(0);

    expect(assetDetail.asset?.totalQuantity).toBe(2);
    expect(assetDetail.asset?.quantity).toBe(1);
    expect(assetDetail.asset?.assignedQuantity).toBe(1);
    expect(assetDetail.asset?.checkedOutQuantity).toBe(0);
    expect(assetDetail.asset?.linkedKitCount).toBe(0);

    expect(kitMemberRow?.linkedKitCount).toBe(1);
    expect(kitMemberRow?.linkedKitCodes).toContain("READKIT");
    expect(kitMemberDetail.asset?.linkedKitCodes).toContain("READKIT");

    expect(projectAsset?.totalQuantity).toBe(2);
    expect(projectAsset?.availableQuantity).toBe(1);
    expect(projectAsset?.assignedQuantity).toBe(1);
    expect(projectAsset?.checkedOutQuantity).toBe(0);

    expect(availability?.reservationsInWindow).toBe(1);
    expect(availability?.availableQuantity).toBe(1);
    expect(availability?.availableNow).toBe(true);

    expect(reservations[0]?.quantity).toBe(1);
    expect(reservations[0]?.project).toBe("Aurora Campaign");

    cleanup();
  });

  it("finds an asset by what it is still missing, and by its notes", () => {
    // The capability this replaced: the pending mark used to live in a note and
    // the asset search did not look at notes, so "which equipment still needs a
    // serial" had no answer inside the app.
    //
    // It also guards the shape of getAssets. The first version of this loaded
    // the pending fields AFTER the filter that reads them, which typechecked
    // and passed every unit test and then threw "Cannot access
    // 'pendingByAssetId' before initialization" the first time it ran for real.
    const { cleanup, database } = createTestDatabase("bukowski-pending-search-test");
    const reads = createFoundationReadService(database);

    const target = (database.prepare("SELECT id, name FROM assets WHERE is_active = 1 LIMIT 1").get() as {
      id: string;
      name: string;
    });
    database
      .prepare("UPDATE assets SET notes = ? WHERE id = ?")
      .run("Llego sin caja. Revisar el empaque cuando vuelva.", target.id);
    database
      .prepare(
        "INSERT INTO asset_pending_fields (asset_id, field, note, created_at) VALUES (?, 'serial', ?, ?)",
      )
      .run(target.id, "Leer el serial de fabrica y cargarlo.", new Date().toISOString());

    const baseQuery = { sortBy: "name" as const, sortDirection: "asc" as const };

    // Found by the pending field's own name.
    const bySerial = reads.getAssets({ ...baseQuery, search: "serial" });
    expect(bySerial.map((row) => row.id)).toContain(target.id);
    expect(bySerial.find((row) => row.id === target.id)?.pendingFields).toEqual(["serial"]);

    // Found by the prose of the note, which was invisible before.
    const byNote = reads.getAssets({ ...baseQuery, search: "empaque" });
    expect(byNote.map((row) => row.id)).toContain(target.id);

    // An asset with nothing outstanding reports an empty list, not undefined.
    const all = reads.getAssets({ ...baseQuery, search: "" });
    const untouched = all.find((row) => row.id !== target.id);
    expect(untouched?.pendingFields).toEqual([]);

    // A resolved pending is history: it stops matching.
    database.prepare("UPDATE asset_pending_fields SET resolved_at = ? WHERE asset_id = ?").run(new Date().toISOString(), target.id);
    const afterResolved = reads.getAssets({ ...baseQuery, search: "serial" });
    expect(afterResolved.find((row) => row.id === target.id)?.pendingFields ?? []).toEqual([]);

    cleanup();
  });
});
