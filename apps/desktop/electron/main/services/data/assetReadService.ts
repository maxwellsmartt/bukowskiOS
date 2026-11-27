import fs from "node:fs";
import type { DatabaseSync } from "node:sqlite";

import type {
  AssetsOverviewSnapshot,
  AssetSummarySnapshot,
  AssetListQuery,
  AssetWorkspaceQuery,
  AssetSortField,
  AssetDetailSnapshot,
  AssetLinkedIncidentRow,
  AssetListRow,
  AssetTimelineItem,
  AssetDuplicateAuditPreview,
  ListSortDirection,
} from "@contracts";

import { assertPathWithinRoot } from "../../security/pathSafety";
import { repairAssetCurrentStateFromActiveAssignments } from "./assetQuantityFoundationBootstrap";
import { buildAssetDuplicateAuditPreview } from "./assetDuplicateAuditService";

type SortRows = <T>(rows: T[], comparator: (left: T, right: T) => number) => T[];

type AssetReadDeps = {
  defaultAssetListQuery: AssetListQuery;
  formatCurrency: (amount: number | null | undefined) => string;
  mapTrackingLabel: (value: string) => string;
  mapAssetStatus: (
    operationalStatus: string,
    custodyStatus: string,
    availableQuantity: number,
    assignedQuantity: number,
    checkedOutQuantity: number,
  ) => string;
  matchesSearch: (query: string | undefined, values: Array<string | null | undefined>) => boolean;
  resolveAssetComparator: (sortBy: AssetSortField, direction: ListSortDirection) => (left: any, right: any) => number;
  sortRows: SortRows;
  mapEventTitle: (eventType: string) => string;
  formatTimelineTimestamp: (value: string) => string;
  toIsoDate: (value?: string | null) => string;
  addDays: (date: string, days: number) => string;
  getStorageRoot?: () => string;
};

type CountRow = {
  count: number;
};

type AssetKitMembershipRow = {
  asset_id: string;
  kit_id: string;
  kit_code: string;
  kit_name: string;
  /** "kit" locks the member from individual assignment; "case" does not. */
  kit_kind: string;
};

const maxInlinePreviewBytes = 5 * 1024 * 1024;

/**
 * The data each asset is still missing. Open rows only — a resolved one is
 * history, not work.
 *
 * This is what makes a pending mark findable. Before the table existed it lived
 * in a note, and the asset search does not look at notes, so "which ones still
 * need a serial" had no answer inside the app.
 */
const loadOpenPendingFields = (db: DatabaseSync, assetIds: string[]) => {
  if (!assetIds.length) {
    return new Map<string, Array<{ field: string; note: string | null }>>();
  }

  const rows = db
    .prepare(
      `
        SELECT asset_id, field, note
        FROM asset_pending_fields
        WHERE resolved_at IS NULL
          AND asset_id IN (${assetIds.map(() => "?").join(", ")})
        ORDER BY field
      `,
    )
    .all(...assetIds) as Array<{ asset_id: string; field: string; note: string | null }>;

  const byAssetId = new Map<string, Array<{ field: string; note: string | null }>>();
  rows.forEach((row) => {
    byAssetId.set(row.asset_id, [...(byAssetId.get(row.asset_id) ?? []), { field: row.field, note: row.note }]);
  });

  return byAssetId;
};

/**
 * What each asset is physically missing. Open rows only, same as the pendings
 * above — and loaded for the same reason: "which equipment is incomplete" has
 * to be a question the search can answer, or people go back to normalising it.
 */
const loadOpenMissingParts = (db: DatabaseSync, assetIds: string[]) => {
  if (!assetIds.length) {
    return new Map<string, Array<{ part: string; note: string | null }>>();
  }

  const rows = db
    .prepare(
      `
        SELECT asset_id, part, note
        FROM asset_missing_parts
        WHERE resolved_at IS NULL
          AND asset_id IN (${assetIds.map(() => "?").join(", ")})
        ORDER BY part
      `,
    )
    .all(...assetIds) as Array<{ asset_id: string; part: string; note: string | null }>;

  const byAssetId = new Map<string, Array<{ part: string; note: string | null }>>();
  rows.forEach((row) => {
    byAssetId.set(row.asset_id, [...(byAssetId.get(row.asset_id) ?? []), { part: row.part, note: row.note }]);
  });

  return byAssetId;
};

const loadActiveKitMemberships = (db: DatabaseSync, assetIds: string[]) => {
  if (!assetIds.length) {
    return new Map<string, AssetKitMembershipRow[]>();
  }

  const placeholders = assetIds.map(() => "?").join(", ");
  const rows = db
    .prepare(
      `
        SELECT
          kit_assets.asset_id,
          kits.id AS kit_id,
          kits.code AS kit_code,
          kits.name AS kit_name,
          kits.kind AS kit_kind
        FROM kit_assets
        JOIN kits ON kits.id = kit_assets.kit_id
        WHERE kits.is_active = 1
          AND kit_assets.asset_id IN (${placeholders})
        ORDER BY kits.name, kits.code
      `,
    )
    .all(...assetIds) as AssetKitMembershipRow[];

  const byAssetId = new Map<string, AssetKitMembershipRow[]>();
  rows.forEach((row) => {
    const current = byAssetId.get(row.asset_id) ?? [];
    current.push(row);
    byAssetId.set(row.asset_id, current);
  });

  return byAssetId;
};

export const createAssetReadService = (db: DatabaseSync, deps: AssetReadDeps) => {
  const resolveStoredPath = (storagePath: string | null | undefined) => {
    if (!storagePath) return null;
    if (!deps.getStorageRoot) return storagePath;
    try {
      return assertPathWithinRoot(storagePath, deps.getStorageRoot());
    } catch {
      return null;
    }
  };

  const service = {
    getAssetSummary(query: AssetWorkspaceQuery = {}): AssetSummarySnapshot {
      const totalAssets = db
        .prepare(
          `
            SELECT COALESCE(SUM(total_quantity), 0) AS count
            FROM asset_current_state
            JOIN assets ON assets.id = asset_current_state.asset_id
            WHERE assets.is_active = 1
              AND (? IS NULL OR assets.workspace_id = ?)
          `,
        )
        .get(query.workspaceId ?? null, query.workspaceId ?? null) as CountRow;
      const assignedAssets = db
        .prepare(
          `
            SELECT COALESCE(SUM(assigned_quantity + checked_out_quantity), 0) AS count
            FROM asset_current_state
            JOIN assets ON assets.id = asset_current_state.asset_id
            WHERE assets.is_active = 1
              AND (? IS NULL OR assets.workspace_id = ?)
          `,
        )
        .get(query.workspaceId ?? null, query.workspaceId ?? null) as CountRow;

      return {
        totalAssets: String(totalAssets.count),
        assignedAssets: String(assignedAssets.count),
      };
    },

    getAssetsOverview(query: AssetWorkspaceQuery = {}): AssetsOverviewSnapshot {
      const assetSummary = service.getAssetSummary(query);
      const workspaceId = query.workspaceId ?? null;
      const overdueReturns = db
        .prepare(
          `
            SELECT COUNT(*) AS count
            FROM packing_slips
            WHERE status IN ('Partial return', 'Overdue')
              AND (? IS NULL OR workspace_id = ?)
          `,
        )
        .get(workspaceId, workspaceId) as CountRow;
      const openPackingSlips = db
        .prepare(
          `
            SELECT COUNT(*) AS count
            FROM packing_slips
            WHERE status IN ('Issued', 'Partial return', 'Overdue')
              AND (? IS NULL OR workspace_id = ?)
          `,
        )
        .get(workspaceId, workspaceId) as CountRow;
      const activeIncidents = db
        .prepare(
          `
            SELECT COUNT(*) AS count
            FROM incidents
            WHERE status IN ('Open', 'In review')
              AND (? IS NULL OR workspace_id = ?)
          `,
        )
        .get(workspaceId, workspaceId) as CountRow;
      const maintenanceWatch = db
        .prepare(
          `
            SELECT COUNT(*) AS count
            FROM asset_current_state
            JOIN assets ON assets.id = asset_current_state.asset_id
            WHERE asset_current_state.operational_status = 'maintenance'
              AND assets.is_active = 1
              AND (? IS NULL OR assets.workspace_id = ?)
          `,
        )
        .get(workspaceId, workspaceId) as CountRow;
      const recentMovements = db
        .prepare(
          `
            SELECT
              assets.name AS asset,
              assets.internal_code AS code,
              COALESCE(from_location.name, '—') AS from_location,
              COALESCE(to_location.name, location.name, '—') AS to_location,
              COALESCE(departments.name, users.full_name, 'Operations') AS actor,
              asset_events.event_timestamp AS event_timestamp
            FROM asset_events
            JOIN assets ON assets.id = asset_events.asset_id
            LEFT JOIN locations AS from_location ON from_location.id = asset_events.from_location_id
            LEFT JOIN locations AS to_location ON to_location.id = asset_events.to_location_id
            LEFT JOIN locations AS location ON location.id = asset_events.location_id
            LEFT JOIN departments ON departments.id = asset_events.department_id
            LEFT JOIN users ON users.id = asset_events.performed_by_user_id
            WHERE asset_events.event_type IN ('asset_created', 'check_out', 'assigned', 'moved', 'maintenance_started', 'check_in')
              AND (? IS NULL OR asset_events.workspace_id = ?)
            ORDER BY asset_events.event_timestamp DESC
            LIMIT 3
          `,
        )
        .all(workspaceId, workspaceId) as Array<{
        asset: string;
        code: string;
        from_location: string;
        to_location: string;
        actor: string;
        event_timestamp: string;
      }>;

      return {
        totalAssets: assetSummary.totalAssets,
        assignedAssets: assetSummary.assignedAssets,
        cards: {
          overdueReturns: {
            label: "Overdue returns",
            value: String(overdueReturns.count),
            subtitle: "Slips nearing or past due return need review.",
            tone: "warning",
          },
          openPackingSlips: {
            label: "Open packing slips",
            value: String(openPackingSlips.count),
            subtitle: "Issued slips still active across warehouse and set.",
            tone: "warning",
          },
          activeIncidents: {
            label: "Active incidents",
            value: String(activeIncidents.count),
            subtitle: "Open issues with pending follow-up or missing estimates.",
            tone: "critical",
          },
          maintenanceWatch: {
            label: "Maintenance watch",
            value: String(maintenanceWatch.count),
            subtitle: "Assets flagged for bench review or spare-part follow-up.",
            tone: "success",
          },
        },
        recentMovements: recentMovements.map((row) => ({
          asset: row.asset,
          code: row.code,
          from: row.from_location,
          to: row.to_location,
          actor: row.actor,
          timestamp: deps.formatTimelineTimestamp(row.event_timestamp),
        })),
      };
    },

    getAssetDuplicateAudit(query: AssetWorkspaceQuery = {}): AssetDuplicateAuditPreview {
      return buildAssetDuplicateAuditPreview(db, query.workspaceId);
    },

    getAssets(query: AssetListQuery = deps.defaultAssetListQuery): AssetListRow[] {
      if (query.scopeProjectId) {
        repairAssetCurrentStateFromActiveAssignments(db);
      }

      const whereClauses = ["assets.is_active = 1"];
      const params: Array<string> = [];

      if (query.workspaceId) {
        whereClauses.push("assets.workspace_id = ?");
        params.push(query.workspaceId);
      }

      if (query.scopeProjectId) {
        whereClauses.push("asset_current_state.current_project_id = ?");
        params.push(query.scopeProjectId);
      }

      const rows = db
        .prepare(
          `
            SELECT
              assets.id,
              assets.name,
              COALESCE(legacy_rentman_items.legacy_code, assets.internal_code) AS code,
              CASE
                WHEN lower(asset_categories.name) LIKE 'remote category%' THEN 'Categoría pendiente'
                ELSE asset_categories.name
              END AS category,
              asset_current_state.available_quantity AS quantity,
              asset_current_state.total_quantity,
              asset_current_state.assigned_quantity,
              asset_current_state.checked_out_quantity,
              COALESCE(legacy_rentman_asset_links.import_strategy, 'single') AS tracking,
              asset_current_state.operational_status,
              asset_current_state.custody_status,
              asset_current_state.condition_status,
              COALESCE(locations.name, '—') AS location,
              asset_current_state.current_project_id AS project_id,
              COALESCE(projects.name, '—') AS project,
              asset_current_state.project_unit_id AS project_unit_id,
              COALESCE(project_units.name, '—') AS project_unit,
              asset_current_state.current_department_id AS current_department_id,
              COALESCE(departments.name, '—') AS current_department,
              COALESCE(users.full_name, '—') AS responsible,
              COALESCE(legacy_rentman_items.serial_number, assets.serial_number, '—') AS serial_number,
              COALESCE(legacy_rentman_items.qr_code_value, assets.qr_code_value, '—') AS qr_code_value,
              COALESCE(legacy_rentman_items.warehouse_slot, '—') AS warehouse_slot,
              COALESCE(legacy_rentman_items.folder_path, '—') AS folder_path,
              COALESCE(assets.notes, '') AS notes,
              CASE legacy_rentman_items.has_accessories
                WHEN 1 THEN 'Yes'
                WHEN 0 THEN 'No'
                ELSE 'Unknown'
              END AS has_accessories,
              COALESCE(legacy_rentman_imports.source_label, 'Operational registry') AS source_label,
              assets.purchase_price,
              assets.additional_costs,
              assets.current_book_value,
              assets.replacement_value,
              assets.created_at,
              assets.updated_at,
              (
                SELECT COUNT(*)
                FROM incidents
                WHERE incidents.asset_id = assets.id
                  AND incidents.status IN ('Open', 'In review')
              ) AS incidents_open
            FROM assets
            JOIN asset_categories ON asset_categories.id = assets.category_id
            JOIN asset_current_state ON asset_current_state.asset_id = assets.id
            LEFT JOIN legacy_rentman_asset_links ON legacy_rentman_asset_links.asset_id = assets.id
            LEFT JOIN legacy_rentman_items ON legacy_rentman_items.id = legacy_rentman_asset_links.legacy_item_id
            LEFT JOIN legacy_rentman_imports ON legacy_rentman_imports.id = legacy_rentman_items.import_id
            LEFT JOIN locations ON locations.id = asset_current_state.current_location_id
            LEFT JOIN projects ON projects.id = asset_current_state.current_project_id
            LEFT JOIN project_units ON project_units.id = asset_current_state.project_unit_id
            LEFT JOIN departments ON departments.id = asset_current_state.current_department_id
            LEFT JOIN users ON users.id = asset_current_state.current_responsible_user_id
            WHERE ${whereClauses.join(" AND ")}
          `,
        )
        .all(...params) as Array<{
        id: string;
        name: string;
        code: string;
        category: string;
        quantity: number;
        total_quantity: number;
        assigned_quantity: number;
        checked_out_quantity: number;
        tracking: string;
        operational_status: string;
        custody_status: string;
        condition_status: string;
        location: string;
        project_id: string | null;
        project: string;
        project_unit_id: string | null;
        project_unit: string;
        current_department_id: string | null;
        current_department: string;
        responsible: string;
        serial_number: string;
        qr_code_value: string;
        warehouse_slot: string;
        folder_path: string;
        notes: string;
        has_accessories: string;
        source_label: string;
        purchase_price: number | null;
        additional_costs: number | null;
        current_book_value: number | null;
        replacement_value: number | null;
        created_at: string | null;
        updated_at: string | null;
        incidents_open: number;
      }>;

      const mappedRows = rows
        .map((row) => ({
          id: row.id,
          name: row.name,
          code: row.code,
          category: row.category,
          quantity: row.quantity,
          totalQuantity: row.total_quantity,
          assignedQuantity: row.assigned_quantity,
          checkedOutQuantity: row.checked_out_quantity,
          tracking: deps.mapTrackingLabel(row.tracking),
          status: deps.mapAssetStatus(
            row.operational_status,
            row.custody_status,
            row.quantity,
            row.assigned_quantity,
            row.checked_out_quantity,
          ),
          condition: row.condition_status,
          custody: row.custody_status,
          location: row.location,
          projectId: row.project_id,
          project: row.project,
          projectUnitId: row.project_unit_id,
          projectUnit: row.project_unit,
          currentDepartmentId: row.current_department_id,
          currentDepartment: row.current_department,
          responsible: row.responsible,
          serialNumber: row.serial_number,
          qrCode: row.qr_code_value,
          warehouseSlot: row.warehouse_slot,
          folderPath: row.folder_path,
          notes: row.notes,
          hasAccessories: row.has_accessories,
          source: row.source_label,
          purchasePrice: deps.formatCurrency(row.purchase_price),
          additionalCosts: deps.formatCurrency(row.additional_costs),
          currentBookValue: deps.formatCurrency(row.current_book_value),
          replacementValue: deps.formatCurrency(row.replacement_value),
          incidentsOpen: row.incidents_open,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        }))
;

      // Loaded for every candidate row, because the search below reads them: a
      // pending mark has to be findable, which is the whole reason it stopped
      // living in a note.
      const pendingByAssetId = loadOpenPendingFields(db, mappedRows.map((row) => row.id));
      const missingPartsByAssetId = loadOpenMissingParts(db, mappedRows.map((row) => row.id));

      const scopedRows = mappedRows.filter((row) =>
        deps.matchesSearch(query.search, [
          row.name,
          row.code,
          row.category,
          row.location,
          row.project,
          row.projectUnit,
          row.currentDepartment,
          row.responsible,
          row.serialNumber,
          row.qrCode,
          row.notes,
          ...(pendingByAssetId.get(row.id) ?? []).flatMap((pending) => [pending.field, pending.note]),
          ...(missingPartsByAssetId.get(row.id) ?? []).flatMap((missing) => [missing.part, missing.note]),
        ]),
      );

      const kitMembershipsByAssetId = loadActiveKitMemberships(
        db,
        scopedRows.map((row) => row.id),
      );

      return deps.sortRows(
        scopedRows,
        deps.resolveAssetComparator(query.sortBy ?? deps.defaultAssetListQuery.sortBy, query.sortDirection ?? deps.defaultAssetListQuery.sortDirection),
      ).map(({ createdAt: _createdAt, updatedAt: _updatedAt, ...row }) => {
        const memberships = kitMembershipsByAssetId.get(row.id) ?? [];
        return {
          ...row,
          linkedKitCount: memberships.length,
          linkedKitCodes: memberships.map((membership) => membership.kit_code),
          linkedKitNames: memberships.map((membership) => membership.kit_name),
          pendingFields: (pendingByAssetId.get(row.id) ?? []).map((pending) => pending.field),
          missingParts: (missingPartsByAssetId.get(row.id) ?? []).map((missing) => missing.part),
          lockedKitCount: memberships.filter((membership) => membership.kit_kind !== "case").length,
          lockedKitCodes: memberships
            .filter((membership) => membership.kit_kind !== "case")
            .map((membership) => membership.kit_code),
        };
      });
    },

    getAssetDetail(assetId: string): AssetDetailSnapshot {
      const asset = db
        .prepare(
          `
            SELECT
              assets.id,
              assets.name,
              COALESCE(legacy_rentman_items.legacy_code, assets.internal_code) AS code,
              assets.internal_code,
              assets.category_id,
              CASE
                WHEN lower(COALESCE(asset_categories.name, '')) LIKE 'remote category%' THEN 'Categoría pendiente'
                ELSE COALESCE(asset_categories.name, '—')
              END AS category_name,
              assets.brand,
              assets.model,
              assets.serial_number,
              assets.description,
              assets.replacement_value,
              assets.purchase_price,
              assets.additional_costs,
              assets.current_book_value,
              assets.default_location_id,
              assets.notes,
              assets.ownership_type,
              assets.rental_supplier,
              assets.rental_return_due,
              assets.is_active,
              asset_current_state.condition_status,
              asset_current_state.custody_status,
              asset_current_state.operational_status,
              asset_current_state.available_quantity AS quantity,
              asset_current_state.total_quantity,
              asset_current_state.assigned_quantity,
              asset_current_state.checked_out_quantity,
              COALESCE(legacy_rentman_asset_links.import_strategy, 'single') AS tracking,
              COALESCE(locations.name, '—') AS location,
              COALESCE(projects.name, '—') AS project,
              COALESCE(users.full_name, '—') AS responsible,
              COALESCE(legacy_rentman_imports.source_label, 'Operational registry') AS source_label,
              COALESCE(legacy_rentman_items.qr_code_value, assets.qr_code_value, '—') AS qr_code_value,
              COALESCE(legacy_rentman_items.warehouse_slot, '—') AS warehouse_slot,
              COALESCE(legacy_rentman_items.folder_path, '—') AS folder_path,
              CASE legacy_rentman_items.has_accessories
                WHEN 1 THEN 'Yes'
                WHEN 0 THEN 'No'
                ELSE 'Unknown'
              END AS has_accessories
            FROM assets
            JOIN asset_current_state ON asset_current_state.asset_id = assets.id
            LEFT JOIN asset_categories ON asset_categories.id = assets.category_id
            LEFT JOIN legacy_rentman_asset_links ON legacy_rentman_asset_links.asset_id = assets.id
            LEFT JOIN legacy_rentman_items ON legacy_rentman_items.id = legacy_rentman_asset_links.legacy_item_id
            LEFT JOIN legacy_rentman_imports ON legacy_rentman_imports.id = legacy_rentman_items.import_id
            LEFT JOIN locations ON locations.id = asset_current_state.current_location_id
            LEFT JOIN projects ON projects.id = asset_current_state.current_project_id
            LEFT JOIN users ON users.id = asset_current_state.current_responsible_user_id
            WHERE assets.id = ?
            LIMIT 1
          `,
        )
        .get(assetId) as
        | {
            id: string;
            name: string;
            code: string;
            internal_code: string;
            category_id: string;
            category_name: string;
            brand: string | null;
            model: string | null;
            serial_number: string | null;
            description: string | null;
            replacement_value: number | null;
            purchase_price: number | null;
            additional_costs: number | null;
            current_book_value: number | null;
            default_location_id: string | null;
            notes: string | null;
            ownership_type: string | null;
            rental_supplier: string | null;
            rental_return_due: string | null;
            is_active: number;
            condition_status: string;
            custody_status: string;
            operational_status: string;
            quantity: number;
            total_quantity: number;
            assigned_quantity: number;
            checked_out_quantity: number;
            tracking: string;
            location: string;
            project: string;
            responsible: string;
            source_label: string;
            qr_code_value: string;
            warehouse_slot: string;
            folder_path: string;
            has_accessories: string;
          }
        | undefined;

      if (!asset) {
        return {
          asset: null,
          legacy: null,
          timeline: [],
          linkedIncidents: [],
          editor: null,
          scannableCodes: [],
          files: [],
        };
      }

      // asset_state_repaired rows are startup self-heal bookkeeping, not user
      // operations — keep them out of the user-facing Cronología.
      const timelineRows = db
        .prepare(
          `
            SELECT event_type, event_timestamp, notes
            FROM asset_events
            WHERE asset_id = ?
              AND event_type <> 'asset_state_repaired'
            ORDER BY event_timestamp DESC
            LIMIT 6
          `,
        )
        .all(assetId) as Array<{
        event_type: string;
        event_timestamp: string;
        notes: string | null;
      }>;

      const linkedIncidents = db
        .prepare(
          `
            SELECT
              incidents.id,
              title,
              COALESCE(projects.name, '—') AS project,
              cost_estimate,
              severity
            FROM incidents
            LEFT JOIN projects ON projects.id = incidents.project_id
            WHERE asset_id = ?
            ORDER BY reported_at DESC
            LIMIT 3
          `,
        )
        .all(assetId) as Array<{
        id: string;
        title: string;
        project: string;
        cost_estimate: number | null;
        severity: string;
      }>;

      const scannableCodes = db
        .prepare(
          `
            SELECT id, symbology, code_value, is_primary
            FROM scannable_codes
            WHERE entity_type = 'asset'
              AND entity_id = ?
            ORDER BY is_primary DESC, created_at ASC
          `,
        )
        .all(assetId) as Array<{
        id: string;
        symbology: string;
        code_value: string;
        is_primary: number;
      }>;

      const files = db
        .prepare(
          `
            SELECT
              id,
              file_type,
              original_name,
              mime_type,
              byte_size,
              status,
              created_at,
              storage_path
            FROM asset_files
            WHERE asset_id = ?
              AND deleted_at IS NULL
            ORDER BY created_at DESC
          `,
        )
        .all(assetId) as Array<{
        id: string;
        file_type: string | null;
        original_name: string | null;
        mime_type: string | null;
        byte_size: number | null;
        status: string | null;
        created_at: string;
        storage_path: string | null;
      }>;

      const primaryCodeValue = scannableCodes.find((row) => row.is_primary)?.code_value ?? asset.qr_code_value;
      const kitMemberships = loadActiveKitMemberships(db, [assetId]).get(assetId) ?? [];

      const timeline: AssetTimelineItem[] = timelineRows.map((row) => ({
        timestamp: deps.formatTimelineTimestamp(row.event_timestamp),
        title: deps.mapEventTitle(row.event_type),
        body: row.notes ?? "Operational event recorded in the asset timeline.",
      }));

      const incidentRows: AssetLinkedIncidentRow[] = linkedIncidents.map((row) => ({
        id: row.id,
        title: row.title,
        project: row.project,
        costEstimate: deps.formatCurrency(row.cost_estimate),
        severity: row.severity,
      }));

      return {
        asset: {
          id: asset.id,
          name: asset.name,
          code: asset.code,
          status: deps.mapAssetStatus(
            asset.operational_status,
            asset.custody_status,
            asset.quantity,
            asset.assigned_quantity,
            asset.checked_out_quantity,
          ),
          quantity: asset.quantity,
          totalQuantity: asset.total_quantity,
          assignedQuantity: asset.assigned_quantity,
          checkedOutQuantity: asset.checked_out_quantity,
          tracking: deps.mapTrackingLabel(asset.tracking),
          location: asset.location,
          project: asset.project,
          responsible: asset.responsible,
          purchasePrice: deps.formatCurrency(asset.purchase_price),
          additionalCosts: deps.formatCurrency(asset.additional_costs),
          currentBookValue: deps.formatCurrency(asset.current_book_value),
          replacementValue: deps.formatCurrency(asset.replacement_value),
          insuredValue: deps.formatCurrency(asset.current_book_value ?? asset.replacement_value ?? ((asset.purchase_price ?? 0) + (asset.additional_costs ?? 0) || null)),
          condition: asset.condition_status,
          custody: asset.custody_status,
          linkedKitCount: kitMemberships.length,
          linkedKitCodes: kitMemberships.map((membership) => membership.kit_code),
          linkedKitNames: kitMemberships.map((membership) => membership.kit_name),
          pendingFields: (loadOpenPendingFields(db, [assetId]).get(assetId) ?? []).map((pending) => pending.field),
          missingParts: (loadOpenMissingParts(db, [assetId]).get(assetId) ?? []).map((missing) => ({
            part: missing.part,
            note: missing.note,
          })),
          lockedKitCount: kitMemberships.filter((membership) => membership.kit_kind !== "case").length,
          lockedKitCodes: kitMemberships
            .filter((membership) => membership.kit_kind !== "case")
            .map((membership) => membership.kit_code),
        },
        legacy: {
          source: asset.source_label,
          legacyCode: asset.code || "—",
          qrCode: asset.qr_code_value,
          warehouseSlot: asset.warehouse_slot,
          folderPath: asset.folder_path,
          hasAccessories: asset.has_accessories,
        },
        timeline,
        linkedIncidents: incidentRows,
        editor: {
          id: asset.id,
          name: asset.name,
          internalCode: asset.internal_code,
          categoryId: asset.category_id,
          brand: asset.brand ?? "",
          model: asset.model ?? "",
          serialNumber: asset.serial_number ?? "",
          description: asset.description ?? "",
          defaultLocationId: asset.default_location_id,
          conditionStatus: asset.condition_status,
          notes: asset.notes ?? "",
          purchasePrice: asset.purchase_price,
          additionalCosts: asset.additional_costs,
          replacementValue: asset.replacement_value,
          currentBookValue: asset.current_book_value,
          ownershipType: asset.ownership_type ?? "owned",
          rentalSupplier: asset.rental_supplier ?? "",
          rentalReturnDue: asset.rental_return_due ?? "",
          pendingFields: (loadOpenPendingFields(db, [assetId]).get(assetId) ?? []).map((pending) => pending.field),
          missingParts: (loadOpenMissingParts(db, [assetId]).get(assetId) ?? []).map((missing) => ({
            part: missing.part,
            note: missing.note,
          })),
          isActive: Boolean(asset.is_active),
          qrCodeValue: asset.qr_code_value === "—" ? "" : asset.qr_code_value,
          primaryCodeValue: primaryCodeValue ?? "",
        },
        scannableCodes: scannableCodes.map((row) => ({
          id: row.id,
          symbology: row.symbology,
          codeValue: row.code_value,
          isPrimary: Boolean(row.is_primary),
        })),
        files: files.map((row) => {
          const safeStoragePath = resolveStoredPath(row.storage_path);
          const isMissing =
            row.status !== "deleted" && row.storage_path ? !safeStoragePath || !fs.existsSync(safeStoragePath) : row.status === "missing";
          const mimeType = row.mime_type?.trim() || "application/octet-stream";
          const status = (isMissing ? "missing" : row.status?.trim() || "available") as "available" | "missing" | "deleted";
          const canInlinePreview =
            status === "available" &&
            safeStoragePath &&
            fs.existsSync(safeStoragePath) &&
            mimeType.startsWith("image/") &&
            (row.byte_size ?? 0) <= maxInlinePreviewBytes;
          const previewDataUrl = canInlinePreview
            ? `data:${mimeType};base64,${fs.readFileSync(safeStoragePath).toString("base64")}`
            : null;

          return {
            id: row.id,
            fileType: row.file_type?.trim() || "file",
            originalName: row.original_name?.trim() || "Attached file",
            mimeType,
            byteSize: row.byte_size ?? 0,
            status,
            createdAt: row.created_at,
            isPreviewable: mimeType.startsWith("image/") || mimeType === "application/pdf",
            previewDataUrl,
          };
        }),
      };
    },

    getAssetAvailability(input?: { assetId?: string | null; query?: string | null; rangeStart?: string | null; rangeEnd?: string | null; limit?: number }) {
      const rangeStart = deps.toIsoDate(input?.rangeStart);
      const rangeEnd = deps.toIsoDate(input?.rangeEnd ?? deps.addDays(rangeStart, 30));
      const rows = service
        .getAssets({
          scopeProjectId: null,
          search: input?.assetId ? undefined : input?.query ?? "",
          sortBy: "name",
          sortDirection: "asc",
        })
        .filter((row) => !input?.assetId || row.id === input.assetId)
        .slice(0, input?.limit ?? 8);

      return rows.map((row) => {
        const reservations = db
          .prepare(
            `
              SELECT COALESCE(SUM(COALESCE(quantity, 1)), 0) AS count
              FROM asset_assignments
              WHERE asset_id = ?
                AND returned_at IS NULL
                AND assignment_status IN ('reserved', 'assigned', 'checked_out')
                AND (
                  expected_return_at IS NULL
                  OR expected_return_at >= ?
                )
                AND created_at <= ?
            `,
          )
          .get(row.id, rangeStart, `${rangeEnd}T23:59:59.000Z`) as CountRow;

        return {
          id: row.id,
          code: row.code,
          name: row.name,
          status: row.status,
          location: row.location,
          project: row.project,
          projectUnit: row.projectUnit,
          reservationsInWindow: reservations.count,
          availableNow: row.quantity > 0,
          availableQuantity: row.quantity,
          rangeStart,
          rangeEnd,
        };
      });
    },

    getAssetLocation(assetId: string) {
      const detail = service.getAssetDetail(assetId);

      if (!detail.asset) {
        return { asset: null };
      }

      return {
        asset: {
          id: detail.asset.id,
          name: detail.asset.name,
          code: detail.asset.code,
          location: detail.asset.location,
          project: detail.asset.project,
          responsible: detail.asset.responsible,
          status: detail.asset.status,
          custody: detail.asset.custody,
        },
      };
    },

    getAssetMovements(assetId: string, limit = 8) {
      const rows = db
        .prepare(
          `
            SELECT
              asset_events.id,
              asset_events.event_type,
              asset_events.event_timestamp,
              COALESCE(users.full_name, '—') AS performed_by,
              COALESCE(projects.name, '—') AS project_name,
              COALESCE(from_locations.name, '—') AS from_location,
              COALESCE(to_locations.name, '—') AS to_location,
              COALESCE(asset_events.notes, '') AS notes
            FROM asset_events
            LEFT JOIN users ON users.id = asset_events.performed_by_user_id
            LEFT JOIN projects ON projects.id = asset_events.project_id
            LEFT JOIN locations AS from_locations ON from_locations.id = asset_events.from_location_id
            LEFT JOIN locations AS to_locations ON to_locations.id = asset_events.to_location_id
            WHERE asset_events.asset_id = ?
            ORDER BY asset_events.event_timestamp DESC
            LIMIT ?
          `,
        )
        .all(assetId, limit) as Array<{
        id: string;
        event_type: string;
        event_timestamp: string;
        performed_by: string;
        project_name: string;
        from_location: string;
        to_location: string;
        notes: string;
      }>;

      return rows.map((row) => ({
        id: row.id,
        type: row.event_type,
        title: deps.mapEventTitle(row.event_type),
        timestamp: deps.formatTimelineTimestamp(row.event_timestamp),
        performedBy: row.performed_by,
        project: row.project_name,
        fromLocation: row.from_location,
        toLocation: row.to_location,
        notes: row.notes,
      }));
    },

    getAssetReservations(input?: { assetId?: string | null; query?: string | null; rangeStart?: string | null; rangeEnd?: string | null; limit?: number }) {
      const rangeStart = deps.toIsoDate(input?.rangeStart);
      const rangeEnd = deps.toIsoDate(input?.rangeEnd ?? deps.addDays(rangeStart, 30));
      const clauses = [
        "asset_assignments.returned_at IS NULL",
        "asset_assignments.assignment_status IN ('reserved', 'assigned', 'checked_out')",
        "COALESCE(asset_assignments.expected_return_at, '9999-12-31T23:59:59.000Z') >= ?",
        "asset_assignments.created_at <= ?",
      ];
      const params: Array<string | number | null> = [rangeStart, `${rangeEnd}T23:59:59.000Z`];

      if (input?.assetId) {
        clauses.push("assets.id = ?");
        params.push(input.assetId);
      }

      const rows = db
        .prepare(
          `
            SELECT
              asset_assignments.id,
              assets.id AS asset_id,
              assets.name AS asset_name,
              COALESCE(legacy_rentman_items.legacy_code, assets.internal_code) AS asset_code,
              COALESCE(asset_assignments.quantity, 1) AS quantity,
              COALESCE(projects.name, '—') AS project_name,
              COALESCE(users.full_name, '—') AS assigned_to,
              asset_assignments.assignment_status,
              asset_assignments.checked_out_at,
              asset_assignments.expected_return_at,
              asset_assignments.returned_at
            FROM asset_assignments
            JOIN assets ON assets.id = asset_assignments.asset_id
            LEFT JOIN legacy_rentman_asset_links ON legacy_rentman_asset_links.asset_id = assets.id
            LEFT JOIN legacy_rentman_items ON legacy_rentman_items.id = legacy_rentman_asset_links.legacy_item_id
            LEFT JOIN projects ON projects.id = asset_assignments.project_id
            LEFT JOIN users ON users.id = asset_assignments.assigned_to_user_id
            WHERE ${clauses.join(" AND ")}
            ORDER BY COALESCE(asset_assignments.expected_return_at, asset_assignments.created_at) ASC
            LIMIT ?
          `,
        )
        .all(...params, input?.limit ?? 10) as Array<{
        id: string;
        asset_id: string;
        asset_name: string;
        asset_code: string;
        quantity: number;
        project_name: string;
        assigned_to: string;
        assignment_status: string;
        checked_out_at: string | null;
        expected_return_at: string | null;
        returned_at: string | null;
      }>;

      return rows
        .filter((row) =>
          deps.matchesSearch(input?.query ?? "", [row.asset_name, row.asset_code, row.project_name, row.assigned_to, row.assignment_status]),
        )
        .map((row) => ({
          id: row.id,
          assetId: row.asset_id,
          asset: row.asset_name,
          code: row.asset_code,
          quantity: row.quantity,
          project: row.project_name,
          assignedTo: row.assigned_to,
          status: row.assignment_status,
          checkedOutAt: row.checked_out_at ? deps.formatTimelineTimestamp(row.checked_out_at) : "Not checked out",
          expectedReturnAt: row.expected_return_at ? deps.formatTimelineTimestamp(row.expected_return_at) : "Open-ended",
          returnedAt: row.returned_at ? deps.formatTimelineTimestamp(row.returned_at) : "Pending return",
        }));
    },

    getKitContents(input?: { kitId?: string | null; query?: string | null; limit?: number }) {
      const rows = db
        .prepare(
          `
            SELECT
              kits.id AS kit_id,
              kits.code AS kit_code,
              kits.name AS kit_name,
              kits.kind AS kit_kind,
              COALESCE(kits.description, '') AS kit_description,
              assets.id AS asset_id,
              assets.name AS asset_name,
              COALESCE(legacy_rentman_items.legacy_code, assets.internal_code) AS asset_code
            FROM kits
            LEFT JOIN kit_assets ON kit_assets.kit_id = kits.id
            LEFT JOIN assets ON assets.id = kit_assets.asset_id
            LEFT JOIN legacy_rentman_asset_links ON legacy_rentman_asset_links.asset_id = assets.id
            LEFT JOIN legacy_rentman_items ON legacy_rentman_items.id = legacy_rentman_asset_links.legacy_item_id
            WHERE kits.is_active = 1
              AND (? IS NULL OR kits.id = ?)
            ORDER BY kits.name, assets.name
          `,
        )
        .all(input?.kitId ?? null, input?.kitId ?? null) as Array<{
        kit_id: string;
        kit_code: string;
        kit_name: string;
        kit_kind: string;
        kit_description: string;
        asset_id: string | null;
        asset_name: string | null;
        asset_code: string | null;
      }>;

      const byKit = new Map<
        string,
        {
          id: string;
          code: string;
          name: string;
          description: string;
          assets: Array<{ id: string; name: string; code: string }>;
        }
      >();

      rows.forEach((row) => {
        const current =
          byKit.get(row.kit_id) ??
          {
            id: row.kit_id,
            code: row.kit_code,
            name: row.kit_name,
            description: row.kit_description,
            assets: [],
          };

        if (!byKit.has(row.kit_id)) {
          byKit.set(row.kit_id, current);
        }

        if (row.asset_id && row.asset_name && row.asset_code) {
          current.assets.push({
            id: row.asset_id,
            name: row.asset_name,
            code: row.asset_code,
          });
        }
      });

      return Array.from(byKit.values())
        .filter((row) => deps.matchesSearch(input?.query ?? "", [row.code, row.name, row.description, ...row.assets.map((asset) => asset.name)]))
        .slice(0, input?.limit ?? 6);
    },
  };

  return service;
};
