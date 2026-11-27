import { describe, expect, it } from "vitest";
import { createAssetMutationService } from "../../electron/main/services/data/assetMutationService";
import { createCatalogMutationService } from "../../electron/main/services/data/catalogMutationService";
import { createFoundationReadService } from "../../electron/main/services/data/foundationReadService";
import { createPackingMutationService } from "../../electron/main/services/data/packingMutationService";
import { repairAssetCurrentStateFromActiveAssignments } from "../../electron/main/services/data/assetQuantityFoundationBootstrap";
import { createTestDatabase } from "./helpers/createTestDatabase";

describe("asset mutation service", () => {
  it("records, keeps and resolves the fields an asset is still missing", () => {
    // The manual's §08 now tells technicians to mark what they do not know
    // instead of inventing it. That promise is only true if the editor can
    // actually write the mark — reading it was not enough.
    const { cleanup, database } = createTestDatabase("bukowski-asset-pending-write-test");
    const reads = createFoundationReadService(database);
    const mutations = createAssetMutationService(database);

    const existing = database
      .prepare("SELECT id, internal_code, category_id FROM assets WHERE is_active = 1 LIMIT 1")
      .get() as { id: string; internal_code: string; category_id: string };

    const editBase = {
      commandId: "cmd-pending-mark",
      workspaceId: "workspace-metadata",
      assetId: existing.id,
      name: "EQUIPO DE PRUEBA",
      internalCode: existing.internal_code,
      categoryId: existing.category_id,
      conditionStatus: "Good",
      isActive: true,
      actorType: "user" as const,
      sourceChannel: "desktop" as const,
    };

    mutations.updateAsset({ ...editBase, pendingFields: ["serial", "categoria"] });
    expect(reads.getAssetDetail(existing.id).editor?.pendingFields?.sort()).toEqual(["categoria", "serial"]);

    // An edit that says nothing about pendings must leave them alone, so an
    // import or an agent tool cannot wipe them by accident.
    mutations.updateAsset({ ...editBase, commandId: "cmd-pending-untouched" });
    expect(reads.getAssetDetail(existing.id).editor?.pendingFields?.sort()).toEqual(["categoria", "serial"]);

    // Closing one resolves it rather than deleting it: the system keeps WHEN a
    // gap was closed, which is the difference between "nothing is pending" and
    // "nobody ever looked".
    mutations.updateAsset({ ...editBase, commandId: "cmd-pending-resolve", pendingFields: ["serial"] });
    expect(reads.getAssetDetail(existing.id).editor?.pendingFields).toEqual(["serial"]);

    const resolved = database
      .prepare("SELECT field, resolved_at FROM asset_pending_fields WHERE asset_id = ? ORDER BY field")
      .all(existing.id) as Array<{ field: string; resolved_at: string | null }>;
    expect(resolved).toHaveLength(2);
    expect(resolved.find((row) => row.field === "categoria")?.resolved_at).toBeTruthy();
    expect(resolved.find((row) => row.field === "serial")?.resolved_at).toBeNull();

    // Re-marking a resolved field reopens the same row instead of duplicating.
    mutations.updateAsset({ ...editBase, commandId: "cmd-pending-reopen", pendingFields: ["serial", "categoria"] });
    const afterReopen = database
      .prepare("SELECT COUNT(*) AS n FROM asset_pending_fields WHERE asset_id = ?")
      .get(existing.id) as { n: number };
    expect(afterReopen.n).toBe(2);
    expect(reads.getAssetDetail(existing.id).editor?.pendingFields?.sort()).toEqual(["categoria", "serial"]);

    // Clearing them all leaves nothing open.
    mutations.updateAsset({ ...editBase, commandId: "cmd-pending-clear", pendingFields: [] });
    expect(reads.getAssetDetail(existing.id).editor?.pendingFields).toEqual([]);

    cleanup();
  });

  it("records what an asset is physically missing, apart from what its record is missing", () => {
    // The habit this exists to break: equipment that works but is missing a
    // part reads as Good, because the technician sees it running. Condition
    // cannot say "complete except for the power supply", so nothing did.
    const { cleanup, database } = createTestDatabase("bukowski-asset-missing-parts-test");
    const reads = createFoundationReadService(database);
    const mutations = createAssetMutationService(database);

    const existing = database
      .prepare("SELECT id, internal_code, category_id FROM assets WHERE is_active = 1 LIMIT 1")
      .get() as { id: string; internal_code: string; category_id: string };

    const editBase = {
      commandId: "cmd-missing-part",
      workspaceId: "workspace-metadata",
      assetId: existing.id,
      name: "EQUIPO DE PRUEBA",
      internalCode: existing.internal_code,
      categoryId: existing.category_id,
      conditionStatus: "Good",
      isActive: true,
      actorType: "user" as const,
      sourceChannel: "desktop" as const,
    };

    mutations.updateAsset({
      ...editBase,
      missingParts: [{ part: "Power" }, { part: "Cable HDMI", note: "el de 2 metros" }],
    });

    const afterWrite = reads.getAssetDetail(existing.id).editor?.missingParts ?? [];
    expect(afterWrite.map((entry) => entry.part).sort()).toEqual(["Cable HDMI", "Power"]);
    expect(afterWrite.find((entry) => entry.part === "Cable HDMI")?.note).toBe("el de 2 metros");

    // An incomplete asset stays Good: it works. That is the whole point of
    // keeping this axis separate from condition.
    expect(reads.getAssetDetail(existing.id).editor?.conditionStatus).toBe("Good");

    // Saying nothing about missing parts leaves them alone, so an import or an
    // agent tool cannot wipe them.
    mutations.updateAsset({ ...editBase, commandId: "cmd-missing-untouched" });
    expect((reads.getAssetDetail(existing.id).editor?.missingParts ?? []).length).toBe(2);

    // The editor sends parts without notes. A note written elsewhere survives
    // that, rather than being erased by a form that cannot show it.
    mutations.updateAsset({
      ...editBase,
      commandId: "cmd-missing-no-note",
      missingParts: [{ part: "Power" }, { part: "Cable HDMI" }],
    });
    expect(
      (reads.getAssetDetail(existing.id).editor?.missingParts ?? []).find((entry) => entry.part === "Cable HDMI")?.note,
    ).toBe("el de 2 metros");

    // Buying the part closes the mark instead of deleting it, so the system
    // keeps when the gap was closed.
    mutations.updateAsset({ ...editBase, commandId: "cmd-missing-resolve", missingParts: [{ part: "Power" }] });
    const rows = database
      .prepare("SELECT part, resolved_at FROM asset_missing_parts WHERE asset_id = ? ORDER BY part")
      .all(existing.id) as Array<{ part: string; resolved_at: string | null }>;
    expect(rows).toHaveLength(2);
    expect(rows.find((row) => row.part === "Cable HDMI")?.resolved_at).toBeTruthy();
    expect(rows.find((row) => row.part === "Power")?.resolved_at).toBeNull();

    // Same part reported again reopens the row rather than duplicating it, and
    // the case it is typed in does not create a second one.
    mutations.updateAsset({
      ...editBase,
      commandId: "cmd-missing-reopen",
      missingParts: [{ part: "Power" }, { part: "cable hdmi" }],
    });
    const afterReopen = database
      .prepare("SELECT COUNT(*) AS n FROM asset_missing_parts WHERE asset_id = ?")
      .get(existing.id) as { n: number };
    expect(afterReopen.n).toBe(2);

    // And it is findable: a part that lives in a note cannot be searched for,
    // which is why this is a column and not a note.
    const found = reads.getAssets({
      workspaceId: "workspace-metadata",
      search: "power",
      sortBy: "name",
      sortDirection: "asc",
    });
    expect(found.some((row) => row.id === existing.id && row.missingParts.includes("Power"))).toBe(true);

    cleanup();
  });

  it("assigns imported assets and then moves them while preserving project context", () => {
    const { cleanup, database } = createTestDatabase("bukowski-asset-mutation-test");
    const reads = createFoundationReadService(database);
    const mutations = createAssetMutationService(database);

    const assignResult = mutations.assignMoveAssets({
      commandId: "cmd-test-assign-legacy-1",
      workspaceId: "workspace-metadata",
      assetIds: ["asset-legacy-rentman-1"],
      mode: "assign",
      projectId: "project-archipielago",
      assignedToUserId: "user-paola",
      targetLocationId: "loc-warehouse-a",
      expectedReturnAt: "2026-04-12T16:00:00.000Z",
      notes: "Assigned from test coverage.",
      actorType: "user",
      sourceChannel: "desktop",
    });

    expect(assignResult.eventType).toBe("assigned");
    expect(assignResult.processedAssetIds).toEqual(["asset-legacy-rentman-1"]);

    let detail = reads.getAssetDetail("asset-legacy-rentman-1");
    expect(detail.asset?.project).toBe("Archipiélado");
    expect(detail.asset?.responsible).toBe("Paola Rivas");
    expect(detail.asset?.location).toBe("Warehouse A");
    expect(detail.timeline[0]?.title).toBe("Assigned");

    const moveResult = mutations.assignMoveAssets({
      commandId: "cmd-test-move-legacy-1",
      workspaceId: "workspace-metadata",
      assetIds: ["asset-legacy-rentman-1"],
      mode: "move",
      targetLocationId: "loc-video-village",
      notes: "Moved from test coverage.",
      actorType: "user",
      sourceChannel: "desktop",
    });

    expect(moveResult.eventType).toBe("moved");

    detail = reads.getAssetDetail("asset-legacy-rentman-1");
    expect(detail.asset?.location).toBe("Set / Video Village");
    expect(detail.asset?.project).toBe("Archipiélado");
    expect(detail.timeline[0]?.title).toBe("Moved");

    const project = reads.getProjects().find((row) => row.code === "ARCH");
    expect(project?.assetCount).toBeGreaterThan(0);

    const receipt = database
      .prepare("SELECT outcome_status FROM command_receipts WHERE command_id = ?")
      .get("cmd-test-move-legacy-1") as { outcome_status: string } | undefined;
    expect(receipt?.outcome_status).toBe("success");

    const outboxCount = database
      .prepare("SELECT COUNT(*) AS count FROM sync_outbox WHERE entity_id = ?")
      .get("asset-legacy-rentman-1") as { count: number };
    expect(outboxCount.count).toBeGreaterThanOrEqual(2);

    cleanup();
  });

  it("blocks reassigning assets that are currently checked out and records the failed receipt", () => {
    const { cleanup, database } = createTestDatabase("bukowski-asset-mutation-test");
    const assetMutations = createAssetMutationService(database);
    const packingMutations = createPackingMutationService(database);

    const createdAsset = assetMutations.createAsset({
      commandId: "cmd-test-asset-create-hardening",
      workspaceId: "workspace-metadata",
      name: "Hardening cart battery",
      internalCode: "HARD-001",
      categoryId: "cat-lighting",
      defaultLocationId: "loc-warehouse-a",
      conditionStatus: "Good",
      actorType: "user",
      sourceChannel: "desktop",
    });

    packingMutations.createPackingSlip({
      commandId: "cmd-test-asset-packing-first",
      workspaceId: "workspace-metadata",
      assetIds: [createdAsset.assetId],
      projectId: "project-aurora",
      responsibleUserId: "user-paola",
      actorType: "user",
      sourceChannel: "desktop",
    });

    expect(() =>
      assetMutations.assignMoveAssets({
        commandId: "cmd-test-assign-checked-out",
        workspaceId: "workspace-metadata",
        assetIds: [createdAsset.assetId],
        mode: "assign",
        projectId: "project-archipielago",
        assignedToUserId: "user-paola",
        actorType: "user",
        sourceChannel: "desktop",
      }),
    ).toThrow("currently checked out");

    const failedReceipt = database
      .prepare("SELECT outcome_status, error_message FROM command_receipts WHERE command_id = ?")
      .get("cmd-test-assign-checked-out") as { outcome_status: string; error_message: string | null } | undefined;

    expect(failedReceipt?.outcome_status).toBe("failed");
    expect(failedReceipt?.error_message).toContain("currently checked out");

    cleanup();
  });

  it("rejects assign references that belong to another workspace", () => {
    const { cleanup, database } = createTestDatabase("bukowski-asset-cross-workspace-reference-test");
    const mutations = createAssetMutationService(database);
    const now = "2026-04-10T00:00:00.000Z";

    database
      .prepare(
        `
          INSERT INTO workspaces (id, name, slug, base_currency, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
      )
      .run("workspace-asset-other", "Other Asset Workspace", "other-asset-workspace", "USD", now, now);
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
        "project-asset-other",
        "workspace-asset-other",
        "OTHERASSET",
        "Other Asset Workspace Project",
        "Other Client",
        "Prep",
        "2026-04-14",
        "2026-04-28",
        null,
        now,
        now,
      );

    expect(() =>
      mutations.assignMoveAssets({
        commandId: "cmd-test-asset-cross-workspace-project",
        workspaceId: "workspace-metadata",
        assetIds: ["asset-legacy-rentman-1"],
        mode: "assign",
        projectId: "project-asset-other",
        actorType: "user",
        sourceChannel: "desktop",
      }),
    ).toThrow("Project not found.");

    const failedReceipt = database
      .prepare("SELECT outcome_status, error_message FROM command_receipts WHERE command_id = ?")
      .get("cmd-test-asset-cross-workspace-project") as { outcome_status: string; error_message: string | null } | undefined;

    expect(failedReceipt?.outcome_status).toBe("failed");
    expect(failedReceipt?.error_message).toBe("Project not found.");

    cleanup();
  });

  it("updates multiple assets in a single assignment transaction", () => {
    const { cleanup, database } = createTestDatabase("bukowski-asset-bulk-test");
    const reads = createFoundationReadService(database);
    const mutations = createAssetMutationService(database);
    const createdAsset = mutations.createAsset({
      commandId: "cmd-test-asset-bulk-create",
      workspaceId: "workspace-metadata",
      name: "Bulk test battery plate",
      internalCode: "BULK-001",
      categoryId: "cat-monitors",
      defaultLocationId: "loc-warehouse-a",
      conditionStatus: "Good",
      actorType: "user",
      sourceChannel: "desktop",
    });

    const result = mutations.assignMoveAssets({
      commandId: "cmd-test-asset-bulk-assign",
      workspaceId: "workspace-metadata",
      assetIds: ["asset-aputure-600d", createdAsset.assetId],
      mode: "assign",
      projectId: "project-aurora",
      assignedToUserId: "user-paola",
      targetLocationId: "loc-video-village",
      notes: "Bulk assignment from test coverage.",
      actorType: "user",
      sourceChannel: "desktop",
    });

    expect(result.processedAssetIds).toHaveLength(2);
    expect(result.summary).toContain("2 assets");

    const firstDetail = reads.getAssetDetail("asset-aputure-600d");
    const secondDetail = reads.getAssetDetail(createdAsset.assetId);
    expect(firstDetail.asset?.responsible).toBe("Paola Rivas");
    expect(secondDetail.asset?.responsible).toBe("Paola Rivas");
    expect(firstDetail.asset?.location).toBe("Set / Video Village");
    expect(secondDetail.asset?.location).toBe("Set / Video Village");

    const receipt = database
      .prepare("SELECT outcome_status FROM command_receipts WHERE command_id = ?")
      .get("cmd-test-asset-bulk-assign") as { outcome_status: string } | undefined;
    expect(receipt?.outcome_status).toBe("success");

    cleanup();
  });

  it("returns conflict warnings when assigning assets across overlapping project windows", () => {
    const { cleanup, database } = createTestDatabase("bukowski-asset-conflict-test");
    const mutations = createAssetMutationService(database);
    const createdAsset = mutations.createAsset({
      commandId: "cmd-test-asset-conflict-create",
      workspaceId: "workspace-metadata",
      name: "Conflict test monitor",
      internalCode: "CONFLICT-001",
      categoryId: "cat-monitors",
      defaultLocationId: "loc-warehouse-a",
      conditionStatus: "Good",
      actorType: "user",
      sourceChannel: "desktop",
    });

    mutations.assignMoveAssets({
      commandId: "cmd-test-asset-conflict-seed",
      workspaceId: "workspace-metadata",
      assetIds: [createdAsset.assetId],
      mode: "assign",
      projectId: "project-aurora",
      assignedToUserId: "user-paola",
      targetLocationId: "loc-video-village",
      actorType: "user",
      sourceChannel: "desktop",
    });

    const result = mutations.assignMoveAssets({
      commandId: "cmd-test-asset-conflict-warning",
      workspaceId: "workspace-metadata",
      assetIds: [createdAsset.assetId],
      mode: "assign",
      projectId: "project-studio",
      assignedToUserId: "user-paola",
      targetLocationId: "loc-video-village",
      actorType: "user",
      sourceChannel: "desktop",
    });

    expect(result.conflictCount).toBeGreaterThan(0);
    expect(result.warningSummary).toContain("still linked");
    expect(result.summary).toContain("1 asset");

    cleanup();
  });

  it("supports partial project assignment on bulk rows and tops up the same active context", () => {
    const { cleanup, database } = createTestDatabase("bukowski-asset-partial-assign-test");
    const reads = createFoundationReadService(database);
    const mutations = createAssetMutationService(database);

    const firstResult = mutations.assignMoveAssets({
      commandId: "cmd-test-asset-partial-assign-1",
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

    expect(firstResult.processedAssetIds).toEqual(["asset-legacy-rentman-1"]);

    let state = database
      .prepare(
        "SELECT available_quantity, assigned_quantity, checked_out_quantity, custody_status, active_assignment_id FROM asset_current_state WHERE asset_id = ?",
      )
      .get("asset-legacy-rentman-1") as
      | {
          available_quantity: number;
          assigned_quantity: number;
          checked_out_quantity: number;
          custody_status: string;
          active_assignment_id: string | null;
        }
      | undefined;

    expect(state?.available_quantity).toBe(1);
    expect(state?.assigned_quantity).toBe(1);
    expect(state?.checked_out_quantity).toBe(0);
    expect(state?.custody_status).toBe("partial_assigned");

    const firstAssignment = database
      .prepare("SELECT quantity, assignment_status FROM asset_assignments WHERE id = ?")
      .get(state!.active_assignment_id!) as { quantity: number; assignment_status: string } | undefined;

    expect(firstAssignment?.quantity).toBe(1);
    expect(firstAssignment?.assignment_status).toBe("assigned");
    expect(reads.getAssetDetail("asset-legacy-rentman-1").asset?.quantity).toBe(1);

    mutations.assignMoveAssets({
      commandId: "cmd-test-asset-partial-assign-2",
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

    state = database
      .prepare(
        "SELECT available_quantity, assigned_quantity, checked_out_quantity, custody_status, active_assignment_id FROM asset_current_state WHERE asset_id = ?",
      )
      .get("asset-legacy-rentman-1") as
      | {
          available_quantity: number;
          assigned_quantity: number;
          checked_out_quantity: number;
          custody_status: string;
          active_assignment_id: string | null;
        }
      | undefined;

    expect(state?.available_quantity).toBe(0);
    expect(state?.assigned_quantity).toBe(2);
    expect(state?.checked_out_quantity).toBe(0);
    expect(state?.custody_status).toBe("assigned");

    const assignments = database
      .prepare("SELECT id, quantity FROM asset_assignments WHERE asset_id = ? AND returned_at IS NULL")
      .all("asset-legacy-rentman-1") as Array<{ id: string; quantity: number }>;

    expect(assignments).toHaveLength(1);
    expect(assignments[0]?.quantity).toBe(2);
    expect(reads.getAssetDetail("asset-legacy-rentman-1").asset?.quantity).toBe(0);

    cleanup();
  });

  it("repairs project assignment state from the active assignment after a stale reload", () => {
    const { cleanup, database } = createTestDatabase("bukowski-asset-assignment-state-repair-test");
    const reads = createFoundationReadService(database);
    const mutations = createAssetMutationService(database);

    mutations.assignMoveAssets({
      commandId: "cmd-test-asset-assignment-repair-1",
      workspaceId: "workspace-metadata",
      assetIds: ["asset-legacy-rentman-1"],
      assetSelections: [{ assetId: "asset-legacy-rentman-1", quantity: 1 }],
      mode: "assign",
      projectId: "project-aurora",
      departmentId: "dept-video",
      assignedToUserId: "user-paola",
      targetLocationId: "loc-video-village",
      actorType: "user",
      sourceChannel: "desktop",
    });

    const activeAssignment = database
      .prepare("SELECT active_assignment_id FROM asset_current_state WHERE asset_id = ?")
      .get("asset-legacy-rentman-1") as { active_assignment_id: string } | undefined;

    expect(activeAssignment?.active_assignment_id).toBeTruthy();

    database
      .prepare(
        `
          UPDATE asset_current_state
          SET
            current_project_id = NULL,
            current_department_id = NULL,
            project_unit_id = NULL,
            current_responsible_user_id = NULL,
            active_assignment_id = NULL,
            available_quantity = total_quantity,
            assigned_quantity = 0,
            checked_out_quantity = 0,
            custody_status = 'available'
          WHERE asset_id = ?
        `,
      )
      .run("asset-legacy-rentman-1");

    expect(reads.getAssetDetail("asset-legacy-rentman-1").asset?.project).toBe("—");

    const projectAssetsAfterReadRepair = reads.getAssets({
      workspaceId: "workspace-metadata",
      scopeProjectId: "project-aurora",
      sortBy: "name",
      sortDirection: "asc",
    });

    expect(projectAssetsAfterReadRepair.some((asset) => asset.id === "asset-legacy-rentman-1")).toBe(true);

    const repairedCount = repairAssetCurrentStateFromActiveAssignments(database);

    expect(repairedCount).toBe(0);
    const repaired = database
      .prepare(
        `
          SELECT
            current_project_id,
            current_department_id,
            project_unit_id,
            current_responsible_user_id,
            active_assignment_id,
            available_quantity,
            assigned_quantity,
            custody_status
          FROM asset_current_state
          WHERE asset_id = ?
        `,
      )
      .get("asset-legacy-rentman-1") as
      | {
          current_project_id: string | null;
          current_department_id: string | null;
          project_unit_id: string | null;
          current_responsible_user_id: string | null;
          active_assignment_id: string | null;
          available_quantity: number;
          assigned_quantity: number;
          custody_status: string;
        }
      | undefined;

    expect(repaired).toMatchObject({
      current_project_id: "project-aurora",
      current_department_id: "dept-video",
      project_unit_id: null,
      current_responsible_user_id: "user-paola",
      active_assignment_id: activeAssignment!.active_assignment_id,
      assigned_quantity: 1,
      custody_status: "partial_assigned",
    });
    expect(repaired?.available_quantity).toBeGreaterThan(0);
    expect(reads.getAssetDetail("asset-legacy-rentman-1").asset?.project).toBe("Aurora Campaign");

    const repairOutbox = database
      .prepare("SELECT status, payload_json FROM sync_outbox WHERE id = ?")
      .get(`outbox-asset-assignment-state-repair-${activeAssignment!.active_assignment_id}`) as
      | { status: string; payload_json: string }
      | undefined;

    expect(repairOutbox?.status).toBe("pending");
    expect(JSON.parse(repairOutbox!.payload_json)).toMatchObject({ kind: "asset_assignment_state_repair" });

    cleanup();
  });

  it("releases assigned project reservations back to available inventory", () => {
    const { cleanup, database } = createTestDatabase("bukowski-asset-release-reservation-test");
    const reads = createFoundationReadService(database);
    const mutations = createAssetMutationService(database);

    mutations.assignMoveAssets({
      commandId: "cmd-test-asset-release-seed",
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

    const releaseResult = mutations.assignMoveAssets({
      commandId: "cmd-test-asset-release",
      workspaceId: "workspace-metadata",
      assetIds: ["asset-legacy-rentman-1"],
      mode: "release",
      actorType: "user",
      sourceChannel: "desktop",
    });

    expect(releaseResult.eventType).toBe("released");
    expect(releaseResult.processedAssetIds).toEqual(["asset-legacy-rentman-1"]);

    const state = database
      .prepare(
        "SELECT available_quantity, assigned_quantity, checked_out_quantity, custody_status, active_assignment_id, current_project_id FROM asset_current_state WHERE asset_id = ?",
      )
      .get("asset-legacy-rentman-1") as
      | {
          available_quantity: number;
          assigned_quantity: number;
          checked_out_quantity: number;
          custody_status: string;
          active_assignment_id: string | null;
          current_project_id: string | null;
        }
      | undefined;

    expect(state).toMatchObject({
      available_quantity: 2,
      assigned_quantity: 0,
      checked_out_quantity: 0,
      custody_status: "available",
      active_assignment_id: null,
      current_project_id: null,
    });

    const assignment = database
      .prepare("SELECT assignment_status, returned_at FROM asset_assignments WHERE asset_id = ? ORDER BY updated_at DESC LIMIT 1")
      .get("asset-legacy-rentman-1") as { assignment_status: string; returned_at: string | null } | undefined;

    expect(assignment?.assignment_status).toBe("returned");
    expect(assignment?.returned_at).toBeTruthy();
    expect(reads.getAssetDetail("asset-legacy-rentman-1").asset?.quantity).toBe(2);

    cleanup();
  });

  it("blocks assigning kit members individually unless the action comes from that kit", () => {
    const { cleanup, database } = createTestDatabase("bukowski-asset-kit-guard-test");
    const assetMutations = createAssetMutationService(database);
    const catalogMutations = createCatalogMutationService(database);
    const reads = createFoundationReadService(database);
    const createdAsset = assetMutations.createAsset({
      commandId: "cmd-test-asset-kit-member-create",
      workspaceId: "workspace-metadata",
      name: "Kit locked monitor",
      internalCode: "KITLOCK-001",
      categoryId: "cat-monitors",
      defaultLocationId: "loc-warehouse-a",
      conditionStatus: "Good",
      actorType: "user",
      sourceChannel: "desktop",
    });

    catalogMutations.createEntity({
      workspaceId: "workspace-metadata",
      entityType: "kit",
      code: "FIELDKIT",
      name: "Field Monitor Kit",
      assetSelections: [{ assetId: createdAsset.assetId, quantity: 1 }],
    });
    const createdKit = reads.getCatalogSnapshot().kits.find((kit) => kit.code === "FIELDKIT");

    expect(createdKit?.id).toBeTruthy();

    expect(() =>
      assetMutations.assignMoveAssets({
        commandId: "cmd-test-asset-kit-block",
        workspaceId: "workspace-metadata",
        assetIds: [createdAsset.assetId],
        assetSelections: [{ assetId: createdAsset.assetId, quantity: 1 }],
        mode: "assign",
        projectId: "project-aurora",
        assignedToUserId: "user-paola",
        targetLocationId: "loc-video-village",
        actorType: "user",
        sourceChannel: "desktop",
      }),
    ).toThrow("Remove it from the kit");

    const allowedResult = assetMutations.assignMoveAssets({
      commandId: "cmd-test-asset-kit-allow",
      workspaceId: "workspace-metadata",
      assetIds: [createdAsset.assetId],
      assetSelections: [{ assetId: createdAsset.assetId, quantity: 1 }],
      sourceKitId: createdKit!.id,
      mode: "assign",
      projectId: "project-aurora",
      assignedToUserId: "user-paola",
      targetLocationId: "loc-video-village",
      actorType: "user",
      sourceChannel: "desktop",
    });

    expect(allowedResult.processedAssetIds).toEqual([createdAsset.assetId]);

    cleanup();
  });

  it("still blocks kit assignment when a kit member is in maintenance", () => {
    const { cleanup, database } = createTestDatabase("bukowski-asset-kit-maintenance-guard-test");
    const assetMutations = createAssetMutationService(database);
    const catalogMutations = createCatalogMutationService(database);
    const reads = createFoundationReadService(database);
    const createdAsset = assetMutations.createAsset({
      commandId: "cmd-test-asset-kit-maintenance-create",
      workspaceId: "workspace-metadata",
      name: "Maintenance blocked monitor",
      internalCode: "KITMAIN-001",
      categoryId: "cat-monitors",
      defaultLocationId: "loc-warehouse-a",
      conditionStatus: "Review",
      actorType: "user",
      sourceChannel: "desktop",
    });

    catalogMutations.createEntity({
      workspaceId: "workspace-metadata",
      entityType: "kit",
      code: "MAINTKIT",
      name: "Maintenance Sensitive Kit",
      assetSelections: [{ assetId: createdAsset.assetId, quantity: 1 }],
    });
    const createdKit = reads.getCatalogSnapshot().kits.find((kit) => kit.code === "MAINTKIT");

    database
      .prepare(
        `
          UPDATE asset_current_state
          SET operational_status = 'maintenance',
              custody_status = 'maintenance'
          WHERE asset_id = ?
        `,
      )
      .run(createdAsset.assetId);

    expect(() =>
      assetMutations.assignMoveAssets({
        commandId: "cmd-test-asset-kit-maintenance-assign",
        workspaceId: "workspace-metadata",
        assetIds: [createdAsset.assetId],
        assetSelections: [{ assetId: createdAsset.assetId, quantity: 1 }],
        sourceKitId: createdKit!.id,
        mode: "assign",
        projectId: "project-aurora",
        assignedToUserId: "user-paola",
        targetLocationId: "loc-video-village",
        actorType: "user",
        sourceChannel: "desktop",
      }),
    ).toThrow("in maintenance and cannot be assigned right now");

    cleanup();
  });

  it("creates, updates and archives editable assets with scan-ready codes", () => {
    const { cleanup, database } = createTestDatabase("bukowski-asset-mutation-test");
    const reads = createFoundationReadService(database);
    const mutations = createAssetMutationService(database);

    const createResult = mutations.createAsset({
      commandId: "cmd-test-asset-create",
      workspaceId: "workspace-metadata",
      name: "Cart battery charger",
      internalCode: "POWER-001",
      categoryId: "cat-lighting",
      brand: "Anton Bauer",
      model: "Quad",
      serialNumber: "AB-QUAD-01",
      description: "Charging station for cart batteries.",
      defaultLocationId: "loc-warehouse-a",
      conditionStatus: "Good",
      notes: "Created from admin foundation coverage.",
      purchasePrice: 520,
      additionalCosts: 80,
      replacementValue: 640,
      currentBookValue: 575,
      ownershipType: "owned",
      qrCodeValue: "POWER-001-QR",
      isActive: true,
      actorType: "user",
      sourceChannel: "desktop",
    });

    expect(createResult.repeated).toBe(false);

    let detail = reads.getAssetDetail(createResult.assetId);
    expect(detail.asset?.code).toBe("POWER-001");
    expect(detail.editor?.primaryCodeValue).toBe("POWER-001-QR");
    expect(detail.editor?.purchasePrice).toBe(520);
    expect(detail.editor?.additionalCosts).toBe(80);
    expect(detail.editor?.currentBookValue).toBe(575);
    expect(detail.asset?.insuredValue).toBe("$575");
    expect(detail.scannableCodes[0]?.codeValue).toBe("POWER-001-QR");

    const legacyBefore = reads.getAssetDetail("asset-legacy-rentman-1");

    const updateResult = mutations.updateAsset({
      commandId: "cmd-test-asset-update",
      workspaceId: "workspace-metadata",
      assetId: "asset-legacy-rentman-1",
      name: `${legacyBefore.asset!.name} Updated`,
      internalCode: legacyBefore.editor!.internalCode,
      categoryId: legacyBefore.editor!.categoryId,
      brand: "Legacy Updated",
      model: legacyBefore.editor!.model,
      serialNumber: legacyBefore.editor!.serialNumber,
      description: "Legacy item updated from admin test.",
      defaultLocationId: legacyBefore.editor!.defaultLocationId ?? undefined,
      conditionStatus: "Review",
      notes: "Updated from test coverage.",
      purchasePrice: 140,
      additionalCosts: 25,
      replacementValue: 180,
      currentBookValue: 160,
      ownershipType: "owned",
      qrCodeValue: "LEGACY-UPDATED-QR",
      isActive: true,
      actorType: "user",
      sourceChannel: "desktop",
    });

    expect(updateResult.repeated).toBe(false);

    detail = reads.getAssetDetail("asset-legacy-rentman-1");
    expect(detail.asset?.condition).toBe("Review");
    expect(detail.editor?.brand).toBe("Legacy Updated");
    expect(detail.editor?.primaryCodeValue).toBe("LEGACY-UPDATED-QR");
    expect(detail.editor?.purchasePrice).toBe(140);
    expect(detail.editor?.additionalCosts).toBe(25);
    expect(detail.editor?.currentBookValue).toBe(160);
    expect(detail.asset?.insuredValue).toBe("$160");

    const archiveResult = mutations.archiveAsset({
      commandId: "cmd-test-asset-archive",
      workspaceId: "workspace-metadata",
      assetId: createResult.assetId,
      actorType: "user",
      sourceChannel: "desktop",
    });

    expect(archiveResult.repeated).toBe(false);
    expect(reads.getAssets().some((asset) => asset.id === createResult.assetId)).toBe(false);

    cleanup();
  });

  it("tolerates a default location missing from the catalog when updating an asset", () => {
    const { cleanup, database } = createTestDatabase("bukowski-asset-orphan-location-test");
    const reads = createFoundationReadService(database);
    const mutations = createAssetMutationService(database);

    const before = reads.getAssetDetail("asset-legacy-rentman-1");

    // Legacy assets (e.g. from the Rentman 2021 import) can carry an orphaned
    // default-location reference that no longer exists in the catalog. Editing
    // them — including just flipping the condition — must not be blocked by it.
    const result = mutations.updateAsset({
      commandId: "cmd-test-asset-orphan-location",
      workspaceId: "workspace-metadata",
      assetId: "asset-legacy-rentman-1",
      name: before.asset!.name,
      internalCode: before.editor!.internalCode,
      categoryId: before.editor!.categoryId,
      defaultLocationId: "loc-deleted-from-catalog",
      conditionStatus: "Damaged",
      actorType: "user",
      sourceChannel: "desktop",
    });

    expect(result.repeated).toBe(false);

    const after = reads.getAssetDetail("asset-legacy-rentman-1");
    expect(after.asset?.condition).toBe("Damaged");
    // The missing location is dropped rather than persisted.
    expect(after.editor?.defaultLocationId ?? null).toBeNull();

    cleanup();
  });

  it("still rejects an asset update whose category does not exist", () => {
    const { cleanup, database } = createTestDatabase("bukowski-asset-bad-category-test");
    const reads = createFoundationReadService(database);
    const mutations = createAssetMutationService(database);

    const before = reads.getAssetDetail("asset-legacy-rentman-1");

    expect(() =>
      mutations.updateAsset({
        commandId: "cmd-test-asset-bad-category",
        workspaceId: "workspace-metadata",
        assetId: "asset-legacy-rentman-1",
        name: before.asset!.name,
        internalCode: before.editor!.internalCode,
        categoryId: "cat-does-not-exist",
        conditionStatus: "Good",
        actorType: "user",
        sourceChannel: "desktop",
      }),
    ).toThrow("Category not found.");

    cleanup();
  });

  it("filters asset lists by workspace id", () => {
    const { cleanup, database } = createTestDatabase("bukowski-asset-workspace-filter");
    const reads = createFoundationReadService(database);
    const mutations = createAssetMutationService(database);

    database
      .prepare(
        `
          INSERT INTO workspaces (id, name, slug, base_currency, created_at, updated_at)
          VALUES (?, ?, ?, 'USD', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        `,
      )
      .run("workspace-assets-alt", "Assets Alt", "assets-alt");

    database
      .prepare(
        `
          INSERT INTO locations (id, workspace_id, code, name, type, description, is_active, created_at)
          VALUES (?, ?, ?, ?, ?, ?, 1, CURRENT_TIMESTAMP)
        `,
      )
      .run("loc-alt-warehouse", "workspace-assets-alt", "ALT-WH", "Alt Warehouse", "storage", "Workspace-specific warehouse");

    database
      .prepare(
        `
          INSERT INTO asset_categories (id, workspace_id, parent_category_id, code, name, description, created_at)
          VALUES (?, ?, NULL, ?, ?, ?, CURRENT_TIMESTAMP)
        `,
      )
      .run("cat-alt-monitors", "workspace-assets-alt", "ALT-MON", "Alt Monitors", "Workspace-specific monitor category");

    const createResult = mutations.createAsset({
      commandId: "cmd-test-asset-create-alt-workspace",
      workspaceId: "workspace-assets-alt",
      name: "Workspace isolated monitor",
      internalCode: "ALT-001",
      categoryId: "cat-alt-monitors",
      defaultLocationId: "loc-alt-warehouse",
      conditionStatus: "Good",
      actorType: "user",
      sourceChannel: "desktop",
    });

    expect(
      reads
        .getAssets({ workspaceId: "workspace-metadata", sortBy: "name", sortDirection: "asc" })
        .some((asset) => asset.id === createResult.assetId),
    ).toBe(false);
    expect(
      reads
        .getAssets({ workspaceId: "workspace-assets-alt", sortBy: "name", sortDirection: "asc" })
        .some((asset) => asset.id === createResult.assetId),
    ).toBe(true);
    expect(reads.getAssetSummary({ workspaceId: "workspace-assets-alt" }).totalAssets).toBe("1");
    expect(reads.getAssetSummary({ workspaceId: "workspace-metadata" }).totalAssets).not.toBe("1");

    cleanup();
  });

  it("blocks batch asset delete while an asset is assigned to an active project", () => {
    const { cleanup, database } = createTestDatabase("bukowski-asset-delete-guard");
    const mutations = createAssetMutationService(database);

    const createdAsset = mutations.createAsset({
      commandId: "cmd-test-delete-guard-create",
      workspaceId: "workspace-metadata",
      name: "Delete guard camera",
      internalCode: "DEL-GUARD-001",
      categoryId: "cat-lighting",
      defaultLocationId: "loc-warehouse-a",
      conditionStatus: "Good",
      actorType: "user",
      sourceChannel: "desktop",
    });

    mutations.assignMoveAssets({
      commandId: "cmd-test-delete-guard-assign",
      workspaceId: "workspace-metadata",
      assetIds: [createdAsset.assetId],
      mode: "assign",
      projectId: "project-aurora",
      assignedToUserId: "user-paola",
      actorType: "user",
      sourceChannel: "desktop",
    });

    expect(() =>
      mutations.archiveAssets({
        commandId: "cmd-test-delete-guard-archive",
        workspaceId: "workspace-metadata",
        assetIds: [createdAsset.assetId],
        actorType: "user",
        sourceChannel: "desktop",
      }),
    ).toThrow(/project|assigned/i);

    cleanup();
  });

  it("reconciles asset quantities without overwriting assigned units", () => {
    const { cleanup, database } = createTestDatabase("bukowski-asset-reconcile-quantity");
    const reads = createFoundationReadService(database);
    const mutations = createAssetMutationService(database);

    const createdAsset = mutations.createAsset({
      commandId: "cmd-test-reconcile-create",
      workspaceId: "workspace-metadata",
      name: "Reconcile HDMI cable",
      internalCode: "REC-HDMI-001",
      categoryId: "cat-lighting",
      defaultLocationId: "loc-warehouse-a",
      conditionStatus: "Good",
      totalQuantity: 2,
      actorType: "user",
      sourceChannel: "desktop",
    });

    mutations.assignMoveAssets({
      commandId: "cmd-test-reconcile-assign",
      workspaceId: "workspace-metadata",
      assetIds: [createdAsset.assetId],
      assetSelections: [{ assetId: createdAsset.assetId, quantity: 1 }],
      mode: "assign",
      projectId: "project-aurora",
      assignedToUserId: "user-paola",
      actorType: "user",
      sourceChannel: "desktop",
    });

    const result = mutations.reconcileAssetQuantities({
      commandId: "cmd-test-reconcile-apply",
      workspaceId: "workspace-metadata",
      sourceLabel: "inventory.csv",
      rows: [{ assetId: createdAsset.assetId, totalQuantity: 5 }],
      actorType: "user",
      sourceChannel: "desktop",
    });

    expect(result.reconciledCount).toBe(1);
    const state = database
      .prepare("SELECT total_quantity, available_quantity, assigned_quantity FROM asset_current_state WHERE asset_id = ?")
      .get(createdAsset.assetId) as { total_quantity: number; available_quantity: number; assigned_quantity: number };
    expect(state).toEqual({ total_quantity: 5, available_quantity: 4, assigned_quantity: 1 });
    expect(reads.getAssetDetail(createdAsset.assetId).timeline[0]?.title).toBe("Inventory reconciled");

    expect(() =>
      mutations.reconcileAssetQuantities({
        commandId: "cmd-test-reconcile-too-low",
        workspaceId: "workspace-metadata",
        sourceLabel: "inventory.csv",
        rows: [{ assetId: createdAsset.assetId, totalQuantity: 0 }],
        actorType: "user",
        sourceChannel: "desktop",
      }),
    ).toThrow("Select at least one asset quantity to reconcile.");

    cleanup();
  });

  it("audits no-serial duplicate stock and applies cleanup atomically", () => {
    const { cleanup, database } = createTestDatabase("bukowski-asset-duplicate-audit");
    const reads = createFoundationReadService(database);
    const mutations = createAssetMutationService(database);

    const base = mutations.createAsset({
      commandId: "cmd-test-dup-base",
      workspaceId: "workspace-metadata",
      name: "HDMI cable 10ft",
      internalCode: "HDMI-9001",
      categoryId: "cat-lighting",
      defaultLocationId: "loc-warehouse-a",
      conditionStatus: "Good",
      notes: "Original CSV code repeated: HDMI-9001",
      totalQuantity: 3,
      actorType: "user",
      sourceChannel: "desktop",
    });
    const duplicate = mutations.createAsset({
      commandId: "cmd-test-dup-copy",
      workspaceId: "workspace-metadata",
      name: "HDMI cable 10ft",
      internalCode: "HDMI-9001-2",
      categoryId: "cat-lighting",
      defaultLocationId: "loc-warehouse-a",
      conditionStatus: "Good",
      notes: "Original CSV code repeated: HDMI-9001; deconflicted code from HDMI-9001 to HDMI-9001-2",
      totalQuantity: 4,
      actorType: "user",
      sourceChannel: "desktop",
    });

    const preview = reads.getAssetDuplicateAudit({ workspaceId: "workspace-metadata" });
    const group = preview.groups.find((candidate) => candidate.items.some((item) => item.id === base.assetId));
    expect(group?.strategy).toBe("reconcile_quantity");
    expect(group?.totalQuantityAfter).toBe(7);

    const result = mutations.applyAssetDuplicateAudit({
      commandId: "cmd-test-dup-apply",
      workspaceId: "workspace-metadata",
      groupIds: [group?.id ?? ""],
      actorType: "user",
      sourceChannel: "desktop",
    });

    expect(result.appliedGroups).toBe(1);
    expect(result.archivedAssets).toBe(1);
    expect(result.reconciledAssets).toBe(1);

    const baseState = database
      .prepare("SELECT total_quantity, available_quantity FROM asset_current_state WHERE asset_id = ?")
      .get(base.assetId) as { total_quantity: number; available_quantity: number };
    const duplicateRow = database
      .prepare("SELECT is_active FROM assets WHERE id = ?")
      .get(duplicate.assetId) as { is_active: number };
    expect(baseState).toEqual({ total_quantity: 7, available_quantity: 7 });
    expect(duplicateRow.is_active).toBe(0);

    cleanup();
  });

  it("keeps duplicate cleanup in review when a duplicate is assigned", () => {
    const { cleanup, database } = createTestDatabase("bukowski-asset-duplicate-audit-blocked");
    const reads = createFoundationReadService(database);
    const mutations = createAssetMutationService(database);

    const base = mutations.createAsset({
      commandId: "cmd-test-dup-block-base",
      workspaceId: "workspace-metadata",
      name: "Rigging clamp duplicate",
      internalCode: "RIG-9200",
      categoryId: "cat-lighting",
      defaultLocationId: "loc-warehouse-a",
      conditionStatus: "Good",
      notes: "Original CSV code repeated: RIG-9200",
      actorType: "user",
      sourceChannel: "desktop",
    });
    const duplicate = mutations.createAsset({
      commandId: "cmd-test-dup-block-copy",
      workspaceId: "workspace-metadata",
      name: "Rigging clamp duplicate",
      internalCode: "RIG-9200-2",
      categoryId: "cat-lighting",
      defaultLocationId: "loc-warehouse-a",
      conditionStatus: "Good",
      notes: "Original CSV code repeated: RIG-9200",
      actorType: "user",
      sourceChannel: "desktop",
    });

    mutations.assignMoveAssets({
      commandId: "cmd-test-dup-block-assign",
      workspaceId: "workspace-metadata",
      assetIds: [duplicate.assetId],
      mode: "assign",
      projectId: "project-aurora",
      assignedToUserId: "user-paola",
      actorType: "user",
      sourceChannel: "desktop",
    });

    const preview = reads.getAssetDuplicateAudit({ workspaceId: "workspace-metadata" });
    const group = preview.groups.find((candidate) => candidate.items.some((item) => item.id === base.assetId));
    expect(group?.strategy).toBe("review");
    expect(group?.blockers.join(" ")).toMatch(/assigned|reservadas|fuera/i);

    expect(() =>
      mutations.applyAssetDuplicateAudit({
        commandId: "cmd-test-dup-block-apply",
        workspaceId: "workspace-metadata",
        groupIds: [group?.id ?? ""],
        actorType: "user",
        sourceChannel: "desktop",
      }),
    ).toThrow("No selected duplicate groups are safe");

    cleanup();
  });
});
