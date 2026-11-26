import { describe, expect, it, vi } from "vitest";
import { LOCAL_FALLBACK_WORKSPACE_ID } from "@contracts";
import { createCatalogMutationService } from "../../electron/main/services/data/catalogMutationService";
import { deduplicateCrewCatalog } from "../../electron/main/services/data/crewCatalogDeduplicationBackfill";
import { createFoundationReadService } from "../../electron/main/services/data/foundationReadService";
import { createProjectMutationService } from "../../electron/main/services/data/projectMutationService";
import { createTestDatabase } from "./helpers/createTestDatabase";

describe("project mutation service", () => {
  const buildBucket = (departmentId: string, overrides?: Partial<{ assetIds: string[]; crewAssignments: Array<{ crewMemberId: string; roleLabel?: string }> }>) => ({
    departmentId,
    assetIds: overrides?.assetIds ?? [],
    crewAssignments: overrides?.crewAssignments ?? [],
    packingSeed: { mode: "none" as const },
  });

  it("creates, updates, archives and deletes standalone sidebar projects", () => {
    const { cleanup, database } = createTestDatabase("bukowski-project-test");
    const reads = createFoundationReadService(database);
    const backupSpy = vi.fn();
    const mutations = createProjectMutationService(database, { createBackupBeforeDelete: backupSpy });
    const catalog = reads.getCatalogSnapshot();
    const internalClient = catalog.clients.find((client) => client.name === "Internal");

    mutations.createProject({
      workspaceId: LOCAL_FALLBACK_WORKSPACE_ID,
      code: "TEST",
      name: "Test Project",
      clientId: internalClient?.id,
    });

    let createdProject = reads.getProjects().find((project) => project.code === "TEST");
    expect(createdProject?.name).toBe("Test Project");

    mutations.updateProject({
      projectId: createdProject!.id,
      code: "TEST",
      name: "Renamed Project",
      clientName: "Partner",
      status: "Prep",
      description: "Sidebar edited project",
    });

    createdProject = reads.getProjects().find((project) => project.code === "TEST");
    expect(createdProject?.name).toBe("Renamed Project");
    expect(createdProject?.client).toBe("Partner");

    mutations.archiveProject({ projectId: createdProject!.id });

    expect(reads.getProjects().some((project) => project.code === "TEST")).toBe(false);
    expect(reads.getProjects({ search: "", sortBy: "name", sortDirection: "asc", includeArchived: true }).some((project) => project.code === "TEST" && project.isArchived)).toBe(true);

    mutations.deleteProject({ projectId: createdProject!.id, confirmedWithBackup: true });
    expect(backupSpy).toHaveBeenCalledTimes(1);

    expect(reads.getProjects().some((project) => project.code === "TEST")).toBe(false);
    const deleteOutbox = database
      .prepare("SELECT operation_type, payload_json FROM sync_outbox WHERE entity_type = 'project' AND entity_id = ? AND operation_type = 'delete'")
      .get(createdProject!.id) as { operation_type: string; payload_json: string } | undefined;
    expect(deleteOutbox?.operation_type).toBe("delete");
    expect(JSON.parse(deleteOutbox?.payload_json ?? "{}")).toMatchObject({ projectId: createdProject!.id, operation: "delete" });

    cleanup();
  });

  it("blocks shrinking a project window when units would fall outside the new dates", () => {
    const { cleanup, database } = createTestDatabase("bukowski-project-test");
    const mutations = createProjectMutationService(database);

    expect(() =>
      mutations.updateProject({
        projectId: "project-aurora",
        code: "AURORA",
        name: "Aurora Campaign",
        status: "Active",
        description: "Window shrink test",
        startDate: "2026-04-01",
        endDate: "2026-04-09",
      }),
    ).toThrow("falls outside the new project date window");

    cleanup();
  });

  it("cascades project date changes to units and crew atomically", () => {
    const { cleanup, database } = createTestDatabase("bukowski-project-date-cascade-test");
    const reads = createFoundationReadService(database);
    const mutations = createProjectMutationService(database);

    mutations.updateProject({
      projectId: "project-aurora",
      code: "AURORA",
      name: "Aurora Campaign",
      status: "Active",
      startDate: "2026-04-05",
      endDate: "2026-04-22",
      cascadeDates: true,
    });

    const detail = reads.getProjectDetail("project-aurora");
    const main = detail.units.find((unit) => unit.id === "unit-aurora-main");
    expect(main?.startDate).toBe("2026-04-05");
    expect(main?.endDate).toBe("2026-04-22");
    expect(main?.crewAssignments.find((assignment) => assignment.id === "unit-aurora-main-crew-paola")).toMatchObject({
      startDate: "2026-04-05",
      endDate: "2026-04-22",
    });
    expect(main?.crewAssignments.find((assignment) => assignment.id === "unit-aurora-main-crew-luis")).toMatchObject({
      startDate: "2026-04-07",
      endDate: "2026-04-22",
    });
    cleanup();
  });

  it("breaks the project/unit reschedule deadlock with cascadeDates", () => {
    const { cleanup, database } = createTestDatabase("bukowski-project-reschedule-deadlock");
    const reads = createFoundationReadService(database);
    const mutations = createProjectMutationService(database);

    // Moving the project window forward leaves the existing unit (still on its
    // old dates) before the new start — without cascade this is the deadlock the
    // agent hit ("falls outside ... Adjust the unit first").
    expect(() =>
      mutations.updateProject({
        projectId: "project-aurora",
        code: "AURORA",
        name: "Aurora Campaign",
        status: "Active",
        startDate: "2026-05-01",
        endDate: "2026-05-20",
      }),
    ).toThrow("falls outside the new project date window");

    // With cascade the project and its units move together atomically.
    mutations.updateProject({
      projectId: "project-aurora",
      code: "AURORA",
      name: "Aurora Campaign",
      status: "Active",
      startDate: "2026-05-01",
      endDate: "2026-05-20",
      cascadeDates: true,
    });

    const detail = reads.getProjectDetail("project-aurora");
    expect(detail.project?.startDate).toBe("2026-05-01");
    expect(detail.project?.endDate).toBe("2026-05-20");
    for (const unit of detail.units) {
      if (unit.startDate) {
        expect(unit.startDate >= "2026-05-01").toBe(true);
      }
      if (unit.endDate) {
        expect(unit.endDate <= "2026-05-20").toBe(true);
      }
    }
    cleanup();
  });

  it("cascades unit date changes to assigned crew", () => {
    const { cleanup, database } = createTestDatabase("bukowski-project-unit-date-cascade-test");
    const reads = createFoundationReadService(database);
    const mutations = createProjectMutationService(database);

    mutations.updateProjectUnit({
      projectId: "project-aurora",
      unitId: "unit-aurora-main",
      code: "MAIN",
      name: "Main Unit",
      sortOrder: 1,
      startDate: "2026-04-03",
      endDate: "2026-04-16",
      cascadeCrewDates: true,
      statusAction: "none",
    });

    const main = reads.getProjectDetail("project-aurora").units.find((unit) => unit.id === "unit-aurora-main");
    expect(main?.crewAssignments.find((assignment) => assignment.id === "unit-aurora-main-crew-paola")).toMatchObject({
      startDate: "2026-04-03",
      endDate: "2026-04-16",
    });
    cleanup();
  });

  it("flags crew overlaps as warnings instead of blocking the assignment", () => {
    const { cleanup, database } = createTestDatabase("bukowski-project-conflict-test");
    const reads = createFoundationReadService(database);
    const mutations = createProjectMutationService(database);

    mutations.createProjectUnit({
      projectId: "project-studio",
      code: "OVR",
      name: "Overlap Unit",
      startDate: "2026-04-10",
      endDate: "2026-04-12",
    });

    const studioDetail = reads.getProjectDetail("project-studio");
    const overlapUnit = studioDetail.units.find((unit) => unit.code === "OVR");
    expect(overlapUnit).toBeTruthy();
    database
      .prepare("INSERT OR IGNORE INTO project_unit_departments (project_unit_id, department_id, created_at) VALUES (?, ?, ?)")
      .run(overlapUnit!.id, "dept-camera", new Date().toISOString());

    mutations.assignCrewToProjectUnit({
      projectId: "project-studio",
      unitId: overlapUnit!.id,
      departmentId: "dept-camera",
      crewMemberId: "crew-user-paola",
      roleLabel: "Camera overlap",
      startDate: "2026-04-10",
      endDate: "2026-04-12",
    });

    const refreshedStudioDetail = reads.getProjectDetail("project-studio");
    const refreshedAuroraDetail = reads.getProjectDetail("project-aurora");
    const conflictedStudioUnit = refreshedStudioDetail.units.find((unit) => unit.id === overlapUnit!.id);
    const conflictedAuroraUnit = refreshedAuroraDetail.units.find((unit) => unit.id === "unit-aurora-main");

    expect(conflictedStudioUnit?.conflictCount).toBeGreaterThan(0);
    expect(conflictedStudioUnit?.crewConflictCount).toBeGreaterThan(0);
    expect(conflictedStudioUnit?.conflictSummary).toContain("crew overlap");
    expect(conflictedAuroraUnit?.conflictCount).toBeGreaterThan(0);

    cleanup();
  });

  it("moves a crew assignment to another person, keeping its role and dates", () => {
    const { cleanup, database } = createTestDatabase("bukowski-project-crew-edit-test");
    const reads = createFoundationReadService(database);
    const mutations = createProjectMutationService(database);

    mutations.createProjectUnit({
      projectId: "project-studio",
      code: "EDT",
      name: "Edit Unit",
      startDate: "2026-04-10",
      endDate: "2026-04-12",
    });

    const unit = reads.getProjectDetail("project-studio").units.find((row) => row.code === "EDT");
    database
      .prepare("INSERT OR IGNORE INTO project_unit_departments (project_unit_id, department_id, created_at) VALUES (?, ?, ?)")
      .run(unit!.id, "dept-camera", new Date().toISOString());

    mutations.assignCrewToProjectUnit({
      projectId: "project-studio",
      unitId: unit!.id,
      departmentId: "dept-camera",
      crewMemberId: "crew-user-paola",
      roleLabel: "Camera",
      startDate: "2026-04-10",
      endDate: "2026-04-12",
      notes: "Keeps its notes",
    });

    const assignment = reads
      .getProjectDetail("project-studio")
      .units.find((row) => row.id === unit!.id)!
      .unitDepartments.flatMap((department) => department.crewAssignments)[0];

    mutations.updateProjectUnitCrewAssignment({
      projectId: "project-studio",
      unitId: unit!.id,
      assignmentId: assignment.id,
      departmentId: "dept-camera",
      crewMemberId: "crew-user-luis",
      roleLabel: "Camera",
      startDate: "2026-04-10",
      endDate: "2026-04-12",
      notes: "Keeps its notes",
    });

    const moved = reads
      .getProjectDetail("project-studio")
      .units.find((row) => row.id === unit!.id)!
      .unitDepartments.flatMap((department) => department.crewAssignments);

    expect(moved).toHaveLength(1);
    expect(moved[0].id).toBe(assignment.id);
    expect(moved[0].crewMemberId).toBe("crew-user-luis");
    expect(moved[0].roleLabel).toBe("Camera");
    expect(moved[0].notes).toBe("Keeps its notes");

    cleanup();
  });

  it("refuses to move an assignment onto someone the unit already has", () => {
    const { cleanup, database } = createTestDatabase("bukowski-project-crew-edit-dup-test");
    const reads = createFoundationReadService(database);
    const mutations = createProjectMutationService(database);

    mutations.createProjectUnit({
      projectId: "project-studio",
      code: "DUP",
      name: "Dup Unit",
      startDate: "2026-04-10",
      endDate: "2026-04-12",
    });

    const unit = reads.getProjectDetail("project-studio").units.find((row) => row.code === "DUP");
    database
      .prepare("INSERT OR IGNORE INTO project_unit_departments (project_unit_id, department_id, created_at) VALUES (?, ?, ?)")
      .run(unit!.id, "dept-camera", new Date().toISOString());

    for (const crewMemberId of ["crew-user-paola", "crew-user-luis"]) {
      mutations.assignCrewToProjectUnit({
        projectId: "project-studio",
        unitId: unit!.id,
        departmentId: "dept-camera",
        crewMemberId,
        startDate: "2026-04-10",
        endDate: "2026-04-12",
      });
    }

    const assignments = reads
      .getProjectDetail("project-studio")
      .units.find((row) => row.id === unit!.id)!
      .unitDepartments.flatMap((department) => department.crewAssignments);
    const paola = assignments.find((row) => row.crewMemberId === "crew-user-paola")!;

    expect(() =>
      mutations.updateProjectUnitCrewAssignment({
        projectId: "project-studio",
        unitId: unit!.id,
        assignmentId: paola.id,
        departmentId: "dept-camera",
        crewMemberId: "crew-user-luis",
      }),
    ).toThrow(/already linked/i);

    cleanup();
  });

  it("adds unit departments idempotently before assigning crew", () => {
    const { cleanup, database } = createTestDatabase("bukowski-project-unit-department-test");
    const reads = createFoundationReadService(database);
    const mutations = createProjectMutationService(database);

    mutations.createProjectUnit({
      projectId: "project-studio",
      code: "VTR",
      name: "VTR Unit",
      startDate: "2026-04-10",
      endDate: "2026-04-12",
    });

    const createdUnit = reads.getProjectDetail("project-studio").units.find((unit) => unit.code === "VTR");
    expect(createdUnit).toBeTruthy();
    expect(createdUnit?.unitDepartments).toHaveLength(0);

    mutations.addDepartmentToProjectUnit({
      projectId: "project-studio",
      unitId: createdUnit!.id,
      departmentId: "dept-video",
    });
    mutations.addDepartmentToProjectUnit({
      projectId: "project-studio",
      unitId: createdUnit!.id,
      departmentId: "dept-video",
    });

    let detail = reads.getProjectDetail("project-studio");
    let refreshedUnit = detail.units.find((unit) => unit.id === createdUnit!.id);
    expect(refreshedUnit?.unitDepartments).toHaveLength(1);
    expect(refreshedUnit?.unitDepartments[0]?.departmentId).toBe("dept-video");

    mutations.removeDepartmentFromProjectUnit({
      projectId: "project-studio",
      unitId: createdUnit!.id,
      departmentId: "dept-video",
    });
    detail = reads.getProjectDetail("project-studio");
    refreshedUnit = detail.units.find((unit) => unit.id === createdUnit!.id);
    expect(refreshedUnit?.unitDepartments).toHaveLength(0);

    mutations.addDepartmentToProjectUnit({
      projectId: "project-studio",
      unitId: createdUnit!.id,
      departmentId: "dept-video",
    });

    mutations.assignCrewToProjectUnit({
      projectId: "project-studio",
      unitId: createdUnit!.id,
      departmentId: "dept-video",
      crewMemberId: "crew-user-paola",
      roleLabel: "VTR Operator",
      startDate: "2026-04-10",
      endDate: "2026-04-12",
    });

    detail = reads.getProjectDetail("project-studio");
    refreshedUnit = detail.units.find((unit) => unit.id === createdUnit!.id);
    expect(refreshedUnit?.unitDepartments[0]?.crewAssignments).toHaveLength(1);
    expect(refreshedUnit?.unitDepartments[0]?.crewAssignments[0]?.roleLabel).toBe("VTR Operator");
    expect(() =>
      mutations.removeDepartmentFromProjectUnit({
        projectId: "project-studio",
        unitId: createdUnit!.id,
        departmentId: "dept-video",
      }),
    ).toThrow("linked crew or equipment");

    cleanup();
  });

  it("persists multiple date windows when units are created or edited from project details", () => {
    const { cleanup, database } = createTestDatabase("bukowski-project-unit-window-test");
    const reads = createFoundationReadService(database);
    const mutations = createProjectMutationService(database);

    mutations.createProjectUnit({
      projectId: "project-studio",
      code: "SPLIT",
      name: "Split Unit",
      windows: [
        { startDate: "2026-04-10", endDate: "2026-04-11", sortOrder: 0, label: "Weekend 1" },
        { startDate: "2026-04-14", endDate: "2026-04-15", sortOrder: 1, label: "Weekend 2" },
      ],
    });

    let detail = reads.getProjectDetail("project-studio");
    let unit = detail.units.find((row) => row.code === "SPLIT");
    expect(unit).toBeTruthy();
    expect(unit?.startDate).toBe("2026-04-10");
    expect(unit?.endDate).toBe("2026-04-15");
    expect(unit?.windows.map((window) => window.label)).toEqual(["Weekend 1", "Weekend 2"]);

    mutations.updateProjectUnit({
      projectId: "project-studio",
      unitId: unit!.id,
      code: "SPLIT",
      name: "Split Unit",
      sortOrder: unit!.sortOrder,
      windows: [
        { startDate: "2026-04-12", endDate: "2026-04-12", sortOrder: 0, label: "Pickup" },
        { startDate: "2026-04-14", endDate: "2026-04-15", sortOrder: 1, label: "Shoot" },
      ],
      statusAction: "none",
    });

    detail = reads.getProjectDetail("project-studio");
    unit = detail.units.find((row) => row.code === "SPLIT");
    expect(unit?.startDate).toBe("2026-04-12");
    expect(unit?.endDate).toBe("2026-04-15");
    expect(unit?.windows).toMatchObject([
      { startDate: "2026-04-12", endDate: "2026-04-12", label: "Pickup" },
      { startDate: "2026-04-14", endDate: "2026-04-15", label: "Shoot" },
    ]);

    cleanup();
  });

  it("deduplicates synced crew names and preserves project assignments", () => {
    const { cleanup, database } = createTestDatabase("bukowski-project-crew-dedupe-test");
    const now = new Date().toISOString();

    database
      .prepare(
        `
          INSERT INTO crew_members (
            id, workspace_id, full_name, role_label, email, phone, notes, is_active,
            primary_department_id, document_id, linked_user_id,
            default_daily_rate, default_weekly_rate, default_overtime_rate, rate_currency,
            created_at, updated_at
          ) VALUES (?, ?, ?, ?, NULL, NULL, NULL, 1, ?, NULL, NULL, NULL, NULL, NULL, 'DOP', ?, ?)
        `,
      )
      .run("crew-user-paola-copy", LOCAL_FALLBACK_WORKSPACE_ID, "Paola Rivas", "Camera Operator", "dept-camera", now, now);

    database
      .prepare(
        `
          INSERT INTO project_unit_crew_assignments (
            id, workspace_id, project_unit_id, crew_member_id, role_label, start_date, end_date, notes, created_at, updated_at, department_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)
        `,
      )
      .run(
        "assignment-duplicate-crew",
        LOCAL_FALLBACK_WORKSPACE_ID,
        "unit-aurora-main",
        "crew-user-paola-copy",
        "Camera Operator",
        "2026-04-10",
        "2026-04-12",
        now,
        now,
        "dept-camera",
      );

    expect(deduplicateCrewCatalog(database)).toBe(1);
    expect(database.prepare("SELECT COUNT(*) AS count FROM crew_members WHERE id = ?").get("crew-user-paola-copy")).toEqual({ count: 0 });
    expect(
      database.prepare("SELECT crew_member_id FROM project_unit_crew_assignments WHERE id = ?").get("assignment-duplicate-crew"),
    ).toEqual({ crew_member_id: "crew-user-paola" });

    cleanup();
  });

  it("requires crew assignments to use a department linked to the selected unit", () => {
    const { cleanup, database } = createTestDatabase("bukowski-project-unit-department-guard-test");
    const mutations = createProjectMutationService(database);

    mutations.createProjectUnit({
      projectId: "project-studio",
      code: "DEP",
      name: "Department Guard Unit",
      startDate: "2026-04-10",
      endDate: "2026-04-12",
    });

    const unit = database
      .prepare("SELECT id FROM project_units WHERE project_id = ? AND code = ? LIMIT 1")
      .get("project-studio", "DEP") as { id: string } | undefined;
    expect(unit).toBeTruthy();

    expect(() =>
      mutations.assignCrewToProjectUnit({
        projectId: "project-studio",
        unitId: unit!.id,
        departmentId: "dept-camera",
        crewMemberId: "crew-user-paola",
        roleLabel: "Camera overlap",
        startDate: "2026-04-10",
        endDate: "2026-04-12",
      }),
    ).toThrow("department that belongs to this unit");

    cleanup();
  });

  it("creates a project blueprint with a visible main unit and additional units", () => {
    const { cleanup, database } = createTestDatabase("bukowski-project-blueprint-test");
    const reads = createFoundationReadService(database);
    const mutations = createProjectMutationService(database);
    const catalog = reads.getCatalogSnapshot();
    const client = catalog.clients.find((row) => row.name === "Internal");

    const result = mutations.createProjectBlueprint({
      workspaceId: LOCAL_FALLBACK_WORKSPACE_ID,
      generalInfo: {
        code: "BLUE",
        name: "Blueprint Launch",
        clientId: client?.id,
        productionCompanyName: "Altitude Pictures",
        status: "Prep",
        startDate: "2026-08-01",
        endDate: "2026-08-10",
        hasPreproduction: true,
        preproductionStartDate: "2026-07-25",
        preproductionEndDate: "2026-07-30",
        colorKey: "teal",
        description: "Blueprint creation test",
        departmentIds: ["dept-video"],
      },
      mainUnit: {
        name: "Main Unit",
        windows: [{ startDate: "2026-08-01", endDate: "2026-08-10", sortOrder: 0 }],
        departmentIds: ["dept-video"],
        unitDepartments: [buildBucket("dept-video", { assetIds: ["asset-aputure-600d"], crewAssignments: [{ crewMemberId: "crew-user-paola", roleLabel: "Lead" }] })],
      },
      additionalUnits: [
        {
          name: "Second Unit",
          code: "BLUE-2U",
          windows: [{ startDate: "2026-08-03", endDate: "2026-08-06", sortOrder: 0 }],
          departmentIds: ["dept-video"],
          unitDepartments: [buildBucket("dept-video", { assetIds: ["asset-sachtler-flowtech"], crewAssignments: [{ crewMemberId: "crew-user-miguel", roleLabel: "AC" }] })],
        },
      ],
    });

    const project = reads.getProjects().find((row) => row.code === "BLUE");
    expect(result.projectId).toBe(project?.id);
    expect(project?.productionCompanyId).toBeTruthy();
    expect(project?.productionCompany).toBe("Altitude Pictures");
    expect(project?.hasPreproduction).toBe(true);
    expect(project?.activeUnitCount).toBe(0);

    const detail = reads.getProjectDetail(project!.id);
    expect(detail.units).toHaveLength(2);
    expect(detail.units[0]?.name).toBe("Main Unit");
    expect(detail.units[0]?.isPrimary).toBe(true);
    expect(detail.units[0]?.crewAssignments).toHaveLength(1);
    expect(detail.units[0]?.unitDepartments).toHaveLength(1);
    expect(detail.units[0]?.unitDepartments[0]?.departmentId).toBe("dept-video");
    expect(detail.units[0]?.unitDepartments[0]?.crewAssignments).toHaveLength(1);
    expect(detail.units[1]?.name).toBe("Second Unit");
    expect(detail.units[1]?.isPrimary).toBe(false);
    expect(detail.units[1]?.crewAssignments).toHaveLength(1);

    const timeline = reads.getScheduleTimeline("90d", "week");
    const timelineProject = timeline.projects.find((row) => row.id === project!.id);
    expect(timelineProject?.units).toHaveLength(2);
    expect(timelineProject?.units[0]?.name).toBe("Main Unit");
    expect(timelineProject?.units[1]?.name).toBe("Second Unit");

    cleanup();
  });

  it("deletes structural blueprint projects when they have no operational records yet", () => {
    const { cleanup, database } = createTestDatabase("bukowski-project-blueprint-delete-test");
    const reads = createFoundationReadService(database);
    const backupSpy = vi.fn();
    const mutations = createProjectMutationService(database, { createBackupBeforeDelete: backupSpy });

    mutations.createProjectBlueprint({
      workspaceId: LOCAL_FALLBACK_WORKSPACE_ID,
      generalInfo: {
        name: "Delete Me Blueprint",
        status: "Prep",
        startDate: "2026-05-01",
        endDate: "2026-05-10",
        colorKey: "amber",
        departmentIds: ["dept-camera"],
      },
      mainUnit: {
        name: "Main Unit",
        windows: [{ startDate: "2026-05-01", endDate: "2026-05-10" }],
        departmentIds: ["dept-camera"],
        unitDepartments: [
          {
            departmentId: "dept-camera",
            assetIds: [],
            crewAssignments: [],
            packingSeed: { mode: "none" },
          },
        ],
      },
      additionalUnits: [
        {
          name: "Second Unit",
          windows: [{ startDate: "2026-05-03", endDate: "2026-05-05" }],
          departmentIds: ["dept-camera"],
          unitDepartments: [
            {
              departmentId: "dept-camera",
              assetIds: [],
              crewAssignments: [],
              packingSeed: { mode: "none" },
            },
          ],
        },
      ],
    });

    const createdProject = reads.getProjects().find((project) => project.name === "Delete Me Blueprint");
    expect(createdProject).toBeTruthy();
    const createdDetail = reads.getProjectDetail(createdProject!.id);
    const mainUnit = createdDetail.units.find((unit) => unit.isPrimary);
    expect(mainUnit).toBeTruthy();
    expect(() => mutations.deleteProjectUnit({ projectId: createdProject!.id, unitId: mainUnit!.id })).toThrow("base unit");

    mutations.archiveProject({ projectId: createdProject!.id });
    mutations.deleteProject({ projectId: createdProject!.id, confirmedWithBackup: true });
    expect(backupSpy).toHaveBeenCalledTimes(1);

    expect(reads.getProjects().some((project) => project.id === createdProject!.id)).toBe(false);

    cleanup();
  });

  it("auto-generates a project code when the blueprint omits it", () => {
    const { cleanup, database } = createTestDatabase("bukowski-project-blueprint-code-test");
    const reads = createFoundationReadService(database);
    const mutations = createProjectMutationService(database);

    mutations.createProjectBlueprint({
      workspaceId: LOCAL_FALLBACK_WORKSPACE_ID,
      generalInfo: {
        name: "Silent River",
        status: "Prep",
        startDate: "2026-05-12",
        endDate: "2026-05-20",
        colorKey: "moss",
        departmentIds: [],
      },
      mainUnit: {
        name: "Main Unit",
        windows: [{ startDate: "2026-05-12", endDate: "2026-05-20", sortOrder: 0 }],
        departmentIds: [],
        unitDepartments: [],
      },
      additionalUnits: [],
    });

    const project = reads.getProjects().find((row) => row.name === "Silent River");
    expect(project?.code).toBeTruthy();
    expect(project?.code).toBe("SR");

    cleanup();
  });

  it("blocks overlapping crew assignments inside the same setup", () => {
    const { cleanup, database } = createTestDatabase("bukowski-project-blueprint-internal-crew-conflict-test");
    const mutations = createProjectMutationService(database);

    expect(() =>
      mutations.createProjectBlueprint({
        workspaceId: LOCAL_FALLBACK_WORKSPACE_ID,
        generalInfo: {
          name: "Crew Conflict Setup",
          status: "Prep",
          startDate: "2026-05-12",
          endDate: "2026-05-20",
          colorKey: "moss",
          departmentIds: ["dept-video"],
        },
        mainUnit: {
          name: "Main Unit",
          windows: [{ startDate: "2026-05-12", endDate: "2026-05-20", sortOrder: 0 }],
          departmentIds: ["dept-video"],
          unitDepartments: [buildBucket("dept-video", { crewAssignments: [{ crewMemberId: "crew-user-paola", roleLabel: "Lead" }] })],
        },
        additionalUnits: [
          {
            name: "Second Unit",
            code: "CCS-2U",
            windows: [{ startDate: "2026-05-14", endDate: "2026-05-16", sortOrder: 0 }],
            departmentIds: ["dept-video"],
            unitDepartments: [buildBucket("dept-video", { crewAssignments: [{ crewMemberId: "crew-user-paola", roleLabel: "Second Unit Lead" }] })],
          },
        ],
      }),
    ).toThrow("overlaps within this setup");

    cleanup();
  });

  it("blocks overlapping asset assignments inside the same setup", () => {
    const { cleanup, database } = createTestDatabase("bukowski-project-blueprint-internal-asset-conflict-test");
    const mutations = createProjectMutationService(database);

    expect(() =>
      mutations.createProjectBlueprint({
        workspaceId: LOCAL_FALLBACK_WORKSPACE_ID,
        generalInfo: {
          name: "Asset Conflict Setup",
          status: "Prep",
          startDate: "2026-05-12",
          endDate: "2026-05-20",
          colorKey: "moss",
          departmentIds: ["dept-video"],
        },
        mainUnit: {
          name: "Main Unit",
          windows: [{ startDate: "2026-05-12", endDate: "2026-05-20", sortOrder: 0 }],
          departmentIds: ["dept-video"],
          unitDepartments: [buildBucket("dept-video", { assetIds: ["asset-aputure-600d"] })],
        },
        additionalUnits: [
          {
            name: "Second Unit",
            code: "ACS-2U",
            windows: [{ startDate: "2026-05-14", endDate: "2026-05-16", sortOrder: 0 }],
            departmentIds: ["dept-video"],
            unitDepartments: [buildBucket("dept-video", { assetIds: ["asset-aputure-600d"] })],
          },
        ],
      }),
    ).toThrow("overlaps within this setup");

    cleanup();
  });

  it("blocks blueprint asset buckets when an asset belongs to an active kit", () => {
    const { cleanup, database } = createTestDatabase("bukowski-project-blueprint-kit-lock-test");
    const catalogMutations = createCatalogMutationService(database);
    const mutations = createProjectMutationService(database);

    catalogMutations.createEntity({
      workspaceId: "workspace-metadata",
      entityType: "kit",
      code: "WIZKIT",
      name: "Wizard Locked Kit",
      assetSelections: [{ assetId: "asset-aputure-600d", quantity: 1 }],
    });

    expect(() =>
      mutations.createProjectBlueprint({
        workspaceId: LOCAL_FALLBACK_WORKSPACE_ID,
        generalInfo: {
          name: "Kit Locked Setup",
          status: "Prep",
          startDate: "2026-05-12",
          endDate: "2026-05-20",
          colorKey: "moss",
          departmentIds: ["dept-video"],
        },
        mainUnit: {
          name: "Main Unit",
          windows: [{ startDate: "2026-05-12", endDate: "2026-05-20", sortOrder: 0 }],
          departmentIds: ["dept-video"],
          unitDepartments: [buildBucket("dept-video", { assetIds: ["asset-aputure-600d"] })],
        },
        additionalUnits: [],
      }),
    ).toThrow("Remove it from the kit");

    cleanup();
  });

  it("lets a case member be assigned individually, unlike a kit member", () => {
    // A case is a box. Taking one monitor out of a box to use it alone is
    // ordinary warehouse work, so a case must NOT lock its members — otherwise
    // the app tells the technician to dismantle the case, which loses the
    // grouping that lets the case be checked complete on return. Loading the 57
    // Porto Rico cases as kits put 183 assets behind that refusal.
    const { cleanup, database } = createTestDatabase("bukowski-project-blueprint-case-unlocked-test");
    const catalogMutations = createCatalogMutationService(database);
    const mutations = createProjectMutationService(database);

    catalogMutations.createEntity({
      workspaceId: "workspace-metadata",
      entityType: "kit",
      kind: "case",
      code: "CASE-1007",
      name: "CASE 1007 · SmallHD Cine 24",
      assetSelections: [{ assetId: "asset-aputure-600d", quantity: 1 }],
    });

    const result = mutations.createProjectBlueprint({
      workspaceId: LOCAL_FALLBACK_WORKSPACE_ID,
      generalInfo: {
        name: "Case Member Setup",
        status: "Prep",
        startDate: "2026-05-12",
        endDate: "2026-05-20",
        colorKey: "moss",
        departmentIds: ["dept-video"],
      },
      mainUnit: {
        name: "Main Unit",
        windows: [{ startDate: "2026-05-12", endDate: "2026-05-20", sortOrder: 0 }],
        departmentIds: ["dept-video"],
        unitDepartments: [buildBucket("dept-video", { assetIds: ["asset-aputure-600d"] })],
      },
      additionalUnits: [],
    });

    expect(result.projectId).toBeTruthy();

    // The asset still belongs to the case: it was assigned, not removed.
    const membership = database
      .prepare(
        `SELECT kits.code AS code, kits.kind AS kind
           FROM kit_assets JOIN kits ON kits.id = kit_assets.kit_id
          WHERE kit_assets.asset_id = ?`,
      )
      .get("asset-aputure-600d") as { code: string; kind: string } | undefined;
    expect(membership).toEqual({ code: "CASE-1007", kind: "case" });

    cleanup();
  });

  it("keeps a renamed case a case, so its members do not get re-locked", () => {
    // An edit that omits `kind` must leave it alone. If a rename silently reset
    // it to "kit", every member of that case would quietly become unassignable.
    const { cleanup, database } = createTestDatabase("bukowski-case-rename-keeps-kind-test");
    const catalogMutations = createCatalogMutationService(database);

    catalogMutations.createEntity({
      workspaceId: "workspace-metadata",
      entityType: "kit",
      kind: "case",
      code: "CASE-2001",
      name: "CASE 2001",
      assetSelections: [{ assetId: "asset-aputure-600d", quantity: 1 }],
    });

    const kitId = (
      database.prepare("SELECT id FROM kits WHERE code = ?").get("CASE-2001") as { id: string }
    ).id;

    catalogMutations.updateEntity({
      workspaceId: "workspace-metadata",
      entityType: "kit",
      id: kitId,
      code: "CASE-2001",
      name: "CASE 2001 · renombrado",
      assetSelections: [{ assetId: "asset-aputure-600d", quantity: 1 }],
    });

    const row = database.prepare("SELECT kind, name FROM kits WHERE id = ?").get(kitId) as
      | { kind: string; name: string }
      | undefined;
    expect(row?.name).toBe("CASE 2001 · renombrado");
    expect(row?.kind).toBe("case");

    cleanup();
  });

  it("persists multiple windows for an additional unit and exposes them in the timeline", () => {
    const { cleanup, database } = createTestDatabase("bukowski-project-blueprint-multi-window-test");
    const reads = createFoundationReadService(database);
    const mutations = createProjectMutationService(database);

    mutations.createProjectBlueprint({
      workspaceId: LOCAL_FALLBACK_WORKSPACE_ID,
      generalInfo: {
        name: "Segmented Unit Setup",
        status: "Prep",
        startDate: "2026-05-12",
        endDate: "2026-05-30",
        hasPreproduction: true,
        preproductionStartDate: "2026-05-08",
        preproductionEndDate: "2026-05-11",
        colorKey: "ice",
        departmentIds: [],
      },
      mainUnit: {
        name: "Main Unit",
        windows: [{ startDate: "2026-05-12", endDate: "2026-05-30", sortOrder: 0 }],
        departmentIds: [],
        unitDepartments: [],
      },
      additionalUnits: [
        {
          name: "Second Unit",
          code: "SEG-2U",
          windows: [
            { startDate: "2026-05-13", endDate: "2026-05-14", sortOrder: 0 },
            { startDate: "2026-05-18", endDate: "2026-05-20", sortOrder: 1 },
            { startDate: "2026-05-24", endDate: "2026-05-25", sortOrder: 2 },
          ],
          departmentIds: [],
          unitDepartments: [],
        },
      ],
    });

    const project = reads.getProjects().find((row) => row.name === "Segmented Unit Setup");
    const detail = reads.getProjectDetail(project!.id);
    const secondUnit = detail.units.find((unit) => unit.name === "Second Unit");
    expect(secondUnit?.windows).toHaveLength(3);

    const timeline = reads.getScheduleTimeline("90d", "week");
    const timelineProject = timeline.projects.find((row) => row.id === project!.id);
    const timelineSecondUnit = timelineProject?.units.find((unit) => unit.name === "Second Unit");
    expect(timelineProject?.segments.some((segment) => segment.kind === "preproduction")).toBe(true);
    expect(timelineSecondUnit?.segments).toHaveLength(3);

    cleanup();
  });

  it("blocks hard delete while a project is active", () => {
    const { cleanup, database } = createTestDatabase("bukowski-project-active-delete-test");
    const mutations = createProjectMutationService(database, { createBackupBeforeDelete: vi.fn() });

    expect(() => mutations.deleteProject({ projectId: "project-aurora", confirmedWithBackup: true })).toThrow(
      "Active projects cannot be hard-deleted. Archive the project instead.",
    );

    cleanup();
  });

  it("blocks hard delete until the project is archived", () => {
    const { cleanup, database } = createTestDatabase("bukowski-project-needs-archive-delete-test");
    const reads = createFoundationReadService(database);
    const mutations = createProjectMutationService(database, { createBackupBeforeDelete: vi.fn() });
    const catalog = reads.getCatalogSnapshot();

    mutations.createProject({
      workspaceId: LOCAL_FALLBACK_WORKSPACE_ID,
      code: "SHELL",
      name: "Shell Only",
      clientId: catalog.clients[0]?.id,
    });

    const project = reads.getProjects().find((row) => row.code === "SHELL");
    expect(() => mutations.deleteProject({ projectId: project!.id, confirmedWithBackup: true })).toThrow(
      "Archive the project before hard delete.",
    );

    cleanup();
  });

  it("blocks hard delete when operational history exists", () => {
    const { cleanup, database } = createTestDatabase("bukowski-project-operational-delete-test");
    const mutations = createProjectMutationService(database, { createBackupBeforeDelete: vi.fn() });

    mutations.updateProject({
      projectId: "project-aurora",
      code: "AURORA",
      name: "Aurora Campaign",
      status: "Wrapped",
      description: "Archive eligibility test",
    });
    mutations.archiveProject({ projectId: "project-aurora" });

    expect(() => mutations.deleteProject({ projectId: "project-aurora", confirmedWithBackup: true })).toThrow(
      "This project has linked operational history and can only be archived.",
    );

    cleanup();
  });
});
