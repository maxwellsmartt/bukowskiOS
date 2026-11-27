import { Fragment, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { AlertTriangle, Boxes, ChevronDown, ChevronUp, ClipboardList, ExternalLink, FileUp, GitCompareArrows, Import, MoveRight, OctagonX, Plus, ShieldCheck, Siren, SquarePen, Trash2, X } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

import type {
  AssetDuplicateAuditGroup,
  AssetDuplicateAuditPreview,
  AssetListQuery,
  AssetListRow,
  AssetSortField,
  CatalogAssetOptionRow,
  CatalogKitRow,
} from "@contracts";
import { useToast } from "@app/providers/ToastProvider";
import { useWorkspace } from "@app/providers/WorkspaceProvider";
import { useCompareTray } from "@app/providers/CompareTrayContext";
import { PackingSlipBuilderPanel, type PackingSlipBuilderDraft } from "@features/packing/PackingSlipBuilderPanel";
import { createPackingSlip, usePackingList } from "@features/packing/usePackingData";
import { createCatalogEntity, updateCatalogEntity, useCatalogData } from "@features/projects/useProjectsData";
import { DataTable, type DataTableRowAction } from "@shared/components/DataTable";
import { GuidedEmptyState } from "@shared/components/GuidedEmptyState";
import { ListSortMenuButton, ListToolbar } from "@shared/components/ListToolbar";
import { ResizableSideRailLayout } from "@shared/components/ResizableSideRailLayout";
import { SectionHeader } from "@shared/components/SectionHeader";
import { InventoryResetDialog } from "./InventoryResetDialog";
import { StatusBadge } from "@shared/components/StatusBadge";
import { SurfaceCard } from "@shared/components/SurfaceCard";
import { TableSkeleton } from "@shared/components/TableSkeleton";
import { useShellContext } from "@shared/hooks/useShellContext";
import { useConfirmDialog } from "@shared/hooks/useConfirmDialog";
import { type ListSortOption, useListControls } from "@shared/hooks/useListControls";
import {
  resolveAssetAvailability,
  resolveAssetPackingAvailability,
  translateAssetAvailabilityLabel,
  translateAssetAvailabilityReason,
} from "@shared/lib/assetAvailability";
import { formatAssetStockInline } from "@shared/lib/assetQuantityPresentation";
import { presentAssetCondition, presentAssetStatus } from "@shared/lib/assetStatusPresentation";
import { cleanDisplay } from "@shared/lib/displayValue";
import { copyToClipboard } from "@shared/lib/clipboard";
import { getUserFacingErrorMessage } from "@shared/lib/errors";
import { uiPreferenceKeys, writePreference } from "@shared/lib/preferences";

import { AssetAssignMovePanel, type AssetAssignMoveFormValue } from "./AssetAssignMovePanel";
import { AssignToKitPanel, type AssignToKitFormValue } from "./AssignToKitPanel";
import { mergeKitAssetSelections } from "./kitMergeSelection";
import { findAssetImportGuards, isMissingValuePlaceholder, type AssetImportGuard } from "@shared/lib/assetImportGuards";
import { notifyWorkspaceDataChanged } from "@shared/hooks/useWorkspaceDataRefresh";
import { ModalShell } from "@shared/components/ModalShell";

import { AssetEditorPanel, type AssetEditorDraft } from "./AssetEditorPanel";
import {
  archiveAsset,
  archiveAssets,
  applyAssetDuplicateAudit,
  assignMoveAssets,
  createAsset,
  getAssetDuplicateAudit,
  openAssetFile,
  reconcileAssetQuantities,
  updateAsset,
  uploadAssetImages,
  useAssetDetail,
  useAssetsList,
  useAssetsOverview,
} from "./useAssetsData";

type AssetsPageProps = {
  projectId?: string | null;
  projectName?: string | null;
};

type AssetsRouteState = {
  assignProjectId?: string;
  assignProjectName?: string;
};

/**
 * Sort options for the asset list. `label` here is an i18n key —
 * `ListToolbar` and any consumer renders it through `t()` so the
 * displayed string follows the user's language setting.
 */
const assetSortOptions: Array<ListSortOption<AssetSortField>> = [
  { value: "name", label: "assets.sort.name", columnKey: "asset" },
  { value: "code", label: "assets.sort.code" },
  { value: "category", label: "assets.sort.category", columnKey: "category" },
  { value: "status", label: "assets.sort.status", columnKey: "status" },
  { value: "condition", label: "assets.sort.condition", columnKey: "condition" },
  { value: "location", label: "assets.sort.location", columnKey: "location" },
  { value: "project", label: "assets.sort.project", columnKey: "project" },
  { value: "projectUnit", label: "assets.sort.projectUnit", columnKey: "projectUnit" },
  { value: "responsible", label: "assets.sort.responsible", columnKey: "responsible" },
  { value: "serialNumber", label: "assets.sort.serialNumber", columnKey: "serialNumber" },
  { value: "qrCode", label: "assets.sort.qrCode", columnKey: "qrCode" },
  { value: "incidentsOpen", label: "assets.sort.incidentsOpen", columnKey: "incidents" },
  { value: "updatedAt", label: "assets.sort.updatedAt" },
  { value: "createdAt", label: "assets.sort.createdAt" },
];

const getActivePackingPreferenceKey = (targetProjectId?: string | null) =>
  targetProjectId ? `${uiPreferenceKeys.activePackingSlipId}:${targetProjectId}` : uiPreferenceKeys.activePackingSlipId;

// Curated default: the columns that actually drive a decision. The rest (serial,
// tracking, custody, warehouse, costs, etc.) stay one click away in the column
// manager instead of cluttering the table with mostly-constant noise.
const assetDefaultColumnKeys = ["asset", "kit", "category", "quantity", "location", "project", "status"];
const projectAssetDefaultColumnKeys = ["asset", "projectUnit", "currentDepartment", "quantity", "responsible", "status", "condition", "incidents"];
const allProjectDepartmentsTab = "__all__";
const unassignedProjectDepartmentTab = "__unassigned__";

const formatAssetKitMembership = (asset: Pick<AssetListRow, "linkedKitCodes" | "linkedKitNames">) => {
  const kitNames = asset.linkedKitNames.filter(Boolean);
  const kitCodes = asset.linkedKitCodes.filter(Boolean);

  return kitNames.length ? kitNames.join(" · ") : kitCodes.join(" · ");
};

const normalizeCsvHeader = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
const normalizeCsvLookup = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
const allowedCsvConditions = new Set(["Good", "Review", "Damaged"]);

const isDuplicateAuditGroupReview = (group: AssetDuplicateAuditGroup) =>
  group.strategy === "review" || group.blockers.length > 0;

const parseCsvText = (text: string) => {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    const nextCharacter = text[index + 1];

    if (character === "\"" && inQuotes && nextCharacter === "\"") {
      value += "\"";
      index += 1;
      continue;
    }

    if (character === "\"") {
      inQuotes = !inQuotes;
      continue;
    }

    if (character === "," && !inQuotes) {
      row.push(value.trim());
      value = "";
      continue;
    }

    if ((character === "\n" || character === "\r") && !inQuotes) {
      if (character === "\r" && nextCharacter === "\n") {
        index += 1;
      }
      row.push(value.trim());
      if (row.some(Boolean)) {
        rows.push(row);
      }
      row = [];
      value = "";
      continue;
    }

    value += character;
  }

  if (inQuotes) {
    throw new Error("The CSV contains an unterminated quoted value.");
  }

  row.push(value.trim());
  if (row.some(Boolean)) {
    rows.push(row);
  }

  return rows;
};

const resolveCsvValue = (row: Record<string, string>, keys: string[]) => {
  for (const key of keys) {
    const value = row[normalizeCsvHeader(key)]?.trim();
    if (value) {
      return value;
    }
  }

  return "";
};

const hasCsvColumn = (headers: string[], keys: string[]) => keys.some((key) => headers.includes(normalizeCsvHeader(key)));

const parseCsvQuantity = (value: string, rowNumber: number) => {
  if (!value) {
    return 1;
  }

  const parsed = Number.parseInt(value.replace(/[,\s]/g, ""), 10);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new Error(`Row ${rowNumber}: quantity must be a whole number.`);
  }

  return parsed;
};

const parseCsvMoney = (value: string, rowNumber: number, label: string) => {
  if (!value) {
    return undefined;
  }

  const parsed = Number(value.replace(/[$,\s]/g, ""));
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`Row ${rowNumber}: ${label} must be a valid amount.`);
  }

  return parsed;
};

const parseEditableCsvQuantity = (value: string, rowIssues: string[]) => {
  if (!value) {
    return 1;
  }

  try {
    return parseCsvQuantity(value, 0);
  } catch {
    rowIssues.push("Quantity could not be read. Set a whole number before importing.");
    return 0;
  }
};

const parseEditableCsvMoney = (value: string, label: string, rowIssues: string[]) => {
  if (!value) {
    return undefined;
  }

  try {
    return parseCsvMoney(value, 0, label);
  } catch {
    rowIssues.push(`${label} could not be read and was left blank.`);
    return undefined;
  }
};

const joinCsvNotes = (parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join("\n");
const getErrorMessage = (error: unknown) =>
  getUserFacingErrorMessage(error, typeof error === "string" ? error : String(error));
const isAssetInternalCodeDuplicateError = (error: unknown) =>
  /^Asset code .+ already in use\.$/i.test(getErrorMessage(error));

type AssetCsvDraft = {
  importRowNumber: number;
  name: string;
  internalCode: string;
  categoryId: string;
  defaultLocationId: string | undefined;
  brand: string;
  model: string;
  serialNumber: string;
  description: string;
  conditionStatus: string;
  notes: string;
  purchasePrice: number | undefined;
  additionalCosts: number | undefined;
  replacementValue: number | undefined;
  currentBookValue: number | undefined;
  ownershipType: string;
  qrCodeValue: string;
  totalQuantity: number;
  importWarnings?: string[];
};

type AssetCsvCatalogOption = {
  id: string;
  code: string;
  name: string;
};

type AssetCsvPreview = {
  fileName: string;
  drafts: AssetCsvDraft[];
  existingMatches: Array<{
    assetId: string;
    code: string;
    csvName: string;
    existingName: string;
    existingStock: number;
    csvStock: number;
    category: string;
    location: string;
  }>;
  errors: Array<{
    rowNumber: number;
    message: string;
  }>;
  summary: {
    totalRows: number;
    uniqueCodes: number;
    duplicateRows: number;
    deconflictedRows: number;
    generatedCodes: number;
    existingCodes: number;
    importableCount: number;
    importableStock: number;
    allRowsExist: boolean;
    stockSource: "declaredQuantity" | "mergedRows";
    warnings: string[];
    /**
     * Mistakes the August sheets actually contained, caught before anything is
     * written: a serial dragged down the column, a case number used as a code,
     * rows with no category, a code that is really "no code yet".
     */
    guards: AssetImportGuard[];
  };
};

type AssetCsvImportProgress = {
  status: "running" | "completed" | "failed";
  fileName: string;
  totalRows: number;
  processedRows: number;
  importedRows: number;
  skippedDuplicateRows: number;
  skippedReviewRows: number;
  failedRows: Array<{
    rowNumber: number;
    message: string;
  }>;
};

type AssetCsvValidationIssue = {
  rowNumber: number;
  message: string;
};

const buildAssetCsvDerivedSummary = (preview: AssetCsvPreview, assets: AssetListRow[]) => {
  const existingCodes = new Set(assets.map((asset) => asset.code.trim().toUpperCase()).filter(Boolean));
  const existingSerials = new Set(assets.map((asset) => asset.serialNumber.trim().toUpperCase()).filter((value) => value && value !== "—"));
  const importableDrafts = preview.drafts.filter((draft) => {
    const normalizedCode = draft.internalCode.trim().toUpperCase();
    const normalizedSerial = draft.serialNumber.trim().toUpperCase();

    return (
      !existingCodes.has(normalizedCode) &&
      (!normalizedSerial || !existingSerials.has(normalizedSerial))
    );
  });
  const importableCodeCounts = importableDrafts.reduce<Record<string, number>>((counts, draft) => {
    const normalizedCode = draft.internalCode.trim().toUpperCase();
    if (normalizedCode) {
      counts[normalizedCode] = (counts[normalizedCode] ?? 0) + 1;
    }

    return counts;
  }, {});
  const validationIssues = importableDrafts.reduce<AssetCsvValidationIssue[]>((issues, draft) => {
    const rowNumber = draft.importRowNumber;
    const normalizedCode = draft.internalCode.trim().toUpperCase();

    if (!draft.name.trim()) {
      issues.push({ rowNumber, message: "Asset name is required." });
    }

    if (!normalizedCode) {
      issues.push({ rowNumber, message: "Asset code is required." });
    }

    if (normalizedCode && importableCodeCounts[normalizedCode] > 1) {
      issues.push({ rowNumber, message: "Asset code is repeated in the editable import rows." });
    }

    if (!draft.categoryId) {
      issues.push({ rowNumber, message: "Choose a category." });
    }

    if (!Number.isInteger(draft.totalQuantity) || draft.totalQuantity < 0) {
      issues.push({ rowNumber, message: "Quantity must be a whole number." });
    }

    return issues;
  }, []);
  const advisoryIssues = importableDrafts.flatMap((draft) =>
    (draft.importWarnings ?? []).map((message) => ({
      rowNumber: draft.importRowNumber,
      message,
    })),
  );
  const issueCountByRow = [...validationIssues, ...advisoryIssues].reduce<Record<number, number>>((counts, issue) => {
    counts[issue.rowNumber] = (counts[issue.rowNumber] ?? 0) + 1;
    return counts;
  }, {});
  const blockingIssueCountByRow = validationIssues.reduce<Record<number, number>>((counts, issue) => {
    counts[issue.rowNumber] = (counts[issue.rowNumber] ?? 0) + 1;
    return counts;
  }, {});
  const readyDrafts = importableDrafts.filter((draft) => !blockingIssueCountByRow[draft.importRowNumber]);
  const needsReviewDrafts = importableDrafts.filter((draft) => Boolean(issueCountByRow[draft.importRowNumber]));

  return {
    importableDrafts,
    readyDrafts,
    needsReviewDrafts,
    validationIssues,
    advisoryIssues,
    issueCountByRow,
    blockingIssueCountByRow,
    importableCount: importableDrafts.length,
    existingCount: preview.drafts.length - importableDrafts.length,
    importableStock: importableDrafts.reduce((total, draft) => total + draft.totalQuantity, 0),
    warningCount: preview.summary.warnings.length + advisoryIssues.length,
    canImport: importableDrafts.length > 0 && preview.errors.length === 0 && validationIssues.length === 0,
  };
};

type AssetOperationCartItem = AssetListRow & {
  requestedQuantity: number;
};

const resolveAssignableQuantity = (
  asset: Pick<AssetListRow, "quantity" | "totalQuantity" | "assignedQuantity" | "checkedOutQuantity" | "linkedKitCount">,
) => {
  if (asset.quantity > 0) {
    return asset.quantity;
  }

  if ((asset.linkedKitCount ?? 0) > 0 && asset.checkedOutQuantity <= 0 && asset.totalQuantity > 0) {
    return asset.assignedQuantity > 0 ? asset.assignedQuantity : asset.totalQuantity;
  }

  if (asset.assignedQuantity > 0 && asset.checkedOutQuantity === 0) {
    return asset.assignedQuantity;
  }

  return Math.max(0, asset.quantity);
};

const buildAssetListRowFromCatalogOption = (asset: CatalogAssetOptionRow, kit?: CatalogKitRow): AssetListRow => ({
  id: asset.id,
  name: asset.name,
  code: asset.code,
  category: asset.category,
  quantity: asset.quantity,
  totalQuantity: asset.totalQuantity,
  assignedQuantity: asset.assignedQuantity,
  checkedOutQuantity: asset.checkedOutQuantity,
  tracking: "—",
  status: asset.status,
  condition: asset.operationalStatus,
  custody: asset.custodyStatus,
  location: "—",
  projectId: asset.currentProjectId,
  project: asset.currentProject ?? "—",
  projectUnitId: asset.currentUnitId,
  projectUnit: asset.currentUnit ?? "—",
  currentDepartmentId: asset.currentDepartmentId,
  currentDepartment: asset.currentDepartment ?? "—",
  responsible: asset.currentDepartment ?? "—",
  serialNumber: "—",
  qrCode: "—",
  warehouseSlot: "—",
  folderPath: "—",
  hasAccessories: "—",
  source: "Catálogo",
  purchasePrice: "—",
  additionalCosts: "—",
  currentBookValue: "—",
  replacementValue: "—",
  incidentsOpen: 0,
  linkedKitCount: Math.max(asset.linkedKitCount, kit ? 1 : 0),
  linkedKitCodes: asset.linkedKitCodes.length ? asset.linkedKitCodes : kit ? [kit.code] : [],
  linkedKitNames: asset.linkedKitNames.length ? asset.linkedKitNames : kit ? [kit.name] : [],
  // The group this row was built from only counts as locking when it is a kit;
  // a case groups without taking away individual assignment.
  // The catalog snapshot does not carry pending fields; a row built from it is
  // only ever used for selection, where they are not shown.
  pendingFields: [],
  missingParts: [],
  lockedKitCount: Math.max(asset.lockedKitCount, kit && kit.kind !== "case" ? 1 : 0),
  lockedKitCodes: asset.lockedKitCodes.length ? asset.lockedKitCodes : kit && kit.kind !== "case" ? [kit.code] : [],
});

const clampOperationQuantity = (
  asset: Pick<AssetListRow, "quantity" | "totalQuantity" | "assignedQuantity" | "checkedOutQuantity" | "linkedKitCount">,
  quantity: number | undefined,
) => {
  const maxQuantity = resolveAssignableQuantity(asset);

  if (maxQuantity <= 0) {
    return 0;
  }

  const nextQuantity = Math.trunc(quantity ?? 1);
  return Math.min(maxQuantity, Math.max(1, Number.isFinite(nextQuantity) ? nextQuantity : 1));
};

const buildOperationCartItem = (asset: AssetListRow, quantity?: number): AssetOperationCartItem => ({
  ...asset,
  requestedQuantity: clampOperationQuantity(asset, quantity),
});

type AssetOperationCartProps = {
  items: AssetOperationCartItem[];
  kitLockTooltip?: string | null;
  onAddToCompare: () => void;
  onClear: () => void;
  onCreatePackingSlip: () => void;
  onCreateRma: () => void;
  onDeleteSelected: () => void;
  onOpenAssignMove: () => void | Promise<void>;
  onOpenAssignToKit: () => void;
  onOpenAssetDetail: (assetId: string) => void;
  onOpenProjectReturns?: () => void;
  packingProjectId?: string | null;
  packingSourceKitId?: string | null;
  projectMode?: boolean;
  departmentScopeTooltip?: string | null;
  deleteDisabled?: boolean;
  deleteTooltip?: string | null;
  onQuantityChange: (assetId: string, quantity: number) => void;
  onReleaseAssignedAssets?: () => void;
  onRemove: (assetId: string) => void;
};

const AssetOperationCart = ({
  items,
  kitLockTooltip,
  onAddToCompare,
  onClear,
  onCreatePackingSlip,
  onCreateRma,
  onDeleteSelected,
  onOpenAssignMove,
  onOpenAssignToKit,
  onOpenAssetDetail,
  onOpenProjectReturns,
  packingProjectId,
  packingSourceKitId,
  projectMode = false,
  departmentScopeTooltip,
  deleteDisabled = false,
  deleteTooltip,
  onQuantityChange,
  onReleaseAssignedAssets,
  onRemove,
}: AssetOperationCartProps) => {
  const { t } = useTranslation();

  if (!items.length) {
    return null;
  }

  const lockedItems = items.filter((asset) => asset.linkedKitCount > 0);
  const unavailablePackingItems = items.filter((asset) => !resolveAssetPackingAvailability(asset, packingProjectId, packingSourceKitId).isAvailable);
  const hasFullKitOperationContext = Boolean(packingSourceKitId);
  const assignMoveDisabled = lockedItems.length > 0 && items.length > 1 && !hasFullKitOperationContext;
  const assignToKitDisabled = lockedItems.length > 0;
  const issueActionsDisabled = unavailablePackingItems.length > 0 || Boolean(departmentScopeTooltip);
  const singleAsset = items.length === 1 ? items[0] : null;
  const checkedOutUnits = items.reduce((total, asset) => total + asset.checkedOutQuantity, 0);
  const releasableReservedUnits = items.reduce(
    (total, asset) => total + (asset.checkedOutQuantity > 0 ? 0 : asset.assignedQuantity),
    0,
  );
  const unavailablePackingSummary = unavailablePackingItems
    .slice(0, 4)
    .map((asset) => asset.code || asset.name)
    .join(", ");
  const unavailablePackingTooltip = departmentScopeTooltip ??
    (unavailablePackingItems.length
    ? t("assets.cart.packingUnavailableTip", {
        summary: [
          unavailablePackingSummary,
          unavailablePackingItems.length > 4 ? `+${unavailablePackingItems.length - 4}` : "",
        ]
          .filter(Boolean)
          .join(" "),
        defaultValue: "No se puede emitir packing slip hasta resolver disponibilidad: {{summary}}",
      })
    : undefined);
  const assignMoveTooltip = assignMoveDisabled
    ? (kitLockTooltip ??
      t("assets.cart.assignMoveKitUnavailableTip", {
        defaultValue: "Estos equipos pertenecen a kits activos. Opera el kit completo o quítalos del kit primero.",
      }))
    : lockedItems.length
      ? (kitLockTooltip ??
        t("assets.cart.assignMoveKitAvailableTip", {
          defaultValue: "Este equipo pertenece a un kit activo. La app te permitirá operar el kit completo.",
        }))
    : undefined;
  const assignToKitTooltip = assignToKitDisabled
    ? (kitLockTooltip ??
      t("assets.cart.assignToKitUnavailableTip", {
        defaultValue: "No puedes agregar a otro kit equipos que ya pertenecen a un kit activo.",
      }))
    : undefined;
  const reportIssueDisabled = !singleAsset;
  const createRmaDisabled = !singleAsset;
  const returnDisabled = !checkedOutUnits;
  const releaseDisabled = !releasableReservedUnits;

  return (
    <div className="asset-operation-cart">
      <div className="asset-operation-cart-header">
        <div className="asset-operation-cart-copy">
          <span className="asset-operation-cart-kicker">{t("assets.cart.kicker")}</span>
          <strong>{t(items.length === 1 ? "assets.cart.oneSelected" : "assets.cart.manySelected", { count: items.length })}</strong>
        </div>
        <div className="asset-operation-cart-header-actions">
          {lockedItems.length ? (
            <span
              aria-label={kitLockTooltip ?? t("assets.cart.lockedSummary", { count: lockedItems.length })}
              className="asset-operation-cart-kit-lock"
              data-tooltip={kitLockTooltip ?? t("assets.cart.lockedSummary", { count: lockedItems.length })}
              role="img"
            >
              <Boxes size={14} strokeWidth={2} />
            </span>
          ) : null}
          <button
            aria-label={t("assets.cart.clearAria", { defaultValue: "Vaciar selección" })}
            className="ghost-control asset-operation-cart-clear"
            data-tooltip={t("assets.cart.clearTooltip", { defaultValue: "Quitar todos de la selección" })}
            onClick={onClear}
            type="button"
          >
            <OctagonX size={13} />
            <span>{t("assets.cart.clear", { defaultValue: "Limpiar" })}</span>
          </button>
        </div>
      </div>
      <div className="asset-operation-cart-actions">
        {!projectMode ? (
          <>
            <button
              className="action-primary-button action-row-button"
              aria-disabled={assignMoveDisabled}
              data-tooltip={assignMoveTooltip}
              onClick={() => {
                if (!assignMoveDisabled) void onOpenAssignMove();
              }}
              type="button"
            >
              {t("assets.cart.assignMove")}
            </button>
            <button
              className="ghost-control action-row-button"
              aria-disabled={assignToKitDisabled}
              data-tooltip={assignToKitTooltip}
              onClick={() => {
                if (!assignToKitDisabled) onOpenAssignToKit();
              }}
              type="button"
            >
              {t("assets.cart.assignToKit", { defaultValue: "Asignar a Kit" })}
            </button>
          </>
        ) : null}
        <button
          className="ghost-control action-row-button"
          aria-disabled={issueActionsDisabled}
          data-tooltip={unavailablePackingTooltip}
          onClick={() => {
            if (!issueActionsDisabled) onCreatePackingSlip();
          }}
          type="button"
        >
          {t("assets.cart.createPackingSlip")}
        </button>
        <button
          className="ghost-control action-row-button"
          data-tooltip={singleAsset ? t("assets.cart.createRmaSingleTip") : t("assets.cart.createRmaMultiTip")}
          aria-disabled={createRmaDisabled}
          onClick={() => {
            if (!createRmaDisabled) onCreateRma();
          }}
          type="button"
        >
          {t("assets.cart.createRma")}
        </button>
        <button
          className="ghost-control action-row-button"
          data-tooltip={singleAsset ? t("assets.cart.reportIssueSingleTip") : t("assets.cart.reportIssueMultiTip")}
          aria-disabled={reportIssueDisabled}
          onClick={() => {
            if (!reportIssueDisabled && singleAsset) onOpenAssetDetail(singleAsset.id);
          }}
          type="button"
        >
          {t("assets.cart.reportIssue")}
        </button>
        <button className="ghost-control action-row-button" onClick={onAddToCompare} type="button">
          {t("assets.cart.addToCompare")}
        </button>
        {onOpenProjectReturns ? (
          <button
            className="ghost-control action-row-button"
            data-tooltip={checkedOutUnits ? t("assets.cart.returnAvailableTip") : t("assets.cart.returnUnavailableTip")}
            aria-disabled={returnDisabled}
            onClick={() => {
              if (!returnDisabled) onOpenProjectReturns();
            }}
            type="button"
          >
            {t("assets.cart.return")}
          </button>
        ) : null}
        {onReleaseAssignedAssets ? (
          <button
            className="ghost-control action-row-button"
            data-tooltip={
              releasableReservedUnits
                ? t("assets.cart.releaseAssignedTip", {
                    count: releasableReservedUnits,
                    defaultValue: "Libera estas reservas y devuelve las unidades al inventario disponible.",
                  })
                : t("assets.cart.releaseAssignedUnavailableTip", {
                    defaultValue: "No hay reservas seleccionadas para liberar.",
                })
            }
            aria-disabled={releaseDisabled}
            onClick={() => {
              if (!releaseDisabled) onReleaseAssignedAssets();
            }}
            type="button"
          >
            {t("assets.cart.releaseAssigned", { defaultValue: "Liberar reserva" })}
          </button>
        ) : null}
        <button
          className="ghost-control action-row-button is-danger asset-operation-cart-delete"
          aria-disabled={deleteDisabled}
          data-tooltip={deleteTooltip ?? undefined}
          onClick={() => {
            if (!deleteDisabled) onDeleteSelected();
          }}
          type="button"
        >
          {t(items.length === 1 ? "assets.cart.deleteSelectedOne" : "assets.cart.deleteSelectedMany", {
            count: items.length,
            defaultValue: items.length === 1 ? "Eliminar equipo" : "Eliminar equipos",
          })}
        </button>
      </div>

      <div className="asset-operation-cart-list">
        {items.map((asset) => {
          const maxQuantity = resolveAssignableQuantity(asset);
          const isLocked = asset.linkedKitCount > 0;
          const availability = resolveAssetAvailability(asset);
          const isUnavailable = maxQuantity <= 0 || (!availability.isAvailable && !isLocked);
          const displayedQuantity = isUnavailable ? 0 : Math.min(maxQuantity, Math.max(1, asset.requestedQuantity));
          const remainingQuantity = Math.max(0, maxQuantity - displayedQuantity);

          return (
            <div className={`asset-operation-cart-row${isLocked || isUnavailable ? " is-warning" : ""}`} key={asset.id}>
              <div className="asset-operation-cart-row-copy">
                <span className="asset-operation-cart-title">{asset.name}</span>
                <span className="asset-operation-cart-meta">
                  {asset.code} · {translateAssetAvailabilityLabel(availability, t)} · {translateAssetAvailabilityReason(availability, t)}
                </span>
              </div>
              <label className="asset-operation-cart-quantity">
                <div className="asset-operation-cart-quantity-control">
                  <span
                    className="asset-operation-cart-availability"
                    data-tooltip={t("assets.cart.availableTooltip", {
                      available: maxQuantity,
                      remaining: remainingQuantity,
                      defaultValue: `${maxQuantity} disponibles · ${remainingQuantity} quedan después de esta operación`,
                    })}
                  >
                    <span>{t("assets.cart.remainingPreviewPrefix", { defaultValue: "quedan" })}</span>
                    <strong>{remainingQuantity}</strong>
                  </span>
                  <div className="asset-operation-cart-stepper">
                    <input
                      aria-label={t("assets.cart.qtyAria", { name: asset.name, defaultValue: `Cantidad para ${asset.name}` })}
                      className="action-field-control"
                      disabled={isUnavailable}
                      inputMode="numeric"
                      max={Math.max(1, maxQuantity)}
                      min={isUnavailable ? 0 : 1}
                      onChange={(event) => onQuantityChange(asset.id, Number.parseInt(event.target.value, 10))}
                      type="text"
                      value={displayedQuantity}
                    />
                    <div className="asset-operation-cart-stepper-buttons" aria-hidden={isUnavailable}>
                      <button
                        aria-label={t("assets.cart.incrementQty", { name: asset.name, defaultValue: `Aumentar cantidad de ${asset.name}` })}
                        className="asset-operation-cart-stepper-button"
                        disabled={isUnavailable || displayedQuantity >= maxQuantity}
                        onClick={() => onQuantityChange(asset.id, displayedQuantity + 1)}
                        tabIndex={-1}
                        type="button"
                      >
                        <ChevronUp size={11} />
                      </button>
                      <button
                        aria-label={t("assets.cart.decrementQty", { name: asset.name, defaultValue: `Reducir cantidad de ${asset.name}` })}
                        className="asset-operation-cart-stepper-button"
                        disabled={isUnavailable || displayedQuantity <= 1}
                        onClick={() => onQuantityChange(asset.id, displayedQuantity - 1)}
                        tabIndex={-1}
                        type="button"
                      >
                        <ChevronDown size={11} />
                      </button>
                    </div>
                  </div>
                </div>
              </label>
              <button
                aria-label={t("assets.cart.removeAria", { name: asset.name })}
                className="icon-ghost-control"
                data-tooltip={t("assets.cart.removeTooltip")}
                onClick={() => onRemove(asset.id)}
                type="button"
              >
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const normalizeGeneratedCodePrefix = (value: string | null | undefined) => {
  const normalized = value
    ?.normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalized || "AST";
};

const createAssetCsvCodeGenerator = (
  assets: AssetListRow[],
  drafts: AssetCsvDraft[],
  categories: AssetCsvCatalogOption[],
) => {
  const usedCodes = new Set<string>();
  const nextByPrefix = new Map<string, number>();
  const registerCode = (code: string) => {
    const normalizedCode = code.trim().toUpperCase();
    if (!normalizedCode) {
      return;
    }

    usedCodes.add(normalizedCode);

    const match = normalizedCode.match(/^([A-Z0-9]+)-(\d+)$/);
    if (!match) {
      return;
    }

    const [, prefix, numericValue] = match;
    const parsed = Number.parseInt(numericValue, 10);
    if (Number.isInteger(parsed)) {
      nextByPrefix.set(prefix, Math.max(nextByPrefix.get(prefix) ?? 1, parsed + 1));
    }
  };

  assets.forEach((asset) => registerCode(asset.code));
  drafts.forEach((draft) => registerCode(draft.internalCode));

  const categoryById = new Map(categories.map((category) => [category.id, category] as const));

  return (categoryId: string) => {
    const category = categoryById.get(categoryId);
    const prefix = normalizeGeneratedCodePrefix(category?.code || category?.name);
    let nextNumber = nextByPrefix.get(prefix) ?? 1;
    let nextCode = "";

    do {
      nextCode = `${prefix}-${String(nextNumber).padStart(4, "0")}`;
      nextNumber += 1;
    } while (usedCodes.has(nextCode));

    usedCodes.add(nextCode);
    nextByPrefix.set(prefix, nextNumber);
    return nextCode;
  };
};

const assignGeneratedAssetCsvCodes = (
  drafts: AssetCsvDraft[],
  assets: AssetListRow[],
  categories: AssetCsvCatalogOption[],
) => {
  const generateCode = createAssetCsvCodeGenerator(assets, drafts, categories);
  let generatedCount = 0;

  return {
    drafts: drafts.map((draft) => {
      if (draft.internalCode.trim() && !isMissingValuePlaceholder(draft.internalCode)) {
        return draft;
      }

      // "POR DEFINIR", "-" and "*" are three ways of writing "not yet", not
      // three codes. Left alone they import as literal codes that every row
      // using the same word would share.
      generatedCount += 1;
      const generatedCode = generateCode(draft.categoryId);

      return {
        ...draft,
        internalCode: generatedCode,
        notes: joinCsvNotes([
          draft.notes,
          `Import preview generated temporary asset code ${generatedCode} because the CSV row did not include an internal code.`,
        ]),
        importWarnings: Array.from(
          new Set([
            ...(draft.importWarnings ?? []),
            `Generated temporary code ${generatedCode}. Review it before importing if you already have a physical label or preferred sequence.`,
          ]),
        ),
      };
    }),
    generatedCount,
  };
};

const createDeconflictedAssetCsvCode = (baseCode: string, usedCodes: Set<string>) => {
  const normalizedBase = normalizeGeneratedCodePrefix(baseCode) || "AST";
  let suffix = 2;
  let candidate = `${normalizedBase}-${suffix}`;

  while (usedCodes.has(candidate)) {
    suffix += 1;
    candidate = `${normalizedBase}-${suffix}`;
  }

  usedCodes.add(candidate);
  return candidate;
};

const ASSET_CSV_CODE_DECONFLICT_MAX_ATTEMPTS = 50;

const aggregateAssetCsvDrafts = (drafts: AssetCsvDraft[]) => {
  const draftsByCode = new Map<string, AssetCsvDraft & { importRowNumbers: number[]; serialNumbers: string[] }>();
  const codeOccurrences = new Map<string, number>();
  const outputDrafts: AssetCsvDraft[] = [];
  let mergedDuplicateRows = 0;
  let duplicateGroups = 0;
  let ambiguousQuantityGroups = 0;
  let deconflictedRows = 0;

  const shouldMergeDrafts = (left: AssetCsvDraft, right: AssetCsvDraft) => {
    const leftSerial = left.serialNumber.trim().toUpperCase();
    const rightSerial = right.serialNumber.trim().toUpperCase();

    if (leftSerial || rightSerial) {
      return leftSerial === rightSerial;
    }

    return [
      left.name.trim().toUpperCase() === right.name.trim().toUpperCase(),
      left.brand.trim().toUpperCase() === right.brand.trim().toUpperCase(),
      left.model.trim().toUpperCase() === right.model.trim().toUpperCase(),
      left.categoryId === right.categoryId,
    ].every(Boolean);
  };

  for (const draft of drafts) {
    const normalizedCode = draft.internalCode.trim().toUpperCase();
    const aggregateKey = normalizedCode || `__row_${draft.importRowNumber}`;
    const existingDraft = draftsByCode.get(aggregateKey);

    if (!existingDraft) {
      codeOccurrences.set(aggregateKey, 1);
      draftsByCode.set(aggregateKey, {
        ...draft,
        importRowNumbers: [draft.importRowNumber],
        serialNumbers: draft.serialNumber ? [draft.serialNumber] : [],
      });
      continue;
    }

    if (!shouldMergeDrafts(existingDraft, draft)) {
      const nextOccurrence = (codeOccurrences.get(aggregateKey) ?? 1) + 1;
      codeOccurrences.set(aggregateKey, nextOccurrence);
      deconflictedRows += 1;
      outputDrafts.push({
        ...draft,
        internalCode: normalizedCode ? `${draft.internalCode}-${nextOccurrence}` : draft.internalCode,
        notes: joinCsvNotes([
          draft.notes,
          normalizedCode && `Original CSV code repeated: ${draft.internalCode}. Kept as a separate unit because serial/QR/name differs.`,
        ]),
        importWarnings: Array.from(
          new Set([
            ...(draft.importWarnings ?? []),
            normalizedCode
              ? `Code repeated in the CSV and was changed to ${draft.internalCode}-${nextOccurrence} because this row looks like a different unit.`
              : "Code is missing on a row that looks like a different unit.",
          ]),
        ),
      });
      continue;
    }

    mergedDuplicateRows += 1;
    if (existingDraft.importRowNumbers.length === 1) {
      duplicateGroups += 1;
    }
    existingDraft.importRowNumbers.push(draft.importRowNumber);
    if (draft.totalQuantity !== existingDraft.totalQuantity) {
      ambiguousQuantityGroups += 1;
    }
    existingDraft.totalQuantity = Math.max(existingDraft.totalQuantity, draft.totalQuantity, existingDraft.importRowNumbers.length);

    if (draft.serialNumber && !existingDraft.serialNumbers.includes(draft.serialNumber)) {
      existingDraft.serialNumbers.push(draft.serialNumber);
    }

    if (draft.importWarnings?.length) {
      existingDraft.importWarnings = Array.from(new Set([...(existingDraft.importWarnings ?? []), ...draft.importWarnings]));
    }
  }

  return {
    drafts: [
      ...Array.from(draftsByCode.values()).map(({ importRowNumbers, serialNumbers, ...draft }) => ({
        ...draft,
        importRowNumber: importRowNumbers[0] ?? draft.importRowNumber,
        notes: joinCsvNotes([
          draft.notes,
          serialNumbers.length > 1 && `Source serials: ${serialNumbers.join(", ")}`,
          importRowNumbers.length > 1 && `Merged CSV rows: ${importRowNumbers.join(", ")}`,
        ]),
        importWarnings: draft.importWarnings,
      })),
      ...outputDrafts,
    ].sort((left, right) => left.importRowNumber - right.importRowNumber),
    mergedDuplicateRows,
    duplicateGroups,
    ambiguousQuantityGroups,
    deconflictedRows,
  };
};

const sanitizeAssetCsvQrCodes = (drafts: AssetCsvDraft[], assets: AssetListRow[]) => {
  const csvQrCounts = drafts.reduce<Record<string, number>>((counts, draft) => {
    const normalizedQr = draft.qrCodeValue.trim().toUpperCase();
    if (normalizedQr) {
      counts[normalizedQr] = (counts[normalizedQr] ?? 0) + 1;
    }

    return counts;
  }, {});
  const existingQrCodes = new Set(assets.map((asset) => asset.qrCode.trim().toUpperCase()).filter((value) => value && value !== "—"));

  return drafts.map((draft) => {
    const normalizedQr = draft.qrCodeValue.trim().toUpperCase();
    if (!normalizedQr || ((csvQrCounts[normalizedQr] ?? 0) <= 1 && !existingQrCodes.has(normalizedQr))) {
      return draft;
    }

    return {
      ...draft,
      qrCodeValue: "",
      notes: joinCsvNotes([
        draft.notes,
        `Source QR/barcode preserved from CSV but not used as primary scan code because it is not unique: ${draft.qrCodeValue}`,
      ]),
      importWarnings: Array.from(
        new Set([
          ...(draft.importWarnings ?? []),
          "QR/barcode is shared or already exists, so the app will generate a unique scan code from the asset code.",
        ]),
      ),
    };
  });
};

const buildAssetCsvPreview = ({
  assets,
  catalog,
  csvText,
  fileName,
}: {
  assets: AssetListRow[];
  catalog: {
    categories: AssetCsvCatalogOption[];
    locations: AssetCsvCatalogOption[];
    /** Cases and kits, so a group's number used as an asset code is caught. */
    kits?: Array<{ code: string; kind: string }>;
  };
  csvText: string;
  fileName: string;
}): AssetCsvPreview => {
  const parsedRows = parseCsvText(csvText);
  const headers = parsedRows[0]?.map(normalizeCsvHeader) ?? [];
  const dataRows = parsedRows.slice(1);

  if (!headers.length || !dataRows.length) {
    throw new Error("The selected CSV must include a header row and at least one asset row.");
  }

  const categoryByCodeOrName = new Map(
    catalog.categories.flatMap((category) => [
      [category.code.trim().toLowerCase(), category.id] as const,
      [normalizeCsvLookup(category.code), category.id] as const,
      [normalizeCsvLookup(category.name), category.id] as const,
    ]),
  );
  const locationByCodeOrName = new Map(
    catalog.locations.flatMap((location) => [
      [normalizeCsvLookup(location.code), location.id] as const,
      [normalizeCsvLookup(location.name), location.id] as const,
    ]),
  );
  const defaultCategory = catalog.categories[0];

  if (!defaultCategory) {
    throw new Error("Create at least one asset category before importing assets.");
  }

  const warnings = new Set<string>();
  const errors: AssetCsvPreview["errors"] = [];
  let unmatchedWarehouseSlots = 0;
  let zeroQuantityRows = 0;
  const existingCodes = new Set(assets.map((asset) => asset.code.trim().toUpperCase()).filter(Boolean));
  const existingAssetByCode = new Map(assets.map((asset) => [asset.code.trim().toUpperCase(), asset] as const));
  const hasCategoryColumn = hasCsvColumn(headers, ["categoryId", "categoryCode", "category"]);
  const hasLegacyFolderColumn = hasCsvColumn(headers, ["Estructura de la carpeta (Carpeta)", "folderPath"]);
  const rawDrafts = dataRows.reduce<AssetCsvDraft[]>((drafts, values, index) => {
    const row = Object.fromEntries(headers.map((header, headerIndex) => [header, values[headerIndex] ?? ""]));
    const rowNumber = index + 2;

    try {
      const rowIssues: string[] = [];
      const name = resolveCsvValue(row, [
        "name",
        "asset",
        "assetName",
        "Nombre (en la base de datos)",
        "Nombre (en la base de datos) 2",
        "nombre",
      ]);
      const internalCode = resolveCsvValue(row, [
        "internalCode",
        "code",
        "assetCode",
        "sku",
        "Código",
        "codigo",
        "codigo interno",
        "código interno",
      ]);

      if (!name) {
        rowIssues.push("Asset name is missing.");
      }

      const categoryValue = resolveCsvValue(row, ["categoryId", "categoryCode", "category"]);
      const explicitLocationValue = resolveCsvValue(row, ["defaultLocationId", "locationCode", "location", "defaultLocation"]);
      const warehouseSlot = resolveCsvValue(row, ["Ubicado en almacén", "warehouseSlot", "warehouse"]);
      const categoryId = categoryValue ? categoryByCodeOrName.get(normalizeCsvLookup(categoryValue)) : undefined;
      const defaultLocationId = explicitLocationValue
        ? locationByCodeOrName.get(normalizeCsvLookup(explicitLocationValue))
        : warehouseSlot
          ? locationByCodeOrName.get(normalizeCsvLookup(warehouseSlot))
          : undefined;
      const purchasePrice = parseEditableCsvMoney(resolveCsvValue(row, ["purchasePrice", "purchase price", "precio compra", "precio de compra"]), "Purchase price", rowIssues);
      const shippingCost = parseEditableCsvMoney(resolveCsvValue(row, ["shipping", "freight", "envio", "flete"]), "Shipping", rowIssues);
      const customsCost = parseEditableCsvMoney(resolveCsvValue(row, ["customs", "customsTax", "taxes", "impuestos", "aduana"]), "Customs/taxes", rowIssues);
      const explicitAdditionalCosts = parseEditableCsvMoney(resolveCsvValue(row, ["additionalCosts", "additional costs", "gastos adicionales"]), "Additional costs", rowIssues);
      const additionalCosts =
        typeof explicitAdditionalCosts === "number"
          ? explicitAdditionalCosts
          : [shippingCost, customsCost].some((value) => typeof value === "number")
            ? (shippingCost ?? 0) + (customsCost ?? 0)
            : undefined;
      const replacementValue = parseEditableCsvMoney(resolveCsvValue(row, ["replacementValue", "replacement", "replacement value", "value", "valor reposicion", "valor de reposicion"]), "Replacement value", rowIssues);
      const currentBookValue = parseEditableCsvMoney(resolveCsvValue(row, ["currentBookValue", "current book value", "current value", "insured value", "valor asegurado", "valor actual"]), "Current value", rowIssues);
      const conditionStatus = resolveCsvValue(row, ["condition", "conditionStatus"]) || "Good";
      const safeConditionStatus = allowedCsvConditions.has(conditionStatus) ? conditionStatus : "Review";
      const totalQuantity = parseEditableCsvQuantity(resolveCsvValue(row, ["quantity", "Cantidad actual", "currentQuantity"]), rowIssues);
      const folderPath = resolveCsvValue(row, ["Estructura de la carpeta (Carpeta)", "folderPath"]);
      const folderType = resolveCsvValue(row, ["Tipo de articulo (Carpeta)", "folderType"]);
      const positionType = resolveCsvValue(row, ["Tipo (posición/case/set)", "positionType"]);
      const externalNote = resolveCsvValue(row, ["Nota externa", "externalNote", "notes"]);
      const serialNumber = resolveCsvValue(row, ["serialNumber", "serial", "Número de Serie (Número de serie)"]);

      if (categoryValue && !categoryId) {
        warnings.add(`Unknown category "${categoryValue}" will use ${defaultCategory.name}.`);
      }

      if (explicitLocationValue && !defaultLocationId) {
        warnings.add(`Unknown location "${explicitLocationValue}" will be left blank.`);
      }

      if (!explicitLocationValue && warehouseSlot && !defaultLocationId) {
        unmatchedWarehouseSlots += 1;
      }

      if (!allowedCsvConditions.has(conditionStatus)) {
        rowIssues.push("Condition was not recognized and was set to Review.");
      }

      if (totalQuantity === 0) {
        zeroQuantityRows += 1;
      }

      drafts.push({
        importRowNumber: rowNumber,
        name,
        internalCode: internalCode.toUpperCase(),
        categoryId: categoryId ?? defaultCategory.id,
        defaultLocationId,
        brand: resolveCsvValue(row, ["brand"]),
        model: resolveCsvValue(row, ["model"]),
        serialNumber,
        description: resolveCsvValue(row, ["description"]),
        conditionStatus: safeConditionStatus,
        notes: joinCsvNotes([
          externalNote,
          warehouseSlot && `Warehouse slot: ${warehouseSlot}`,
          folderPath && `Source folder: ${folderPath}`,
          folderType && `Source folder type: ${folderType}`,
          positionType && `Source item type: ${positionType}`,
        ]),
        purchasePrice,
        additionalCosts,
        replacementValue,
        currentBookValue,
        ownershipType: resolveCsvValue(row, ["ownership", "ownershipType"]) || "owned",
        qrCodeValue: resolveCsvValue(row, ["qr", "qrCode", "qrCodeValue", "barcode", "Códigos QR"]),
        totalQuantity,
        importWarnings: rowIssues,
      });
    } catch (error) {
      errors.push({
        rowNumber,
        message: getErrorMessage(error).replace(/^Row \d+:\s*/i, ""),
      });
    }

    return drafts;
  }, []);
  const sanitizedRawDrafts = sanitizeAssetCsvQrCodes(rawDrafts, assets);
  const { drafts: codedRawDrafts, generatedCount } = assignGeneratedAssetCsvCodes(
    sanitizedRawDrafts,
    assets,
    catalog.categories,
  );
  const { drafts, mergedDuplicateRows, duplicateGroups, ambiguousQuantityGroups, deconflictedRows } = aggregateAssetCsvDrafts(codedRawDrafts);
  const existingSerials = new Set(assets.map((asset) => asset.serialNumber.trim().toUpperCase()).filter((value) => value && value !== "—"));
  const importableDrafts = drafts.filter((draft) => {
    const normalizedCode = draft.internalCode.trim().toUpperCase();
    const normalizedSerial = draft.serialNumber.trim().toUpperCase();

    return (
      !existingCodes.has(normalizedCode) &&
      (!normalizedSerial || !existingSerials.has(normalizedSerial))
    );
  });
  const existingMatches = drafts
    .map((draft) => {
      const existingAsset = existingAssetByCode.get(draft.internalCode.trim().toUpperCase());

      if (!existingAsset) {
        return null;
      }

      return {
        assetId: existingAsset.id,
        code: draft.internalCode,
        csvName: draft.name,
        existingName: existingAsset.name,
        existingStock: existingAsset.totalQuantity,
        csvStock: draft.totalQuantity,
        category: existingAsset.category,
        location: existingAsset.location,
      };
    })
    .filter((match): match is NonNullable<typeof match> => Boolean(match));
  const stockSource = mergedDuplicateRows ? "declaredQuantity" : "mergedRows";

  if (unmatchedWarehouseSlots) {
    warnings.add(
      `${unmatchedWarehouseSlots} warehouse slot value${unmatchedWarehouseSlots === 1 ? "" : "s"} will be preserved in notes.`,
    );
  }

  if (!hasCategoryColumn && hasLegacyFolderColumn) {
    warnings.add(`No category column found. Imported assets will use ${defaultCategory.name}.`);
  }

  if (zeroQuantityRows) {
    warnings.add(`${zeroQuantityRows} row${zeroQuantityRows === 1 ? "" : "s"} have zero quantity.`);
  }

  if (duplicateGroups) {
    warnings.add(
      `${duplicateGroups} duplicate code group${duplicateGroups === 1 ? "" : "s"} will keep the safest stock count from declared quantity or row count.`,
    );
  }

  if (ambiguousQuantityGroups) {
    warnings.add(
      `${ambiguousQuantityGroups} duplicate group${ambiguousQuantityGroups === 1 ? "" : "s"} have mixed quantities. Review stock before importing.`,
    );
  }

  if (deconflictedRows) {
    warnings.add(
      `${deconflictedRows} repeated code row${deconflictedRows === 1 ? "" : "s"} looked like separate units and were kept separate with a suffix.`,
    );
  }

  if (generatedCount) {
    warnings.add(
      `${generatedCount} missing asset code${generatedCount === 1 ? "" : "s"} received category-based temporary codes in the preview.`,
    );
  }

  const editableIssueRows = drafts.filter((draft) => draft.importWarnings?.length).length;
  if (editableIssueRows) {
    warnings.add(`${editableIssueRows} row${editableIssueRows === 1 ? "" : "s"} need review in the editable import table.`);
  }

  return {
    fileName,
    drafts,
    existingMatches,
    errors,
    summary: {
      totalRows: dataRows.length,
      uniqueCodes: drafts.length,
      duplicateRows: mergedDuplicateRows,
      deconflictedRows,
      generatedCodes: generatedCount,
      existingCodes: drafts.length - importableDrafts.length,
      importableCount: importableDrafts.length,
      importableStock: importableDrafts.reduce((total, draft) => total + draft.totalQuantity, 0),
      allRowsExist: drafts.length > 0 && importableDrafts.length === 0,
      stockSource,
      warnings: Array.from(warnings),
      guards: findAssetImportGuards({
        // The raw drafts, before codes are generated and rows merged: this has
        // to see what the file said, not what the importer made of it.
        rows: sanitizedRawDrafts.map((draft) => ({
          rowNumber: draft.importRowNumber,
          name: draft.name,
          internalCode: draft.internalCode,
          serialNumber: draft.serialNumber,
          categoryId: draft.categoryId,
        })),
        existingGroupCodes: catalog.kits?.map((kit) => ({ code: kit.code, kind: kit.kind })) ?? [],
      }),
    },
  };
};

const buildAssetCsvIssueReport = (preview: AssetCsvPreview) => {
  const lines = [
    `Asset CSV import report: ${preview.fileName}`,
    `Rows: ${preview.summary.totalRows}`,
    `Unique assets: ${preview.summary.uniqueCodes}`,
    `To import: ${preview.summary.importableCount}`,
    `Existing codes skipped: ${preview.summary.existingCodes}`,
    `Duplicate rows merged: ${preview.summary.duplicateRows}`,
    `Repeated codes kept separate: ${preview.summary.deconflictedRows}`,
    `Temporary codes generated: ${preview.summary.generatedCodes}`,
    `Stock rule: ${preview.summary.stockSource === "declaredQuantity" ? "declared quantity with duplicate safety checks" : "CSV row count"}`,
    preview.summary.allRowsExist ? "Result: all assets in this CSV already exist. Import is disabled to avoid duplicates." : "",
    "",
  ].filter((line) => line !== "");

  if (preview.existingMatches.length) {
    lines.push("Existing matches");
    preview.existingMatches.slice(0, 40).forEach((match) => {
      lines.push(
        `- ${match.code}: CSV "${match.csvName}" matched "${match.existingName}" (${match.existingStock} unit${match.existingStock === 1 ? "" : "s"}, ${match.category}, ${match.location})`,
      );
    });
    if (preview.existingMatches.length > 40) {
      lines.push(`- ${preview.existingMatches.length - 40} more existing match(es).`);
    }
    lines.push("");
  }

  if (preview.errors.length) {
    lines.push("Errors");
    preview.errors.forEach((error) => {
      lines.push(`- Row ${error.rowNumber}: ${error.message}`);
    });
    lines.push("");
  }

  const editableRows = preview.drafts.filter((draft) => draft.importWarnings?.length);
  if (editableRows.length) {
    lines.push("Rows reviewed in app");
    editableRows.forEach((draft) => {
      lines.push(`- Row ${draft.importRowNumber} (${draft.internalCode || "No code"}): ${draft.importWarnings?.join(" ")}`);
    });
    lines.push("");
  }

  if (preview.summary.warnings.length) {
    lines.push("Warnings");
    preview.summary.warnings.forEach((warning) => {
      lines.push(`- ${warning}`);
    });
  }

  return lines.join("\n").trim();
};

export const AssetsPage = ({ projectId = null, projectName = null }: AssetsPageProps) => (
  <AssetsContent projectId={projectId} projectName={projectName} />
);

const AssetsContent = ({ projectId, projectName }: AssetsPageProps) => {
  const { t } = useTranslation();
  const location = useLocation();
  const { activeWorkspaceId } = useWorkspace();
  const { projects, refreshProjects } = useShellContext();
  const { addItems, clear: clearCompareTray } = useCompareTray();
  const { confirm, confirmDialog } = useConfirmDialog();
  const isProjectMode = Boolean(projectId);
  const translatedSortOptions = useMemo(
    () => assetSortOptions.map((option) => ({ ...option, label: t(option.label) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t],
  );
  const assetControls = useListControls<AssetSortField, AssetListQuery>({
    viewKey: isProjectMode ? "project-assets-list" : "assets-list",
    defaults: {
      search: "",
      sortBy: "name",
      sortDirection: "asc",
    },
    sortOptions: assetSortOptions,
    defaultDirectionBySort: {
      createdAt: "desc",
      updatedAt: "desc",
      incidentsOpen: "desc",
    },
    buildQuery: ({ search, sortBy, sortDirection }) => ({
      workspaceId: activeWorkspaceId,
      scopeProjectId: projectId,
      search,
      sortBy,
      sortDirection,
    }),
  });
  const { data: assets, error, isLoading, reload } = useAssetsList(assetControls.query);
  const { data: catalog, error: catalogError, reload: reloadCatalog } = useCatalogData({
    workspaceId: activeWorkspaceId,
    entityType: "location",
    search: "",
    sortBy: "name",
    sortDirection: "asc",
  });
  // Slips still open, so equipment arriving mid-project can join the document
  // the crew already has instead of starting a parallel one.
  const { data: packingSlips } = usePackingList({
    workspaceId: activeWorkspaceId,
    scopeProjectId: null,
    search: "",
    sortBy: "issuedDate",
    sortDirection: "desc",
  });
  const navigate = useNavigate();
  const routeState = (location.state ?? null) as AssetsRouteState | null;
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [cartItemsById, setCartItemsById] = useState<Record<string, AssetOperationCartItem>>({});
  const [actionPanelOpen, setActionPanelOpen] = useState(false);
  const [packingPanelOpen, setPackingPanelOpen] = useState(false);
  const [kitPanelOpen, setKitPanelOpen] = useState(false);
  const [assignMoveSourceKitId, setAssignMoveSourceKitId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [packingError, setPackingError] = useState<string | null>(null);
  const [kitError, setKitError] = useState<string | null>(null);
  const [isSubmittingKit, setIsSubmittingKit] = useState(false);
  const toast = useToast();
  const [assignNextStep, setAssignNextStep] = useState<{ projectId: string; projectName: string } | null>(null);
  const [isSubmittingAction, setIsSubmittingAction] = useState(false);
  const [isSubmittingPacking, setIsSubmittingPacking] = useState(false);
  const [editorMode, setEditorMode] = useState<"create" | "edit" | null>(null);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [isSubmittingEditor, setIsSubmittingEditor] = useState(false);
  const [isArchivingAsset, setIsArchivingAsset] = useState(false);
  const [isUploadingPreviewImages, setIsUploadingPreviewImages] = useState(false);
  const [openingPreviewImageId, setOpeningPreviewImageId] = useState<string | null>(null);
  const [isImportingAssets, setIsImportingAssets] = useState(false);
  const [isReconcilingAssets, setIsReconcilingAssets] = useState(false);
  const [activeProjectDepartmentId, setActiveProjectDepartmentId] = useState(allProjectDepartmentsTab);
  const [csvImportPreview, setCsvImportPreview] = useState<AssetCsvPreview | null>(null);
  const [csvImportProgress, setCsvImportProgress] = useState<AssetCsvImportProgress | null>(null);
  const [csvShowAllRows, setCsvShowAllRows] = useState(false);
  const [csvReportCopied, setCsvReportCopied] = useState(false);
  const [duplicateAudit, setDuplicateAudit] = useState<AssetDuplicateAuditPreview | null>(null);
  const [duplicateAuditModalOpen, setDuplicateAuditModalOpen] = useState(false);
  const [isLoadingDuplicateAudit, setIsLoadingDuplicateAudit] = useState(false);
  const [isApplyingDuplicateAudit, setIsApplyingDuplicateAudit] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const assetEmptyTips = (key: string) => t(key, { returnObjects: true }) as string[];

  const editorAssetId = editorMode === "edit" ? selectedAssetId ?? undefined : undefined;
  const { data: editorDetail, reload: reloadEditorDetail } = useAssetDetail(editorAssetId);
  const { data: selectedAssetDetail, reload: reloadSelectedAssetDetail } = useAssetDetail(selectedAssetId ?? undefined);

  const activeAsset = useMemo(
    () => assets.find((asset) => asset.id === selectedAssetId) ?? null,
    [assets, selectedAssetId],
  );
  const projectDepartmentTabs = useMemo(() => {
    if (!isProjectMode) {
      return [];
    }

    const departmentsById = new Map<string, {
      id: string;
      label: string;
      assetCount: number;
      assignedUnits: number;
      checkedOutUnits: number;
      openIncidents: number;
    }>();
    let unassignedAssetCount = 0;
    let unassignedAssignedUnits = 0;
    let unassignedCheckedOutUnits = 0;
    let unassignedOpenIncidents = 0;

    assets.forEach((asset) => {
      const departmentId = asset.currentDepartmentId;
      if (!departmentId) {
        unassignedAssetCount += 1;
        unassignedAssignedUnits += asset.assignedQuantity;
        unassignedCheckedOutUnits += asset.checkedOutQuantity;
        unassignedOpenIncidents += asset.incidentsOpen;
        return;
      }

      const current = departmentsById.get(departmentId) ?? {
        id: departmentId,
        label: cleanDisplay(asset.currentDepartment) || t("assets.projectDepartments.unknown", { defaultValue: "Departamento" }),
        assetCount: 0,
        assignedUnits: 0,
        checkedOutUnits: 0,
        openIncidents: 0,
      };
      current.assetCount += 1;
      current.assignedUnits += asset.assignedQuantity;
      current.checkedOutUnits += asset.checkedOutQuantity;
      current.openIncidents += asset.incidentsOpen;
      departmentsById.set(departmentId, current);
    });

    const tabs = [
      {
        id: allProjectDepartmentsTab,
        label: t("assets.projectDepartments.all", { defaultValue: "Todos" }),
        assetCount: assets.length,
        assignedUnits: assets.reduce((total, asset) => total + asset.assignedQuantity, 0),
        checkedOutUnits: assets.reduce((total, asset) => total + asset.checkedOutQuantity, 0),
        openIncidents: assets.reduce((total, asset) => total + asset.incidentsOpen, 0),
      },
      ...Array.from(departmentsById.values()).sort((left, right) => left.label.localeCompare(right.label)),
    ];

    if (unassignedAssetCount > 0) {
      tabs.push({
        id: unassignedProjectDepartmentTab,
        label: t("assets.projectDepartments.unassigned", { defaultValue: "Sin departamento" }),
        assetCount: unassignedAssetCount,
        assignedUnits: unassignedAssignedUnits,
        checkedOutUnits: unassignedCheckedOutUnits,
        openIncidents: unassignedOpenIncidents,
      });
    }

    return tabs;
  }, [assets, isProjectMode, t]);
  const visibleAssets = useMemo(() => {
    if (!isProjectMode || activeProjectDepartmentId === allProjectDepartmentsTab) {
      return assets;
    }

    if (activeProjectDepartmentId === unassignedProjectDepartmentTab) {
      return assets.filter((asset) => !asset.currentDepartmentId);
    }

    return assets.filter((asset) => asset.currentDepartmentId === activeProjectDepartmentId);
  }, [activeProjectDepartmentId, assets, isProjectMode]);
  const visibleAssetById = useMemo(() => new Map(assets.map((asset) => [asset.id, asset] as const)), [assets]);
  const catalogAssetOptionById = useMemo(
    () => new Map(catalog.assetOptions.map((asset) => [asset.id, asset] as const)),
    [catalog.assetOptions],
  );
  const projectStatusById = useMemo(() => new Map(projects.map((project) => [project.id, project.status])), [projects]);
  const csvReconciliationCandidates = useMemo(
    () =>
      (csvImportPreview?.existingMatches ?? []).filter(
        (match) => match.csvStock > 0 && match.csvStock !== match.existingStock,
      ),
    [csvImportPreview],
  );
  const activeAssetImages = useMemo(
    () =>
      selectedAssetDetail.files
        .filter((file) => file.status === "available" && file.mimeType.startsWith("image/"))
        .slice(0, 2),
    [selectedAssetDetail.files],
  );
  const activeAssetImageSlots = Math.max(0, 2 - activeAssetImages.length);
  const activeAssetPreviewRows = useMemo(() => {
    if (!activeAsset) {
      return [];
    }

    return [
      {
        label: t("assets.quickPreview.assetCode"),
        value: activeAsset.code,
      },
      {
        label: t("assets.quickPreview.location"),
        value: cleanDisplay(activeAsset.location),
      },
      {
        label: t("assets.quickPreview.stock"),
        value: formatAssetStockInline(
          {
            availableQuantity: activeAsset.quantity,
            assignedQuantity: activeAsset.assignedQuantity,
            checkedOutQuantity: activeAsset.checkedOutQuantity,
          },
          t,
        ),
      },
      {
        label: t("assets.quickPreview.projectResponsible"),
        value: [cleanDisplay(activeAsset.project), cleanDisplay(activeAsset.responsible)]
          .filter((value) => value && value !== "—")
          .join(" · ") || "—",
      },
      cleanDisplay(activeAsset.serialNumber) !== "—"
        ? {
            label: t("assets.quickPreview.serial"),
            value: cleanDisplay(activeAsset.serialNumber),
          }
        : null,
      {
        label: t("assets.quickPreview.conditionCustody"),
        value: [cleanDisplay(activeAsset.condition), cleanDisplay(activeAsset.custody)]
          .filter((value) => value && value !== "—")
          .join(" · ") || "—",
      },
      activeAsset.linkedKitCount
        ? {
            label: t("assets.quickPreview.kitMembership"),
            value: activeAsset.linkedKitCodes.join(" · "),
          }
        : null,
    ].filter(Boolean) as Array<{ label: string; value: string }>;
  }, [activeAsset, t]);
  const selectedRowIds = useMemo(() => Object.keys(cartItemsById), [cartItemsById]);
  const selectedAssets = useMemo(() => selectedRowIds.map((assetId) => cartItemsById[assetId]).filter(Boolean), [cartItemsById, selectedRowIds]);
  const inferredCompleteKitSourceId = useMemo(() => {
    const lockedAssetIds = selectedAssets.filter((asset) => asset.linkedKitCount > 0).map((asset) => asset.id);
    if (!lockedAssetIds.length) {
      return null;
    }

    const selectedAssetIdSet = new Set(selectedAssets.map((asset) => asset.id));
    const matchingKits = catalog.kits.filter((kit) => {
      if (!kit.isActive || !kit.assetSelections.length) {
        return false;
      }

      const kitAssetIds = kit.assetSelections.map((selection) => selection.assetId);
      const includesEveryLockedAsset = lockedAssetIds.every((assetId) => kitAssetIds.includes(assetId));
      const includesFullKitSelection = kitAssetIds.every((assetId) => selectedAssetIdSet.has(assetId));
      return includesEveryLockedAsset && includesFullKitSelection;
    });

    return matchingKits.length === 1 ? matchingKits[0]!.id : null;
  }, [catalog.kits, selectedAssets]);
  const effectivePackingSourceKitId = assignMoveSourceKitId ?? inferredCompleteKitSourceId;
  const packingDefaultProjectId = useMemo(() => {
    if (assignNextStep?.projectId) {
      return assignNextStep.projectId;
    }

    if (isProjectMode && projectId) {
      return projectId;
    }

    const selectedProjectIds = [...new Set(selectedAssets.map((asset) => asset.projectId).filter(Boolean))] as string[];
    return selectedProjectIds.length === 1 ? selectedProjectIds[0] : null;
  }, [assignNextStep?.projectId, isProjectMode, projectId, selectedAssets]);
  const packingDefaultDepartmentId = useMemo(() => {
    if (isProjectMode && activeProjectDepartmentId !== allProjectDepartmentsTab && activeProjectDepartmentId !== unassignedProjectDepartmentTab) {
      return activeProjectDepartmentId;
    }

    const selectedDepartmentIds = [...new Set(selectedAssets.map((asset) => asset.currentDepartmentId).filter(Boolean))] as string[];
    return selectedDepartmentIds.length === 1 ? selectedDepartmentIds[0] : null;
  }, [activeProjectDepartmentId, isProjectMode, selectedAssets]);
  const selectedAssetSelections = useMemo(
    () =>
      selectedAssets.map((asset) => ({
        assetId: asset.id,
        quantity: asset.requestedQuantity,
      })),
    [selectedAssets],
  );
  const csvDerivedSummary = useMemo(
    () => (csvImportPreview ? buildAssetCsvDerivedSummary(csvImportPreview, assets) : null),
    [assets, csvImportPreview],
  );
  const projectAssetSummary = useMemo(
    () => ({
      assetCount: assets.length,
      totalUnits: assets.reduce((total, asset) => total + asset.totalQuantity, 0),
      assignedUnits: assets.reduce((total, asset) => total + asset.assignedQuantity, 0),
      checkedOutUnits: assets.reduce((total, asset) => total + asset.checkedOutQuantity, 0),
      openIncidents: assets.reduce((total, asset) => total + asset.incidentsOpen, 0),
      unitCount: new Set(assets.map((asset) => cleanDisplay(asset.projectUnit)).filter((value) => value && value !== "—")).size,
      responsibleCount: new Set(assets.map((asset) => cleanDisplay(asset.responsible)).filter((value) => value && value !== "—")).size,
      lockedKitCount: assets.filter((asset) => asset.linkedKitCount > 0).length,
    }),
    [assets],
  );
  const csvReviewDrafts = csvShowAllRows
    ? csvDerivedSummary?.importableDrafts ?? []
    : csvDerivedSummary?.importableDrafts.slice(0, 8) ?? [];
  const csvHiddenReviewCount = Math.max(0, (csvDerivedSummary?.importableDrafts.length ?? 0) - csvReviewDrafts.length);
  const duplicateAuditApplicableGroups = useMemo(
    () => duplicateAudit?.groups.filter((group) => group.strategy !== "review" && !group.blockers.length) ?? [],
    [duplicateAudit],
  );
  const duplicateAuditReviewGroups = useMemo(
    () => duplicateAudit?.groups.filter((group) => group.strategy === "review" || group.blockers.length) ?? [],
    [duplicateAudit],
  );
  const visibleDuplicateAuditGroups = useMemo(
    () => [...duplicateAuditApplicableGroups, ...duplicateAuditReviewGroups],
    [duplicateAuditApplicableGroups, duplicateAuditReviewGroups],
  );
  const showGlobalAssetLanding =
    !error &&
    !isLoading &&
    !isProjectMode &&
    assets.length === 0 &&
    !assetControls.searchValue.trim() &&
    !csvImportPreview &&
    !csvImportProgress;
  const showProjectAssetEmptyState =
    !error &&
    !isLoading &&
    isProjectMode &&
    assets.length === 0 &&
    !assetControls.searchValue.trim() &&
    !csvImportPreview &&
    !csvImportProgress;
  const selectedKitLockedAssets = useMemo(
    () => selectedAssets.filter((asset) => asset.linkedKitCount > 0),
    [selectedAssets],
  );
  const selectedKitLockSummary = useMemo(() => {
    if (!selectedKitLockedAssets.length) {
      return null;
    }

    return selectedKitLockedAssets
      .map((asset) => {
        const kitLabel = formatAssetKitMembership(asset);
        return kitLabel ? `${asset.code} (${kitLabel})` : asset.code;
      })
      .join(", ");
  }, [selectedKitLockedAssets]);
  const selectedKitLockTooltip = selectedKitLockSummary
    ? t("assets.selection.kitLocked", { summary: selectedKitLockSummary })
    : null;
  const selectedDepartmentScopeTooltip = useMemo(() => {
    if (!isProjectMode || selectedAssets.length <= 1) {
      return null;
    }

    const selectedDepartmentIds = new Set(
      selectedAssets.map((asset) => asset.currentDepartmentId ?? unassignedProjectDepartmentTab),
    );

    return selectedDepartmentIds.size > 1
      ? t("assets.projectDepartments.multiDepartmentActionBlocked", {
          defaultValue: "Selecciona equipos de un solo departamento o usa un tab de departamento.",
        })
      : null;
  }, [isProjectMode, selectedAssets, t]);
  const selectedDeleteBlockedAssets = useMemo(
    () =>
      selectedAssets.filter(
        (asset) =>
          Boolean(asset.projectId && projectStatusById.get(asset.projectId) !== "Wrapped") ||
          asset.assignedQuantity > 0 ||
          asset.checkedOutQuantity > 0 ||
          asset.custody !== "available" ||
          asset.incidentsOpen > 0,
      ),
    [projectStatusById, selectedAssets],
  );
  const selectedDeleteBlockedTooltip = selectedDeleteBlockedAssets.length
    ? t("assets.cart.deleteUnavailableTip", {
        summary: [
          selectedDeleteBlockedAssets
            .slice(0, 4)
            .map((asset) => asset.code || asset.name)
            .join(", "),
          selectedDeleteBlockedAssets.length > 4 ? `+${selectedDeleteBlockedAssets.length - 4}` : "",
        ]
          .filter(Boolean)
          .join(" "),
        defaultValue:
          "No se pueden eliminar equipos con proyecto activo, reserva, checkout, custodia no disponible o incidencias abiertas: {{summary}}",
      })
    : null;

  const showIndividualKitLockedToast = (asset: AssetListRow | AssetOperationCartItem) => {
    const kitLabel = formatAssetKitMembership(asset);
    const summary = kitLabel ? `${asset.code} (${kitLabel})` : asset.code;
    toast.warning(
      t("assets.selection.kitLockedToastTitle", { defaultValue: "Equipo en kit activo" }),
      t("assets.selection.kitLocked", { summary }),
    );
  };

  const findActiveKitForAsset = (assetId: string) =>
    catalog.kits.find((kit) => kit.isActive && kit.assetSelections.some((selection) => selection.assetId === assetId)) ??
    catalog.kits.find((kit) => kit.isActive && kit.assetIds.includes(assetId)) ??
    null;

  const buildOperationItemsForKit = (kit: CatalogKitRow) => {
    const kitSelections = kit.assetSelections.length
      ? kit.assetSelections
      : kit.assetIds.map((assetId) => ({ assetId, quantity: 1 }));
    const missingAssetIds: string[] = [];
    const items = kitSelections
      .map((selection) => {
        const visibleAsset = visibleAssetById.get(selection.assetId);
        if (visibleAsset) {
          return buildOperationCartItem(visibleAsset, selection.quantity);
        }

        const catalogAsset = catalogAssetOptionById.get(selection.assetId);
        if (!catalogAsset) {
          missingAssetIds.push(selection.assetId);
          return null;
        }

        return buildOperationCartItem(buildAssetListRowFromCatalogOption(catalogAsset, kit), selection.quantity);
      })
      .filter(Boolean) as AssetOperationCartItem[];

    return { items, missingAssetIds };
  };

  const confirmAssignMoveFullKitFromAsset = async (asset: AssetListRow | AssetOperationCartItem) => {
    const kit = findActiveKitForAsset(asset.id);

    if (!kit) {
      showIndividualKitLockedToast(asset);
      return false;
    }

    const { items, missingAssetIds } = buildOperationItemsForKit(kit);
    if (missingAssetIds.length || !items.length) {
      toast.error(
        t("assets.selection.kitResolveErrorTitle", { defaultValue: "No se pudo preparar el kit" }),
        t("assets.selection.kitResolveErrorBody", {
          defaultValue: "El catálogo no devolvió todos los equipos del kit. Refresca el inventario e inténtalo de nuevo.",
        }),
      );
      return false;
    }

    const selectedAssetLabel = `${asset.code} · ${asset.name}`;
    const confirmed = await confirm({
      title: t("assets.selection.kitConfirmTitle", { defaultValue: "Este equipo pertenece a un kit" }),
      body: t("assets.selection.kitConfirmBody", {
        defaultValue:
          "Este asset no puede operarse individualmente porque viaja dentro de un kit activo. Puedes continuar agregando el kit completo al flujo de asignar / mover.",
      }),
      details: (
        <div className="asset-kit-confirm-details">
          <div className="asset-kit-confirm-summary">
            <span className="confirm-dialog-details-label">
              {t("assets.selection.kitConfirmKitLabel", { defaultValue: "Kit detectado" })}
            </span>
            <strong>{kit.name}</strong>
            <span>{kit.code}</span>
          </div>
          <div className="asset-kit-confirm-summary">
            <span className="confirm-dialog-details-label">
              {t("assets.selection.kitConfirmAssetLabel", { defaultValue: "Intentaste operar" })}
            </span>
            <span>{selectedAssetLabel}</span>
          </div>
          <div>
            <span className="confirm-dialog-details-label">
              {t("assets.selection.kitConfirmMembersLabel", {
                count: items.length,
                defaultValue: "Se agregarán estos equipos",
              })}
            </span>
            <ul className="confirm-dialog-list asset-kit-confirm-member-list">
              {items.map((item) => (
                <li key={item.id}>
                  <strong>{item.code}</strong>
                  <span>{item.name}</span>
                  {item.requestedQuantity > 1 ? <small>× {item.requestedQuantity}</small> : null}
                </li>
              ))}
            </ul>
          </div>
        </div>
      ),
      confirmLabel: t("assets.selection.kitConfirmAction", { defaultValue: "Agregar kit completo" }),
      cancelLabel: t("common.cancel"),
      tone: "default",
    });

    if (!confirmed) {
      return false;
    }

    setCartItemsById(
      items.reduce<Record<string, AssetOperationCartItem>>((nextItems, item) => {
        nextItems[item.id] = item;
        return nextItems;
      }, {}),
    );
    setSelectedAssetId(asset.id);
    setAssignMoveSourceKitId(kit.id);
    setActionPanelOpen(true);
    setPackingPanelOpen(false);
    setKitPanelOpen(false);
    setAssignNextStep(null);
    setActionError(null);
    return true;
  };

  const buildAssetCompareItem = (asset: AssetListRow) => ({
    id: asset.id,
    entityType: "asset" as const,
    label: `${asset.code} · ${asset.name}`,
    subtitle: `${asset.location} · ${asset.project}`,
    meta: asset.projectUnit && asset.projectUnit !== "—" ? t("assets.cart.unitMeta", { unit: asset.projectUnit }) : undefined,
  });

  // Compare is an explicit, accumulating action now (the "Comparar equipos" cart
  // button and the per-row menu both add to the tray); we only clear it when
  // leaving Assets so a stale selection doesn't linger in the global launcher.
  useEffect(() => () => clearCompareTray(), [clearCompareTray]);

  useEffect(() => {
    if (!isProjectMode) {
      if (activeProjectDepartmentId !== allProjectDepartmentsTab) {
        setActiveProjectDepartmentId(allProjectDepartmentsTab);
      }
      return;
    }

    if (!projectDepartmentTabs.some((tab) => tab.id === activeProjectDepartmentId)) {
      setActiveProjectDepartmentId(allProjectDepartmentsTab);
      clearOperationCart();
    }
  }, [activeProjectDepartmentId, isProjectMode, projectDepartmentTabs]);

  useEffect(() => {
    if (isProjectMode || !routeState?.assignProjectId) {
      return;
    }

    setAssignNextStep({
      projectId: routeState.assignProjectId,
      projectName: routeState.assignProjectName ?? t("assets.projectActions.selectedProjectFallback"),
    });
  }, [isProjectMode, routeState?.assignProjectId, routeState?.assignProjectName, t]);

  useEffect(() => {
    if (!assets.length) {
      return;
    }

    setCartItemsById((current) => {
      let changed = false;
      const nextItems = { ...current };

      assets.forEach((asset) => {
        const currentItem = current[asset.id];
        if (!currentItem) {
          return;
        }

        nextItems[asset.id] = buildOperationCartItem(asset, currentItem.requestedQuantity);
        changed = true;
      });

      return changed ? nextItems : current;
    });
  }, [assets]);

  const handleCartSelectionChange = (nextSelectedRowIds: string[]) => {
    // Emptying the selection (e.g. the table context menu "Limpiar selección" or
    // unchecking the last row) also clears the side rail so no stale detail stays.
    if (nextSelectedRowIds.length === 0) {
      setSelectedAssetId(null);
    }
    const visibleAssetById = new Map(assets.map((asset) => [asset.id, asset] as const));
    const nextSelected = new Set(nextSelectedRowIds);

    setCartItemsById((current) => {
      const nextItems: Record<string, AssetOperationCartItem> = {};

      Object.entries(current).forEach(([assetId, item]) => {
        if (nextSelected.has(assetId)) {
          nextItems[assetId] = item;
        }
      });

      nextSelectedRowIds.forEach((assetId) => {
        const visibleAsset = visibleAssetById.get(assetId);
        if (visibleAsset) {
          nextItems[assetId] = buildOperationCartItem(visibleAsset, current[assetId]?.requestedQuantity);
        }
      });

      return nextItems;
    });
  };

  const updateCartQuantity = (assetId: string, quantity: number) => {
    setCartItemsById((current) => {
      const item = current[assetId];
      if (!item) {
        return current;
      }

      return {
        ...current,
        [assetId]: buildOperationCartItem(item, quantity),
      };
    });
  };

  const updateCartSelections = (selections: Array<{ assetId: string; quantity: number }>) => {
    setCartItemsById((current) => {
      const nextItems = { ...current };

      selections.forEach((selection) => {
        const item = nextItems[selection.assetId];
        if (item) {
          nextItems[selection.assetId] = buildOperationCartItem(item, selection.quantity);
        }
      });

      return nextItems;
    });
  };

  const removeFromCart = (assetId: string) => {
    setCartItemsById((current) => {
      const { [assetId]: _removed, ...nextItems } = current;
      return nextItems;
    });
  };

  const clearOperationCart = () => {
    setCartItemsById({});
    setAssignNextStep(null);
    setAssignMoveSourceKitId(null);
    // Clearing the selection also empties the side rail so no stale detail lingers.
    setSelectedAssetId(null);
  };

  const replaceOperationCartWithAssets = (targetAssets: AssetListRow[]) => {
    setCartItemsById(
      targetAssets.reduce<Record<string, AssetOperationCartItem>>((nextItems, asset) => {
        nextItems[asset.id] = buildOperationCartItem(asset);
        return nextItems;
      }, {}),
    );
  };

  const openAssignMoveForAsset = async (asset: AssetListRow) => {
    if (asset.linkedKitCount > 0) {
      await confirmAssignMoveFullKitFromAsset(asset);
      return;
    }

    replaceOperationCartWithAssets([asset]);
    setSelectedAssetId(asset.id);
    setAssignMoveSourceKitId(null);
    setActionPanelOpen(true);
    setPackingPanelOpen(false);
    setKitPanelOpen(false);
    setAssignNextStep(null);
    setActionError(null);
  };

  const openPackingSlipForAsset = (asset: AssetListRow) => {
    replaceOperationCartWithAssets([asset]);
    setSelectedAssetId(asset.id);
    setAssignMoveSourceKitId(null);
    setPackingPanelOpen(true);
    setActionPanelOpen(false);
    setKitPanelOpen(false);
    setPackingError(null);
  };

  const openAssignKitForAsset = (asset: AssetListRow) => {
    if (asset.linkedKitCount > 0) {
      showIndividualKitLockedToast(asset);
      return;
    }

    const shouldUseCurrentSelection = selectedRowIds.length > 1 && selectedRowIds.includes(asset.id);
    if (!shouldUseCurrentSelection) {
      replaceOperationCartWithAssets([asset]);
    }
    setSelectedAssetId(asset.id);
    setKitPanelOpen(true);
    setActionPanelOpen(false);
    setPackingPanelOpen(false);
    setKitError(null);
  };

  const openAssignKitForSelection = () => {
    if (selectedAssets.length === 1 && selectedKitLockedAssets.length === 1) {
      showIndividualKitLockedToast(selectedAssets[0]);
      return;
    }

    setKitPanelOpen(true);
    setActionPanelOpen(false);
    setPackingPanelOpen(false);
    setAssignMoveSourceKitId(null);
    setKitError(null);
  };

  const openAssignMoveForSelection = async () => {
    if (selectedAssets.length === 1 && selectedKitLockedAssets.length === 1) {
      await confirmAssignMoveFullKitFromAsset(selectedAssets[0]);
      return;
    }

    setActionPanelOpen(true);
    setPackingPanelOpen(false);
    setKitPanelOpen(false);
    setAssignMoveSourceKitId(null);
    setAssignNextStep(null);
  };

  const addAssetToCompare = (asset: AssetListRow) =>
    addItems([buildAssetCompareItem(asset)]);

  const handleAssignMove = async (formValue: AssetAssignMoveFormValue) => {
    try {
      setIsSubmittingAction(true);
      const sourceKitIdForFollowUp = assignMoveSourceKitId;
      const result = await assignMoveAssets({
        commandId: crypto.randomUUID(),
        workspaceId: activeWorkspaceId,
        assetIds: selectedRowIds,
        assetSelections: formValue.assetSelections,
        sourceKitId: effectivePackingSourceKitId ?? undefined,
        mode: formValue.mode,
        projectId: formValue.projectId,
        projectUnitId: formValue.projectUnitId,
        departmentId: formValue.departmentId,
        assignedToUserId: formValue.assignedToUserId,
        targetLocationId: formValue.targetLocationId,
        expectedReturnAt: formValue.expectedReturnAt ? new Date(formValue.expectedReturnAt).toISOString() : undefined,
        notes: formValue.notes,
        actorType: "user",
        sourceChannel: "desktop",
      });

      await Promise.all([reload(), refreshProjects()]);
      setActionError(null);
      toast.success(t("assets.toasts.doneTitle"), result.summary);
      if (result.warningSummary) {
        toast.warning(t("assets.toasts.reviewAssignTitle"), result.warningSummary);
      }
      setActionPanelOpen(false);
      if (formValue.mode === "assign" && formValue.projectId) {
        const assignedProject = projects.find((project) => project.id === formValue.projectId);
        setAssignNextStep({
          projectId: formValue.projectId,
          projectName: assignedProject?.name ?? t("assets.selection.thisProject"),
        });
        setAssignMoveSourceKitId(sourceKitIdForFollowUp);
      } else {
        clearOperationCart();
      }
    } catch (nextError) {
      setActionError(getUserFacingErrorMessage(nextError, t("assets.toasts.unableAssignMove")));
    } finally {
      setIsSubmittingAction(false);
    }
  };

  const handleAssignKit = async (formValue: AssignToKitFormValue) => {
    try {
      setIsSubmittingKit(true);

      if (formValue.mode === "new") {
        await createCatalogEntity({
          workspaceId: activeWorkspaceId,
          entityType: "kit",
          code: formValue.code ?? "",
          name: formValue.name ?? "",
          description: formValue.description,
          assetSelections: selectedAssetSelections,
        });
      } else {
        const targetKit = catalog.kits.find((kit) => kit.id === formValue.kitId);
        if (!targetKit) {
          throw new Error(t("assets.assignKit.missingKit", { defaultValue: "El kit seleccionado ya no existe." }));
        }
        // Update REPLACES kit_assets, so resend the full merged membership plus
        // the kit's existing scalar fields to avoid wiping them.
        const merged = mergeKitAssetSelections(targetKit.assetSelections, selectedAssetSelections);
        await updateCatalogEntity({
          workspaceId: activeWorkspaceId,
          entityType: "kit",
          id: targetKit.id,
          code: targetKit.code,
          name: targetKit.name,
          description: targetKit.description || undefined,
          notes: targetKit.notes || undefined,
          assetSelections: merged,
        });
      }

      await Promise.all([reload(), reloadCatalog()]);
      notifyWorkspaceDataChanged();
      setKitError(null);
      toast.success(
        t("assets.assignKit.doneTitle", { defaultValue: "Kit actualizado" }),
        t("assets.assignKit.doneBody", { defaultValue: "Los equipos quedaron amarrados al kit." }),
      );
      setKitPanelOpen(false);
      clearOperationCart();
    } catch (nextError) {
      setKitError(getUserFacingErrorMessage(nextError, t("assets.assignKit.failed", { defaultValue: "No se pudo asignar a kit." })));
    } finally {
      setIsSubmittingKit(false);
    }
  };

  const handleCreatePackingSlip = async (formValue: PackingSlipBuilderDraft) => {
    try {
      setIsSubmittingPacking(true);
      const result = await createPackingSlip({
        commandId: crypto.randomUUID(),
        workspaceId: activeWorkspaceId,
        assetIds: selectedRowIds,
        assetSelections: formValue.assetSelections,
        sourceKitId: assignMoveSourceKitId ?? undefined,
        appendToSlipId: formValue.appendToSlipId,
        purpose: formValue.purpose,
        projectId: formValue.projectId,
        projectUnitId: formValue.projectUnitId,
        departmentId: formValue.departmentId,
        responsibleUserId: formValue.responsibleUserId,
        returnDueAt: formValue.returnDueAt ? new Date(formValue.returnDueAt).toISOString() : undefined,
        notes: formValue.notes,
        actorType: "user",
        sourceChannel: "desktop",
      });

      await Promise.all([reload(), refreshProjects()]);
      writePreference(getActivePackingPreferenceKey(formValue.projectId), result.packingSlipId);
      setPackingError(null);
      toast.success(t("assets.toasts.doneTitle"), result.summary);
      setAssignNextStep(null);
      setPackingPanelOpen(false);
      clearOperationCart();
      navigate(
        formValue.projectId
          ? `/projects/${formValue.projectId}/packing?focus=${encodeURIComponent(result.packingSlipId)}`
          : `/packing-slips?focus=${encodeURIComponent(result.packingSlipId)}`,
      );
    } catch (nextError) {
      setPackingError(getUserFacingErrorMessage(nextError, t("assets.toasts.unableIssueSlip")));
    } finally {
      setIsSubmittingPacking(false);
    }
  };

  const handleReleaseAssignedAssets = async () => {
    const releasableAssets = selectedAssets.filter((asset) => asset.assignedQuantity > 0 && asset.checkedOutQuantity === 0);

    if (!releasableAssets.length) {
      toast.info(
        t("assets.release.noneTitle", { defaultValue: "No hay reservas para liberar" }),
        t("assets.release.noneBody", { defaultValue: "Selecciona equipos asignados al proyecto que todavía no estén fuera en packing." }),
      );
      return;
    }

    const confirmed = await confirm({
      title: t("assets.release.confirmTitle", { defaultValue: "Liberar reservas seleccionadas" }),
      body: t("assets.release.confirmBody", {
        count: releasableAssets.length,
        defaultValue: "Esto quitará estos equipos del proyecto y devolverá sus unidades al inventario disponible.",
      }),
      details: (
        <ul className="confirm-dialog-list">
          {releasableAssets.slice(0, 8).map((asset) => (
            <li key={asset.id}>
              <strong>{asset.code}</strong>
              {asset.name}
            </li>
          ))}
          {releasableAssets.length > 8 ? <li>+{releasableAssets.length - 8}</li> : null}
        </ul>
      ),
      confirmLabel: t("assets.release.confirmAction", { defaultValue: "Liberar reserva" }),
      cancelLabel: t("common.cancel"),
      tone: "default",
    });

    if (!confirmed) {
      return;
    }

    try {
      setIsSubmittingAction(true);
      const result = await assignMoveAssets({
        commandId: crypto.randomUUID(),
        workspaceId: activeWorkspaceId,
        assetIds: releasableAssets.map((asset) => asset.id),
        sourceKitId: effectivePackingSourceKitId ?? undefined,
        mode: "release",
        actorType: "user",
        sourceChannel: "desktop",
      });

      await Promise.all([reload(), refreshProjects()]);
      setAssignNextStep(null);
      setAssignMoveSourceKitId(null);
      setActionError(null);
      setPackingError(null);
      clearOperationCart();
      toast.success(t("assets.toasts.doneTitle"), result.summary);
    } catch (nextError) {
      const message = getUserFacingErrorMessage(
        nextError,
        t("assets.release.failed", { defaultValue: "No se pudo liberar la reserva." }),
      );
      setActionError(message);
      toast.error(t("assets.release.failedTitle", { defaultValue: "No se pudo liberar" }), message);
    } finally {
      setIsSubmittingAction(false);
    }
  };

  const handleSubmitAssetEditor = async (formValue: AssetEditorDraft) => {
    try {
      setIsSubmittingEditor(true);

      if (editorMode === "edit" && editorAssetId) {
        const result = await updateAsset({
          commandId: crypto.randomUUID(),
          workspaceId: activeWorkspaceId,
          assetId: editorAssetId,
          actorType: "user",
          sourceChannel: "desktop",
          isActive: true,
          ...formValue,
        });

        await Promise.all([reload(), refreshProjects(), reloadEditorDetail()]);
        toast.success(t("assets.toasts.doneTitle"), result.summary);
      } else {
        const result = await createAsset({
          commandId: crypto.randomUUID(),
          workspaceId: activeWorkspaceId,
          actorType: "user",
          sourceChannel: "desktop",
          isActive: true,
          ...formValue,
        });

        await Promise.all([reload(), refreshProjects()]);
        setSelectedAssetId(result.assetId);
        toast.success(t("assets.toasts.doneTitle"), result.summary);
      }

      setEditorError(null);
      setEditorMode(null);
    } catch (nextError) {
      setEditorError(getUserFacingErrorMessage(nextError, t("assets.toasts.unableSaveAsset")));
    } finally {
      setIsSubmittingEditor(false);
    }
  };

  const handleArchiveAsset = async () => {
    if (!editorAssetId) {
      return;
    }

    const ok = await confirm({
      title: t("assets.deleteDialog.singleTitle", { defaultValue: "Delete asset?" }),
      body: t("assets.deleteDialog.singleBody", {
        defaultValue: "This removes the asset from active inventory but keeps its audit history.",
      }),
      confirmLabel: t("assets.deleteDialog.confirm", { defaultValue: "Delete asset" }),
      cancelLabel: t("common.cancel"),
      tone: "danger",
    });
    if (!ok) {
      return;
    }

    try {
      setIsArchivingAsset(true);
      const result = await archiveAsset({
        commandId: crypto.randomUUID(),
        workspaceId: activeWorkspaceId,
        assetId: editorAssetId,
        actorType: "user",
        sourceChannel: "desktop",
      });

      await Promise.all([reload(), refreshProjects()]);
      setEditorMode(null);
      setSelectedAssetId(null);
      setEditorError(null);
      toast.success(t("assets.toasts.doneTitle"), result.summary);
    } catch (nextError) {
      setEditorError(getUserFacingErrorMessage(nextError, t("assets.toasts.unableArchive")));
    } finally {
      setIsArchivingAsset(false);
    }
  };

  const handleDeleteSelectedAssets = async () => {
    if (!selectedRowIds.length) {
      return;
    }

    const blockedByUi = selectedAssets.filter(
      (asset) =>
        Boolean(asset.projectId && projectStatusById.get(asset.projectId) !== "Wrapped") ||
        asset.assignedQuantity > 0 ||
        asset.checkedOutQuantity > 0 ||
        asset.custody !== "available" ||
        asset.incidentsOpen > 0,
    );
    if (blockedByUi.length) {
      toast.error(
        t("assets.deleteDialog.blockedTitle", { defaultValue: "Some assets cannot be deleted yet" }),
        [
          t("assets.deleteDialog.blockedBody", {
            defaultValue: "Return assigned assets, resolve incidents, and wrap active projects before deleting.",
          }),
          blockedByUi.slice(0, 3).map((asset) => asset.code || asset.name).join(", "),
          blockedByUi.length > 3 ? `+${blockedByUi.length - 3}` : "",
        ].filter(Boolean).join(" "),
      );
      return;
    }

    const ok = await confirm({
      title: t("assets.deleteDialog.batchTitle", {
        count: selectedRowIds.length,
        defaultValue: "Delete selected assets?",
      }),
      body: t("assets.deleteDialog.batchBody", {
        count: selectedRowIds.length,
        defaultValue: "This removes the selected assets from active inventory but keeps their audit history.",
      }),
      details: (
        <ul className="confirm-dialog-list">
          {selectedAssets.slice(0, 6).map((asset) => (
            <li key={asset.id}>{asset.code ? `${asset.code} · ${asset.name}` : asset.name}</li>
          ))}
          {selectedAssets.length > 6 ? <li>+{selectedAssets.length - 6}</li> : null}
        </ul>
      ),
      confirmLabel: t("assets.deleteDialog.confirmBatch", { defaultValue: "Delete selected" }),
      cancelLabel: t("common.cancel"),
      tone: "danger",
    });
    if (!ok) {
      return;
    }

    try {
      setIsArchivingAsset(true);
      const result = await archiveAssets({
        commandId: crypto.randomUUID(),
        workspaceId: activeWorkspaceId,
        assetIds: selectedRowIds,
        actorType: "user",
        sourceChannel: "desktop",
      });
      await Promise.all([reload(), refreshProjects()]);
      clearOperationCart();
      setSelectedAssetId(null);
      toast.success(t("assets.toasts.doneTitle"), result.summary);
    } catch (nextError) {
      toast.error(
        t("assets.deleteDialog.failedTitle", { defaultValue: "Could not delete assets" }),
        getUserFacingErrorMessage(nextError, t("assets.deleteDialog.failedBody", { defaultValue: "Review assignments and try again." })),
      );
    } finally {
      setIsArchivingAsset(false);
    }
  };

  const handleDeleteAssetRow = async (asset: AssetListRow) => {
    const projectStatus = asset.projectId ? projectStatusById.get(asset.projectId) : null;
    const isBlocked =
      Boolean(asset.projectId && projectStatus !== "Wrapped") ||
      asset.assignedQuantity > 0 ||
      asset.checkedOutQuantity > 0 ||
      asset.custody !== "available" ||
      asset.incidentsOpen > 0;
    if (isBlocked) {
      toast.error(
        t("assets.deleteDialog.blockedTitle", { defaultValue: "Asset cannot be deleted yet" }),
        t("assets.deleteDialog.blockedBody", {
          defaultValue: "Return assigned assets, resolve incidents, and wrap active projects before deleting.",
        }),
      );
      return;
    }

    const ok = await confirm({
      title: t("assets.deleteDialog.singleTitle", { defaultValue: "Delete asset?" }),
      body: t("assets.deleteDialog.singleBody", {
        defaultValue: "This removes the asset from active inventory but keeps its audit history.",
      }),
      details: (
        <ul className="confirm-dialog-list">
          <li>{asset.code ? `${asset.code} · ${asset.name}` : asset.name}</li>
        </ul>
      ),
      confirmLabel: t("assets.deleteDialog.confirm", { defaultValue: "Delete asset" }),
      cancelLabel: t("common.cancel"),
      tone: "danger",
    });
    if (!ok) {
      return;
    }

    try {
      setIsArchivingAsset(true);
      const result = await archiveAssets({
        commandId: crypto.randomUUID(),
        workspaceId: activeWorkspaceId,
        assetIds: [asset.id],
        actorType: "user",
        sourceChannel: "desktop",
      });
      await Promise.all([reload(), refreshProjects()]);
      if (selectedAssetId === asset.id) {
        setSelectedAssetId(null);
      }
      removeFromCart(asset.id);
      toast.success(t("assets.toasts.doneTitle"), result.summary);
    } catch (nextError) {
      toast.error(
        t("assets.deleteDialog.failedTitle", { defaultValue: "Could not delete asset" }),
        getUserFacingErrorMessage(nextError, t("assets.deleteDialog.failedBody", { defaultValue: "Review assignments and try again." })),
      );
    } finally {
      setIsArchivingAsset(false);
    }
  };

  const handleLoadDuplicateAudit = async () => {
    try {
      setIsLoadingDuplicateAudit(true);
      const preview = await getAssetDuplicateAudit({ workspaceId: activeWorkspaceId });
      setDuplicateAudit(preview);
      if (!preview.summary.totalGroups) {
        toast.success(
          t("assets.duplicates.noneTitle", { defaultValue: "No se detectaron duplicados claros" }),
          t("assets.duplicates.noneBody", { defaultValue: "El inventario activo no tiene grupos obvios para limpiar." }),
        );
      }
    } catch (nextError) {
      toast.error(
        t("assets.duplicates.failedTitle", { defaultValue: "No se pudo auditar duplicados" }),
        getUserFacingErrorMessage(nextError, t("assets.duplicates.failedBody", { defaultValue: "Inténtalo de nuevo después de sincronizar." })),
      );
    } finally {
      setIsLoadingDuplicateAudit(false);
    }
  };

  const handleApplyDuplicateAudit = async (targetGroups: AssetDuplicateAuditGroup[] = duplicateAuditApplicableGroups) => {
    if (!targetGroups.length) {
      return;
    }

    const reconcileCount = targetGroups.filter((group) => group.strategy === "reconcile_quantity").length;
    const archiveCount = targetGroups.reduce((total, group) => total + group.duplicateAssetIds.length, 0);
    const isSingleGroup = targetGroups.length === 1;
    const ok = await confirm({
      title: isSingleGroup
        ? t("assets.duplicates.applySingleTitle", {
            defaultValue: "Aplicar limpieza segura a este grupo?",
          })
        : t("assets.duplicates.applyTitle", {
            count: targetGroups.length,
            defaultValue: "Limpiar duplicados seguros?",
          }),
      body: t("assets.duplicates.applyBody", {
        groups: targetGroups.length,
        archiveCount,
        reconcileCount,
        defaultValue: "Se archivarán duplicados seguros y, cuando sean stock sin serial, se consolidará la cantidad en el equipo principal. Los grupos con dudas no se tocarán.",
      }),
      details: (
        <ul className="confirm-dialog-list">
          {targetGroups.slice(0, 6).map((group) => {
            const canonical = group.items.find((item) => item.id === group.canonicalAssetId);
            return (
              <li key={group.id}>
                {canonical?.code ?? "—"} · {canonical?.name ?? t("assets.duplicates.assetFallback", { defaultValue: "Equipo" })} ·{" "}
                {group.strategy === "reconcile_quantity"
                  ? t("assets.duplicates.reconcileShort", {
                      quantity: group.totalQuantityAfter ?? 0,
                      defaultValue: `stock → ${group.totalQuantityAfter ?? 0}`,
                    })
                  : t("assets.duplicates.archiveShort", {
                      count: group.duplicateAssetIds.length,
                      defaultValue: `${group.duplicateAssetIds.length} duplicados`,
                    })}
              </li>
            );
          })}
          {targetGroups.length > 6 ? <li>+{targetGroups.length - 6}</li> : null}
        </ul>
      ),
      confirmLabel: isSingleGroup
        ? t("assets.duplicates.applySingleConfirm", { defaultValue: "Aplicar a este grupo" })
        : t("assets.duplicates.applyConfirm", { defaultValue: "Aplicar limpieza segura" }),
      cancelLabel: t("common.cancel"),
      tone: "danger",
    });
    if (!ok) {
      return;
    }

    try {
      setIsApplyingDuplicateAudit(true);
      const result = await applyAssetDuplicateAudit({
        commandId: crypto.randomUUID(),
        workspaceId: activeWorkspaceId,
        groupIds: targetGroups.map((group) => group.id),
        actorType: "user",
        sourceChannel: "desktop",
      });
      await Promise.all([reload(), refreshProjects()]);
      const nextPreview = await getAssetDuplicateAudit({ workspaceId: activeWorkspaceId });
      setDuplicateAudit(nextPreview);
      clearOperationCart();
      setSelectedAssetId(null);
      toast.success(t("assets.toasts.doneTitle"), result.summary);
    } catch (nextError) {
      toast.error(
        t("assets.duplicates.applyFailedTitle", { defaultValue: "No se pudo limpiar duplicados" }),
        getUserFacingErrorMessage(nextError, t("assets.duplicates.applyFailedBody", { defaultValue: "Revisa blockers, sincroniza y vuelve a auditar." })),
      );
    } finally {
      setIsApplyingDuplicateAudit(false);
    }
  };

  const handleReconcileCsvQuantities = async () => {
    if (!csvImportPreview || !csvReconciliationCandidates.length) {
      return;
    }

    const ok = await confirm({
      title: t("assets.reconciliation.dialogTitle", {
        count: csvReconciliationCandidates.length,
        defaultValue: "Reconcile inventory quantities?",
      }),
      body: t("assets.reconciliation.dialogBody", {
        count: csvReconciliationCandidates.length,
        fileName: csvImportPreview.fileName,
        defaultValue: "This updates existing asset quantities from the CSV without creating duplicate assets.",
      }),
      details: (
        <ul className="confirm-dialog-list">
          {csvReconciliationCandidates.slice(0, 6).map((match) => (
            <li key={match.assetId}>
              {match.code}: {match.existingStock} → {match.csvStock}
            </li>
          ))}
          {csvReconciliationCandidates.length > 6 ? <li>+{csvReconciliationCandidates.length - 6}</li> : null}
        </ul>
      ),
      confirmLabel: t("assets.reconciliation.confirm", { defaultValue: "Apply reconciliation" }),
      cancelLabel: t("common.cancel"),
      tone: "default",
    });
    if (!ok) {
      return;
    }

    try {
      setIsReconcilingAssets(true);
      const result = await reconcileAssetQuantities({
        commandId: crypto.randomUUID(),
        workspaceId: activeWorkspaceId,
        sourceLabel: csvImportPreview.fileName,
        rows: csvReconciliationCandidates.map((match) => ({
          assetId: match.assetId,
          totalQuantity: match.csvStock,
          reason: `CSV ${csvImportPreview.fileName}: ${match.existingStock} -> ${match.csvStock}`,
        })),
        actorType: "user",
        sourceChannel: "desktop",
      });
      await Promise.all([reload(), refreshProjects()]);
      setCsvImportPreview((current) =>
        current
          ? {
              ...current,
              existingMatches: current.existingMatches.map((match) =>
                csvReconciliationCandidates.some((candidate) => candidate.assetId === match.assetId)
                  ? { ...match, existingStock: match.csvStock }
                  : match,
              ),
            }
          : current,
      );
      toast.success(t("assets.reconciliation.doneTitle", { defaultValue: "Inventory reconciled" }), result.summary);
    } catch (nextError) {
      toast.error(
        t("assets.reconciliation.failedTitle", { defaultValue: "Could not reconcile inventory" }),
        getUserFacingErrorMessage(nextError, t("assets.reconciliation.failedBody", { defaultValue: "Review active assignments and try again." })),
      );
    } finally {
      setIsReconcilingAssets(false);
    }
  };

  const handleImportCsvFile = async (file: File | null) => {
    if (!file) {
      return;
    }

    try {
      setEditorError(null);

      const csvText = await file.text();
      setCsvImportPreview(buildAssetCsvPreview({ assets, catalog, csvText, fileName: file.name }));
      setCsvImportProgress(null);
      setCsvShowAllRows(false);
    } catch (error) {
      setCsvImportPreview(null);
      setCsvImportProgress(null);
      setEditorError(getUserFacingErrorMessage(error, t("assets.csv.importFailed")));
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleConfirmCsvImport = async (mode: "all" | "ready" = "all") => {
    if (!csvImportPreview) {
      return;
    }

    try {
      setIsImportingAssets(true);
      setEditorError(null);

      const existingCodes = new Set(assets.map((asset) => asset.code.trim().toUpperCase()).filter(Boolean));
      const existingSerials = new Set(assets.map((asset) => asset.serialNumber.trim().toUpperCase()).filter((value) => value && value !== "—"));
      const readyRowNumbers =
        mode === "ready"
          ? new Set((csvDerivedSummary?.readyDrafts ?? []).map((draft) => draft.importRowNumber))
          : null;
      let importedCount = 0;
      let skippedDuplicateCount = 0;
      let skippedReviewCount = 0;
      let processedCount = 0;
      const failedRows: AssetCsvImportProgress["failedRows"] = [];
      const totalRows = csvImportPreview.drafts.length;
      const liveRefreshEveryRows = 25;
      const updateProgress = (patch: Partial<AssetCsvImportProgress>) =>
        setCsvImportProgress({
          status: "running",
          fileName: csvImportPreview.fileName,
          totalRows,
          processedRows: processedCount,
          importedRows: importedCount,
          skippedDuplicateRows: skippedDuplicateCount,
          skippedReviewRows: skippedReviewCount,
          failedRows: [...failedRows],
          ...patch,
        });

      updateProgress({});

      for (const draft of csvImportPreview.drafts) {
        const { importRowNumber, importWarnings: _importWarnings, ...assetDraft } = draft;
        const normalizedCode = assetDraft.internalCode.trim().toUpperCase();
        const normalizedSerial = assetDraft.serialNumber.trim().toUpperCase();

        if (readyRowNumbers && !readyRowNumbers.has(importRowNumber)) {
          skippedReviewCount += 1;
          processedCount += 1;
          updateProgress({});
          continue;
        }

        if (
          existingCodes.has(normalizedCode) ||
          (normalizedSerial && existingSerials.has(normalizedSerial))
        ) {
          skippedDuplicateCount += 1;
          processedCount += 1;
          updateProgress({});
          continue;
        }

        let draftToCreate = assetDraft;
        let importedCode = normalizedCode;
        let lastImportError: unknown = null;
        let rowWasImported = false;

        for (let attempt = 0; attempt <= ASSET_CSV_CODE_DECONFLICT_MAX_ATTEMPTS; attempt += 1) {
          try {
            await createAsset({
              commandId: crypto.randomUUID(),
              workspaceId: activeWorkspaceId,
              actorType: "user",
              sourceChannel: "desktop",
              isActive: true,
              ...draftToCreate,
            });
            rowWasImported = true;
            break;
          } catch (error) {
            lastImportError = error;

            if (!isAssetInternalCodeDuplicateError(error)) {
              break;
            }

            if (attempt === ASSET_CSV_CODE_DECONFLICT_MAX_ATTEMPTS) {
              break;
            }

            const fallbackCode = createDeconflictedAssetCsvCode(normalizedCode, existingCodes);
            importedCode = fallbackCode;
            draftToCreate = {
              ...assetDraft,
              internalCode: fallbackCode,
              notes: joinCsvNotes([
                assetDraft.notes,
                `Import deconflicted code from ${assetDraft.internalCode} to ${fallbackCode} because the original code already existed locally but was not visible as an import duplicate.`,
              ]),
            };
          }
        }

        if (rowWasImported) {
          importedCount += 1;
          processedCount += 1;
          existingCodes.add(importedCode);
          if (normalizedSerial) {
            existingSerials.add(normalizedSerial);
          }
          updateProgress({});
          if (importedCount % liveRefreshEveryRows === 0) {
            reload();
          }
          continue;
        }

        const message = getErrorMessage(lastImportError) || t("assets.csv.unknownImportError");
        failedRows.push({ rowNumber: importRowNumber, message });
        processedCount += 1;
        updateProgress({});
      }

      updateProgress({
        status: "completed",
        processedRows: processedCount,
      });

      await Promise.all([reload(), refreshProjects()]);
      if (readyRowNumbers && skippedReviewCount) {
        setCsvImportPreview((current) =>
          current
            ? {
                ...current,
                drafts: current.drafts.filter((draft) => !readyRowNumbers.has(draft.importRowNumber)),
              }
            : current,
        );
        setCsvShowAllRows(false);
      } else {
        setCsvImportPreview(null);
        setCsvShowAllRows(false);
      }
      toast.success(
        t("assets.csv.importedTitle"),
        [
          t("assets.csv.importedSummary", {
            count: importedCount,
            fileName: csvImportPreview.fileName,
          }),
          csvImportPreview.summary.duplicateRows
            ? t("assets.csv.mergedRows", { count: csvImportPreview.summary.duplicateRows })
            : "",
          skippedDuplicateCount ? t("assets.csv.skippedExisting", { count: skippedDuplicateCount }) : "",
          skippedReviewCount ? t("assets.csv.leftForReview", { count: skippedReviewCount }) : "",
          failedRows.length ? t("assets.csv.skippedFailed", { count: failedRows.length }) : "",
        ].filter(Boolean).join(" "),
      );
    } catch (error) {
      setEditorError(getUserFacingErrorMessage(error, t("assets.csv.importFailed")));
    } finally {
      setIsImportingAssets(false);
    }
  };

  const handleCopyCsvIssueReport = async () => {
    if (!csvImportPreview) {
      return;
    }

    await copyToClipboard(buildAssetCsvIssueReport(csvImportPreview));
    setCsvReportCopied(true);
    window.setTimeout(() => setCsvReportCopied(false), 1800);
  };

  const updateCsvDraft = (importRowNumber: number, patch: Partial<AssetCsvDraft>) => {
    setCsvImportPreview((current) => {
      if (!current) {
        return current;
      }

      return {
        ...current,
        drafts: current.drafts.map((draft) => {
          if (draft.importRowNumber !== importRowNumber) {
            return draft;
          }

          const importWarnings = (draft.importWarnings ?? []).filter((warning) => {
            if ("name" in patch && warning === "Asset name is missing.") {
              return false;
            }

            if ("internalCode" in patch && warning === "Asset code is missing.") {
              return false;
            }

            if ("totalQuantity" in patch && warning.startsWith("Quantity could not be read.")) {
              return false;
            }

            if ("purchasePrice" in patch && warning.startsWith("Purchase price could not be read")) {
              return false;
            }

            if ("additionalCosts" in patch && warning.startsWith("Additional costs could not be read")) {
              return false;
            }

            if ("currentBookValue" in patch && warning.startsWith("Current value could not be read")) {
              return false;
            }

            return true;
          });

          return {
            ...draft,
            ...patch,
            importWarnings,
          };
        }),
      };
    });
  };

  const handleCsvTextEdit =
    (importRowNumber: number, field: keyof Pick<AssetCsvDraft, "name" | "internalCode" | "serialNumber">) =>
    (event: ChangeEvent<HTMLInputElement>) => {
      const value = field === "internalCode" ? event.target.value.toUpperCase() : event.target.value;
      updateCsvDraft(importRowNumber, { [field]: value } as Partial<AssetCsvDraft>);
    };

  const handleCsvSelectEdit =
    (importRowNumber: number, field: keyof Pick<AssetCsvDraft, "categoryId" | "defaultLocationId">) =>
    (event: ChangeEvent<HTMLSelectElement>) => {
      updateCsvDraft(importRowNumber, { [field]: event.target.value || undefined } as Partial<AssetCsvDraft>);
    };

  const handleCsvQuantityEdit = (importRowNumber: number) => (event: ChangeEvent<HTMLInputElement>) => {
    const parsedQuantity = Number.parseInt(event.target.value, 10);
    updateCsvDraft(importRowNumber, {
      totalQuantity: Number.isInteger(parsedQuantity) ? parsedQuantity : 0,
    });
  };

  const handleCsvNotesEdit = (importRowNumber: number) => (event: ChangeEvent<HTMLTextAreaElement>) => {
    updateCsvDraft(importRowNumber, { notes: event.target.value });
  };

  const projectLabelById = useMemo(
    () =>
      new Map(
        projects.map((project) => [
          project.id,
          {
            code: project.code,
            name: project.name,
          },
        ] as const),
      ),
    [projects],
  );

  const assetColumns = useMemo(
    () => [
      {
        key: "asset",
        label: t("assets.columns.asset"),
        width: 280,
        minWidth: 220,
        render: (row: (typeof assets)[number]) => (
          <div className="identity-cell">
            <span className="identity-title">
              <span className="identity-title-text">{row.name}</span>
              {row.linkedKitCount ? (
                <span
                  aria-label={t("assets.inKit", { codes: formatAssetKitMembership(row) })}
                  className="asset-kit-inline-indicator"
                  data-tooltip={t("assets.inKit", { codes: formatAssetKitMembership(row) })}
                >
                  <Boxes size={12} strokeWidth={2} />
                </span>
              ) : null}
            </span>
            <span className="identity-meta">{row.code}</span>
          </div>
        ),
      },
      {
        key: "kit",
        label: t("assets.columns.kit"),
        width: 170,
        minWidth: 140,
        render: (row: (typeof assets)[number]) =>
          row.linkedKitCount ? (
            <span className="asset-kit-cell" data-tooltip={formatAssetKitMembership(row)}>
              <Boxes size={13} strokeWidth={2} />
              <span>{formatAssetKitMembership(row)}</span>
            </span>
          ) : (
            <span className="identity-meta">—</span>
          ),
      },
      { key: "category", label: t("assets.columns.category"), width: 160, minWidth: 132, render: (row: (typeof assets)[number]) => row.category },
      {
        key: "quantity",
        label: t("assets.columns.stock"),
        width: 188,
        minWidth: 164,
        render: (row: (typeof assets)[number]) => (
          <span className="stock-inline-text">
            {formatAssetStockInline({
              availableQuantity: row.quantity,
              assignedQuantity: row.assignedQuantity,
              checkedOutQuantity: row.checkedOutQuantity,
            }, t)}
          </span>
        ),
      },
      { key: "tracking", label: t("assets.columns.tracking"), width: 110, minWidth: 96, render: (row: (typeof assets)[number]) => row.tracking },
      {
        key: "status",
        label: t("assets.columns.status"),
        width: 162,
        minWidth: 136,
        render: (row: (typeof assets)[number]) => {
          const presented = presentAssetStatus(row.status, t);
          const projectLabel = row.projectId ? projectLabelById.get(row.projectId) : null;
          const projectContext = projectLabel?.code || (row.project && row.project !== "—" ? row.project : null);
          const contextualLabel =
            projectContext && row.status === "Assigned"
              ? t("assets.status.assignedToProject", { project: projectContext })
              : projectContext && row.status === "Checked out"
                ? t("assets.status.checkedOutToProject", { project: projectContext })
                : presented.label;

          return <StatusBadge tone={presented.tone}>{contextualLabel}</StatusBadge>;
        },
      },
      {
        key: "condition",
        label: t("assets.columns.condition"),
        width: 120,
        minWidth: 100,
        render: (row: (typeof assets)[number]) => {
          const presented = presentAssetCondition(row.condition, t);
          return <StatusBadge tone={presented.tone}>{presented.label}</StatusBadge>;
        },
      },
      {
        // What this asset is still missing, as its own column. It used to be
        // folded into Condition, which meant 175 assets read as "go inspect
        // this" when the only thing wrong was an empty field — and the ones
        // that genuinely needed inspecting were indistinguishable.
        key: "pendingFields",
        label: t("assets.columns.pending"),
        width: 150,
        minWidth: 120,
        render: (row: (typeof assets)[number]) =>
          row.pendingFields.length ? (
            <span className="asset-pending-chips">
              {row.pendingFields.map((field) => (
                <StatusBadge key={field} tone="warning">
                  {t(`assets.pendingFields.${field}`, { defaultValue: field })}
                </StatusBadge>
              ))}
            </span>
          ) : (
            "—"
          ),
      },
      {
        // What the object is missing, next to what its record is missing. A
        // technician looking at an incomplete piece of equipment sees it
        // working and files it as fine; this is the column that disagrees.
        key: "missingParts",
        label: t("assets.columns.missingParts", { defaultValue: "Le falta" }),
        width: 160,
        minWidth: 120,
        render: (row: (typeof assets)[number]) =>
          row.missingParts.length ? (
            <span className="asset-pending-chips">
              {row.missingParts.map((part) => (
                <StatusBadge key={part} tone="critical">
                  {part}
                </StatusBadge>
              ))}
            </span>
          ) : (
            "—"
          ),
      },
      { key: "custody", label: t("assets.columns.custody"), width: 112, minWidth: 96, render: (row: (typeof assets)[number]) => cleanDisplay(row.custody) },
      { key: "location", label: t("assets.columns.location"), width: 190, minWidth: 150, render: (row: (typeof assets)[number]) => row.location },
      { key: "project", label: t("assets.columns.project"), width: 170, minWidth: 140, render: (row: (typeof assets)[number]) => row.project },
      { key: "projectUnit", label: t("assets.columns.unit"), width: 150, minWidth: 124, render: (row: (typeof assets)[number]) => row.projectUnit },
      { key: "currentDepartment", label: t("assets.columns.currentDepartment", { defaultValue: "Departamento asignado" }), width: 172, minWidth: 140, render: (row: (typeof assets)[number]) => row.currentDepartment },
      { key: "responsible", label: t("assets.columns.responsible"), width: 160, minWidth: 132, render: (row: (typeof assets)[number]) => row.responsible },
      { key: "serialNumber", label: t("assets.columns.serial"), width: 150, minWidth: 120, render: (row: (typeof assets)[number]) => row.serialNumber },
      { key: "qrCode", label: t("assets.columns.qr"), width: 130, minWidth: 108, render: (row: (typeof assets)[number]) => row.qrCode },
      { key: "purchasePrice", label: t("assets.columns.purchasePrice"), align: "right" as const, width: 132, minWidth: 112, render: (row: (typeof assets)[number]) => row.purchasePrice },
      { key: "additionalCosts", label: t("assets.columns.additionalCosts"), align: "right" as const, width: 140, minWidth: 120, render: (row: (typeof assets)[number]) => row.additionalCosts },
      { key: "currentBookValue", label: t("assets.columns.currentValue"), align: "right" as const, width: 132, minWidth: 112, render: (row: (typeof assets)[number]) => row.currentBookValue },
      { key: "replacementValue", label: t("assets.columns.replacementValue"), align: "right" as const, width: 148, minWidth: 124, render: (row: (typeof assets)[number]) => row.replacementValue },
      { key: "warehouseSlot", label: t("assets.columns.warehouse"), width: 126, minWidth: 108, render: (row: (typeof assets)[number]) => row.warehouseSlot },
      { key: "folderPath", label: t("assets.columns.folderPath"), width: 250, minWidth: 200, render: (row: (typeof assets)[number]) => row.folderPath },
      { key: "hasAccessories", label: t("assets.columns.accessories"), width: 110, minWidth: 96, render: (row: (typeof assets)[number]) => cleanDisplay(row.hasAccessories) },
      { key: "source", label: t("assets.columns.source"), width: 176, minWidth: 150, render: (row: (typeof assets)[number]) => row.source },
      { key: "incidents", label: t("assets.columns.openIssues"), align: "right" as const, width: 96, minWidth: 84, render: (row: (typeof assets)[number]) => row.incidentsOpen },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [assets, projectLabelById, t],
  );

  return (
    <div className="page-stack assets-page-stack">
      <SectionHeader
        title={isProjectMode ? t("assets.titleProject") : t("assets.title")}
      />

      {!isProjectMode ? <InventoryResetDialog /> : null}

      {error ? <div className="empty-state">{t("assets.unavailable", { message: error })}</div> : null}
      {!error && isLoading ? (
        <SurfaceCard title={isProjectMode ? t("assets.titleProject") : t("assets.cardTitle")}>
          <TableSkeleton
            body={isProjectMode ? t("assets.loadingProject") : t("assets.loadingGlobal")}
            columns={6}
          />
        </SurfaceCard>
      ) : null}

      {catalogError ? <div className="action-feedback action-feedback-error">{t("assets.catalogUnavailable", { message: catalogError })}</div> : null}
      {assignNextStep && selectedRowIds.length ? (
        <div className="selection-action-bar asset-next-step-bar">
          <div className="selection-action-copy">
            <span className="selection-action-title">{t("assets.selection.readyTitle")}</span>
            <span className="selection-action-subtitle">
              {t("assets.selection.readyBody", { project: assignNextStep.projectName })}
            </span>
          </div>
          <div className="selection-action-buttons">
            <button
              className="action-primary-button action-row-button"
              onClick={() => {
                setPackingPanelOpen(true);
                setActionPanelOpen(false);
                setPackingError(null);
              }}
              type="button"
            >
              <ClipboardList size={14} />
              <span>{t("assets.selection.createSlip")}</span>
            </button>
            <button
              className="ghost-control action-row-button"
              onClick={() => navigate(`/projects/${assignNextStep.projectId}/assets`)}
              type="button"
            >
              {t("assets.selection.openProjectAssets")}
            </button>
          </div>
        </div>
      ) : null}
      {editorError && !editorMode ? <div className="action-feedback action-feedback-error">{editorError}</div> : null}
      {!isProjectMode ? (
        <input
          ref={fileInputRef}
          accept=".csv,text/csv"
          hidden
          onChange={(event) => void handleImportCsvFile(event.target.files?.[0] ?? null)}
          type="file"
        />
      ) : null}
      {!error && !isLoading && isProjectMode ? (
        <section className={`project-assets-command-card${showProjectAssetEmptyState ? " is-empty" : ""}`} aria-label={t("assets.projectInventory.aria")}>
          <div className="project-assets-command-copy">
            <span>{t("assets.projectInventory.eyebrow")}</span>
            <strong>{projectName ?? t("assets.projectInventory.fallbackName")}</strong>
          </div>

          <div className="project-assets-command-metrics">
            <div className="project-assets-command-metric">
              <span>{t("assets.projectInventory.metrics.assets")}</span>
              <strong>{t("assets.projectInventory.metrics.assetsValue", {
                records: projectAssetSummary.assetCount,
                units: projectAssetSummary.totalUnits,
              })}</strong>
            </div>
            <div className="project-assets-command-metric">
              <span>{t("assets.projectInventory.metrics.ready")}</span>
              <strong>{projectAssetSummary.assignedUnits}</strong>
            </div>
            <div className="project-assets-command-metric">
              <span>{t("assets.projectInventory.metrics.out")}</span>
              <strong>{projectAssetSummary.checkedOutUnits}</strong>
            </div>
            <div className={`project-assets-command-metric${projectAssetSummary.openIncidents ? " is-warning" : " is-ok"}`}>
              <span>{t("assets.projectInventory.metrics.incidents")}</span>
              <strong>{projectAssetSummary.openIncidents}</strong>
            </div>
            <div className={`project-assets-command-metric${projectAssetSummary.lockedKitCount ? " is-warning" : ""}`}>
              <span>{t("assets.projectInventory.metrics.kits")}</span>
              <strong>{projectAssetSummary.lockedKitCount}</strong>
            </div>
          </div>

          <div className="project-assets-command-actions">
            <button
              className="action-primary-button action-row-button"
              onClick={() =>
                navigate("/assets", {
                  state: {
                    assignProjectId: projectId ?? undefined,
                    assignProjectName: projectName ?? undefined,
                  } satisfies AssetsRouteState,
                })
              }
              type="button"
            >
              <Plus size={14} />
              <span>{t("assets.projectActions.assignAssets")}</span>
            </button>
            <button
              className="action-primary-button action-row-button project-assets-secondary-action"
              aria-disabled={!selectedRowIds.length || Boolean(selectedDepartmentScopeTooltip)}
              data-tooltip={!selectedRowIds.length ? t("assets.projectActions.selectToEdit") : selectedDepartmentScopeTooltip ?? undefined}
              onClick={() => {
                if (selectedRowIds.length && !selectedDepartmentScopeTooltip) {
                  setPackingPanelOpen(true);
                  setActionPanelOpen(false);
                  setPackingError(null);
                }
              }}
              type="button"
            >
              <ClipboardList size={14} />
              <span>{t("assets.projectInventory.actions.packing")}</span>
            </button>
            <button
              className="action-primary-button action-row-button project-assets-secondary-action"
              onClick={() => navigate(`/projects/${projectId}/packing`)}
              type="button"
            >
              {t("assets.projectInventory.actions.returns")}
            </button>
          </div>

          {!showProjectAssetEmptyState ? (
            <div className="project-assets-command-footnote">
              <span>{t("assets.projectInventory.unitsAndOwners", {
                units: projectAssetSummary.unitCount,
                owners: projectAssetSummary.responsibleCount,
              })}</span>
              <span>{t("assets.projectInventory.selectionHint", { count: selectedRowIds.length })}</span>
            </div>
          ) : null}
        </section>
      ) : null}

      {!error && !isLoading && isProjectMode && projectDepartmentTabs.length > 1 ? (
        <div className="project-assets-department-tabs" role="tablist" aria-label={t("assets.projectDepartments.aria", { defaultValue: "Departamentos del proyecto" })}>
          {projectDepartmentTabs.map((tab) => {
            const active = tab.id === activeProjectDepartmentId;
            return (
              <button
                key={tab.id}
                aria-selected={active}
                className={`project-assets-department-tab${active ? " is-active" : ""}`}
                onClick={() => {
                  setActiveProjectDepartmentId(tab.id);
                  clearOperationCart();
                }}
                role="tab"
                type="button"
              >
                <span className="project-assets-department-tab-label">{tab.label}</span>
                <span className="project-assets-department-tab-counts">
                  {t("assets.projectDepartments.tabCounts", {
                    assets: tab.assetCount,
                    assigned: tab.assignedUnits,
                    out: tab.checkedOutUnits,
                    incidents: tab.openIncidents,
                    defaultValue: "{{assets}} eq · {{assigned}} asig · {{out}} fuera · {{incidents}} inc.",
                  })}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {showGlobalAssetLanding ? (
        <section className="asset-empty-landing" aria-label={t("assets.empty.globalTitle")}>
          <div className="asset-empty-landing-copy">
            <span className="asset-empty-landing-kicker">{t("assets.empty.globalKicker")}</span>
            <h2>{t("assets.empty.globalTitle")}</h2>
            <p>{t("assets.empty.globalBody")}</p>
          </div>
          <div className="asset-empty-landing-steps">
            {assetEmptyTips("assets.empty.tipsGlobal").map((tip, index) => (
              <span key={tip}>
                <strong>{index + 1}</strong>
                {tip}
              </span>
            ))}
          </div>
          <div className="asset-empty-landing-actions">
            <button
              className="asset-create-button action-row-button"
              onClick={() => {
                setEditorMode("create");
                setEditorError(null);
              }}
              type="button"
            >
              <Plus size={14} />
              <span>{t("assets.empty.globalAction")}</span>
            </button>
            <button
              className="ghost-control action-row-button"
              disabled={isImportingAssets}
              onClick={() => fileInputRef.current?.click()}
              type="button"
            >
              <Import size={14} />
              <span>{isImportingAssets ? t("assets.importing") : t("assets.importCsv")}</span>
            </button>
            <button className="ghost-control action-row-button" onClick={() => navigate("/catalog")} type="button">
              {t("assets.empty.openCatalog")}
            </button>
          </div>
        </section>
      ) : null}

      {actionPanelOpen && selectedRowIds.length ? (
        <ModalShell
          onClose={() => {
            setActionPanelOpen(false);
            setAssignMoveSourceKitId(null);
            setActionError(null);
          }}
          width={1080}
          className="asset-operation-modal-shell"
        >
          <AssetAssignMovePanel
            defaultProjectId={isProjectMode ? projectId ?? null : null}
            departments={catalog.departments}
            error={actionError}
            initialAssetSelections={selectedAssetSelections}
            isSubmitting={isSubmittingAction}
            locations={catalog.locations}
            onAssetSelectionsChange={updateCartSelections}
            onClose={() => {
              setActionPanelOpen(false);
              setAssignMoveSourceKitId(null);
              setActionError(null);
            }}
            onSubmit={handleAssignMove}
            projects={projects}
            selectedAssets={selectedAssets}
            selectedCount={selectedRowIds.length}
            users={catalog.users}
          />
        </ModalShell>
      ) : null}

      {kitPanelOpen && selectedRowIds.length ? (
        <ModalShell
          onClose={() => {
            setKitPanelOpen(false);
            setKitError(null);
          }}
          width={760}
          className="asset-operation-modal-shell"
        >
          <AssignToKitPanel
            error={kitError}
            isSubmitting={isSubmittingKit}
            kits={catalog.kits}
            onClose={() => {
              setKitPanelOpen(false);
              setKitError(null);
            }}
            onSubmit={handleAssignKit}
            selectedAssets={selectedAssets.map((asset) => ({
              id: asset.id,
              name: asset.name,
              code: asset.code,
              quantity: asset.requestedQuantity,
            }))}
            selectedCount={selectedRowIds.length}
          />
        </ModalShell>
      ) : null}

      {packingPanelOpen && selectedRowIds.length ? (
        <ModalShell
          onClose={() => {
            setPackingPanelOpen(false);
            setPackingError(null);
          }}
          width={820}
          className="asset-operation-modal-shell"
        >
          <PackingSlipBuilderPanel
            defaultDepartmentId={packingDefaultDepartmentId}
            defaultProjectId={packingDefaultProjectId}
            departments={catalog.departments}
            error={packingError}
            initialAssetSelections={selectedAssetSelections}
            isSubmitting={isSubmittingPacking}
            onAssetSelectionsChange={updateCartSelections}
            openSlips={packingSlips}
            onClose={() => {
              setPackingPanelOpen(false);
              setPackingError(null);
            }}
            onSubmit={handleCreatePackingSlip}
            projects={projects}
            selectedAssets={selectedAssets}
            selectedCount={selectedRowIds.length}
            sourceKitId={effectivePackingSourceKitId}
            users={catalog.users}
          />
        </ModalShell>
      ) : null}

      {editorMode ? (
        <ModalShell
          onClose={() => {
            setEditorMode(null);
            setEditorError(null);
          }}
        >
        <AssetEditorPanel
          key={`${editorMode}-${editorAssetId ?? "new"}-${editorDetail.editor?.id ?? "empty"}`}
          categories={catalog.categories}
          error={editorError}
          initialValue={editorMode === "edit" ? editorDetail.editor : null}
          isArchiving={isArchivingAsset}
          isSubmitting={isSubmittingEditor}
          locations={catalog.locations}
          mode={editorMode}
          onArchive={editorMode === "edit" ? handleArchiveAsset : undefined}
          onClose={() => {
            setEditorMode(null);
            setEditorError(null);
          }}
          onSubmit={handleSubmitAssetEditor}
        />
        </ModalShell>
      ) : null}

      {duplicateAuditModalOpen ? (
        <ModalShell
          backdropClassName="asset-duplicate-audit-backdrop"
          className="asset-duplicate-audit-modal-shell"
          onClose={() => {
            if (isApplyingDuplicateAudit) {
              return;
            }
            setDuplicateAuditModalOpen(false);
          }}
          width={1320}
        >
          <div className={`asset-duplicate-audit-modal${duplicateAudit?.summary.reviewGroups ? " has-review" : ""}`}>
            <div className="asset-duplicate-audit-modal-header">
              <div className="asset-import-preview-copy">
                <span className="asset-import-preview-kicker">
                  {t("assets.duplicates.kicker", { defaultValue: "Auditoría de duplicados" })}
                </span>
                <strong>
                  {duplicateAudit
                    ? duplicateAudit.summary.totalGroups
                      ? t("assets.duplicates.title", {
                          count: duplicateAudit.summary.totalGroups,
                          defaultValue: `${duplicateAudit.summary.totalGroups} grupos detectados`,
                        })
                      : t("assets.duplicates.cleanTitle", { defaultValue: "Inventario sin duplicados claros" })
                    : t("assets.duplicates.loading", { defaultValue: "Auditando…" })}
                </strong>
                <span>
                  {duplicateAudit
                    ? t("assets.duplicates.body", {
                        defaultValue:
                          "El sistema sólo aplica limpieza en grupos seguros. Los grupos ambiguos quedan para revisión manual.",
                      })
                    : t("assets.duplicates.loadingBody", {
                        defaultValue: "Estamos revisando el inventario activo para detectar grupos seguros y grupos que necesitan revisión manual.",
                      })}
                </span>
              </div>
              <div className="asset-import-preview-actions">
                <button
                  className="ghost-control action-row-button"
                  disabled={isLoadingDuplicateAudit || isApplyingDuplicateAudit}
                  onClick={() => void handleLoadDuplicateAudit()}
                  type="button"
                >
                  {t("assets.duplicates.refresh", { defaultValue: "Refrescar" })}
                </button>
                {duplicateAuditApplicableGroups.length ? (
                  <button
                    className="asset-create-button action-row-button"
                    disabled={isApplyingDuplicateAudit}
                    onClick={() => void handleApplyDuplicateAudit()}
                    type="button"
                  >
                    <ShieldCheck size={14} />
                    <span>
                      {isApplyingDuplicateAudit
                        ? t("assets.duplicates.applying", { defaultValue: "Limpiando…" })
                        : t("assets.duplicates.apply", {
                            count: duplicateAuditApplicableGroups.length,
                            defaultValue: "Aplicar seguros",
                          })}
                    </span>
                  </button>
                ) : null}
                <button
                  aria-label={t("common.close")}
                  className="icon-ghost-control asset-import-progress-close"
                  disabled={isApplyingDuplicateAudit}
                  onClick={() => setDuplicateAuditModalOpen(false)}
                  type="button"
                >
                  <X size={14} />
                </button>
              </div>
            </div>

            {isLoadingDuplicateAudit && !duplicateAudit ? (
              <div className="asset-duplicate-audit-loading">
                <div className="asset-duplicate-audit-loading-orb" aria-hidden="true" />
                <span>{t("assets.duplicates.loading", { defaultValue: "Auditando…" })}</span>
              </div>
            ) : duplicateAudit ? (
              <>
                <div className="asset-import-preview-stats asset-duplicate-audit-stats">
                  <span>
                    <strong>{duplicateAudit.summary.reconcileGroups}</strong>
                    {t("assets.duplicates.stats.reconcile", { defaultValue: "conciliar stock" })}
                  </span>
                  <span>
                    <strong>{duplicateAudit.summary.safeArchiveGroups}</strong>
                    {t("assets.duplicates.stats.archive", { defaultValue: "archivar" })}
                  </span>
                  <span className={duplicateAudit.summary.reviewGroups ? "asset-import-stat-warning" : undefined}>
                    <strong>{duplicateAudit.summary.reviewGroups}</strong>
                    {t("assets.duplicates.stats.review", { defaultValue: "requieren revisión" })}
                  </span>
                  <span>
                    <strong>{duplicateAudit.summary.archivableDuplicates}</strong>
                    {t("assets.duplicates.stats.duplicates", { defaultValue: "duplicados aplicables" })}
                  </span>
                  <span>
                    <strong>{duplicateAudit.summary.affectedAssets}</strong>
                    {t("assets.duplicates.stats.assets", { defaultValue: "equipos afectados" })}
                  </span>
                </div>

                {visibleDuplicateAuditGroups.length ? (
                  <div className="asset-duplicate-audit-groups">
                    {visibleDuplicateAuditGroups.map((group: AssetDuplicateAuditGroup) => {
                      const canonical = group.items.find((item) => item.id === group.canonicalAssetId);
                      const duplicates = group.items.filter((item) => item.id !== group.canonicalAssetId);
                      const isReview = isDuplicateAuditGroupReview(group);
                      const canApplyGroup = !isReview;
                      const actionLabel =
                        group.strategy === "reconcile_quantity"
                          ? t("assets.duplicates.applyReconcileSingle", { defaultValue: "Conciliar este grupo" })
                          : t("assets.duplicates.applyArchiveSingle", { defaultValue: "Archivar duplicados" });

                      return (
                        <div className={`asset-duplicate-audit-group${isReview ? " is-review" : ""}`} key={group.id}>
                          <div className="asset-duplicate-audit-group-main">
                            <span className="asset-import-preview-kicker">
                              {isReview
                                ? t("assets.duplicates.reviewBadge", { defaultValue: "Revisión manual" })
                                : group.strategy === "reconcile_quantity"
                                  ? t("assets.duplicates.reconcileBadge", { defaultValue: "Conciliar stock" })
                                  : t("assets.duplicates.archiveBadge", { defaultValue: "Archivar duplicados" })}
                            </span>
                            <strong>
                              {canonical
                                ? `${canonical.code} · ${canonical.name}`
                                : t("assets.duplicates.assetFallback", { defaultValue: "Equipo" })}
                            </strong>
                            <span>
                              {group.reasons.join(" · ")}
                              {group.totalQuantityAfter
                                ? ` · ${t("assets.duplicates.quantityAfter", {
                                    quantity: group.totalQuantityAfter,
                                    defaultValue: `cantidad final ${group.totalQuantityAfter}`,
                                  })}`
                                : ""}
                            </span>
                          </div>
                          <div className="asset-duplicate-audit-items">
                            {duplicates.slice(0, 4).map((item) => (
                              <span key={item.id}>
                                {item.code} · {item.totalQuantity}u
                                {item.blockers.length ? ` · ${item.blockers[0]}` : ""}
                              </span>
                            ))}
                            {duplicates.length > 4 ? <span>+{duplicates.length - 4}</span> : null}
                          </div>
                          <div className="asset-duplicate-audit-group-actions">
                            {canApplyGroup ? (
                              <button
                                className="ghost-control action-row-button asset-duplicate-audit-group-button"
                                disabled={isApplyingDuplicateAudit}
                                onClick={() => void handleApplyDuplicateAudit([group])}
                                type="button"
                              >
                                <ShieldCheck size={14} />
                                <span>{actionLabel}</span>
                              </button>
                            ) : (
                              <span className="asset-duplicate-audit-group-note">
                                {group.blockers[0] ?? t("assets.duplicates.reviewOnly", { defaultValue: "Requiere revisión manual." })}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="asset-duplicate-audit-empty">
                    <ShieldCheck size={16} />
                    <span>{t("assets.duplicates.noneBody", { defaultValue: "El inventario activo no tiene grupos obvios para limpiar." })}</span>
                  </div>
                )}
              </>
            ) : (
              <div className="asset-duplicate-audit-empty">
                <span>
                  {t("assets.duplicates.failedBody", {
                    defaultValue: "Inténtalo de nuevo después de sincronizar.",
                  })}
                </span>
              </div>
            )}
          </div>
        </ModalShell>
      ) : null}

      {!isProjectMode ? <GlobalAssetsMetrics /> : null}

      {!showGlobalAssetLanding ? (
      <ResizableSideRailLayout
        className="asset-list-layout"
        defaultWidth={360}
        maxWidth={560}
        minWidth={300}
        storageKey={uiPreferenceKeys.assetOperationSideRailWidth}
      >
        <SurfaceCard
          className="asset-registry-card"
          title={t("assets.cardTitle")}
          aside={
            <div className="asset-registry-header-actions">
              {isProjectMode ? (
                <>
                  <button
                    className="asset-create-button action-row-button"
                    onClick={() =>
                      navigate("/assets", {
                        state: {
                          assignProjectId: projectId ?? undefined,
                          assignProjectName: projectName ?? undefined,
                        } satisfies AssetsRouteState,
                      })
                    }
                    type="button"
                  >
                    <Plus size={14} />
                    <span>{t("assets.projectActions.assignAssets")}</span>
                  </button>
                  <button
                    className="ghost-control action-row-button"
                    disabled={!selectedRowIds.length}
                    onClick={() => {
                      setActionPanelOpen(true);
                      setAssignNextStep(null);
                    }}
                    title={!selectedRowIds.length ? t("assets.projectActions.selectToEdit") : undefined}
                    type="button"
                  >
                    <SquarePen size={14} />
                    <span>{t("assets.projectActions.editAssignments")}</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    className="asset-create-button action-row-button"
                    onClick={() => {
                      setEditorMode("create");
                      setEditorError(null);
                    }}
                    type="button"
                  >
                    <Plus size={14} />
                    <span>{t("assets.newAsset")}</span>
                  </button>
                  <button
                    className="ghost-control action-row-button"
                    disabled={isImportingAssets}
                    onClick={() => fileInputRef.current?.click()}
                    type="button"
                  >
                    <Import size={14} />
                    <span>{isImportingAssets ? t("assets.importing") : t("assets.importCsv")}</span>
                  </button>
                  <button
                    className="ghost-control action-row-button"
                    disabled={isLoadingDuplicateAudit || isApplyingDuplicateAudit || isImportingAssets}
                    onClick={() => {
                      setDuplicateAuditModalOpen(true);
                      void handleLoadDuplicateAudit();
                    }}
                    type="button"
                  >
                    <GitCompareArrows size={14} />
                    <span>
                      {isLoadingDuplicateAudit
                        ? t("assets.duplicates.loading", { defaultValue: "Auditando…" })
                        : t("assets.duplicates.audit", { defaultValue: "Auditar duplicados" })}
                    </span>
                  </button>
                </>
              )}
            </div>
          }
        >
          <ListToolbar
            activeSortLabel={
              assetControls.activeSortOption ? t(assetControls.activeSortOption.label) : undefined
            }
            onSearchValueChange={assetControls.setSearchValue}
            onSortByChange={assetControls.setSortField}
            onToggleSortDirection={assetControls.toggleSortDirection}
            resultCount={assets.length}
            resultLabel={t("assets.resultLabel")}
            searchPlaceholder={
              isProjectMode
                ? t("assets.toolbar.searchPlaceholderProject")
                : t("assets.toolbar.searchPlaceholder")
            }
            searchValue={assetControls.searchValue}
            sortBy={assetControls.sortBy}
            sortDirection={assetControls.sortDirection}
            sortOptions={translatedSortOptions}
            showSortControl={false}
          />
          {csvImportProgress ? (
            <div className={`asset-import-progress is-${csvImportProgress.status}`}>
              <div className="asset-import-progress-copy">
                <span className="asset-import-preview-kicker">{t("assets.csv.progress.title")}</span>
                <strong>
                  {csvImportProgress.status === "running"
                    ? t("assets.csv.progress.running", { fileName: csvImportProgress.fileName })
                    : csvImportProgress.status === "completed"
                      ? t("assets.csv.progress.completed", { fileName: csvImportProgress.fileName })
                      : t("assets.csv.progress.failed", { fileName: csvImportProgress.fileName })}
                </strong>
                <span>
                  {t("assets.csv.progress.processed", {
                    processed: csvImportProgress.processedRows,
                    total: csvImportProgress.totalRows,
                  })}
                </span>
              </div>
              {csvImportProgress.status !== "running" ? (
                <button
                  aria-label={t("common.close")}
                  className="icon-ghost-control asset-import-progress-close"
                  onClick={() => setCsvImportProgress(null)}
                  type="button"
                >
                  <X size={14} />
                </button>
              ) : null}
              <div className="asset-import-progress-meter" aria-hidden="true">
                <span
                  style={{
                    width: `${csvImportProgress.totalRows > 0
                      ? Math.min(100, Math.round((csvImportProgress.processedRows / csvImportProgress.totalRows) * 100))
                      : 0}%`,
                  }}
                />
              </div>
              <div className="asset-import-progress-stats">
                <span>
                  <strong>{csvImportProgress.importedRows}</strong>
                  {t("assets.csv.progress.imported")}
                </span>
                <span>
                  <strong>{csvImportProgress.skippedDuplicateRows}</strong>
                  {t("assets.csv.progress.skippedDuplicate")}
                </span>
                <span>
                  <strong>{csvImportProgress.skippedReviewRows}</strong>
                  {t("assets.csv.progress.skippedReview")}
                </span>
                <span className={csvImportProgress.failedRows.length ? "asset-import-stat-error" : undefined}>
                  <strong>{csvImportProgress.failedRows.length}</strong>
                  {t("assets.csv.progress.failedRows")}
                </span>
              </div>
              {csvImportProgress.failedRows.length ? (
                <div className="asset-import-progress-errors">
                  {csvImportProgress.failedRows.slice(0, 6).map((row) => (
                    <span key={`${row.rowNumber}-${row.message}`}>
                      {t("assets.csv.rowNote", { row: row.rowNumber, message: row.message })}
                    </span>
                  ))}
                  {csvImportProgress.failedRows.length > 6 ? (
                    <span>{t("assets.csv.moreRowErrors", { count: csvImportProgress.failedRows.length - 6 })}</span>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
          {csvImportPreview ? (
            <div className={`asset-import-preview${csvImportPreview.errors.length ? " has-errors" : ""}`}>
              <div className="asset-import-preview-header">
                <div className="asset-import-preview-copy">
                  <span className="asset-import-preview-kicker">{t("assets.csv.preview")}</span>
                  <strong>{csvImportPreview.fileName}</strong>
                  <span>
                    {csvImportPreview.summary.stockSource === "declaredQuantity"
                      ? t("assets.csv.stockUsesDeclared")
                      : t("assets.csv.stockUsesRows")}
                  </span>
                </div>
                <div className="asset-import-preview-actions">
                  {csvImportPreview.errors.length || csvImportPreview.summary.warnings.length ? (
                    <button
                      className="ghost-control action-row-button"
                      onClick={() => void handleCopyCsvIssueReport()}
                      type="button"
                    >
                      <ClipboardList size={14} />
                      <span>{csvReportCopied ? t("common.copied") : t("assets.csv.copyReport")}</span>
                    </button>
                  ) : null}
                  <button
                    className="ghost-control cancel-control action-row-button"
                    disabled={isImportingAssets}
                    onClick={() => {
                      setCsvImportPreview(null);
                      setCsvImportProgress(null);
                      setCsvShowAllRows(false);
                    }}
                    type="button"
                  >
                    {t("common.cancel")}
                  </button>
                  {csvDerivedSummary?.validationIssues.length && csvDerivedSummary.readyDrafts.length ? (
                    <button
                      className="ghost-control action-row-button"
                      disabled={isImportingAssets}
                      onClick={() => void handleConfirmCsvImport("ready")}
                      type="button"
                    >
                      {t("assets.csv.importReadyRows")}
                    </button>
                  ) : null}
                  {csvReconciliationCandidates.length ? (
                    <button
                      className="ghost-control action-row-button"
                      disabled={isReconcilingAssets}
                      onClick={() => void handleReconcileCsvQuantities()}
                      type="button"
                    >
                      {isReconcilingAssets
                        ? t("assets.reconciliation.working", { defaultValue: "Conciliando…" })
                        : t("assets.reconciliation.apply", {
                            count: csvReconciliationCandidates.length,
                            defaultValue: "Conciliar cantidades",
                          })}
                    </button>
                  ) : null}
                  <button
                    className="asset-create-button action-row-button"
                    disabled={isImportingAssets || !csvDerivedSummary?.canImport}
                    onClick={() => void handleConfirmCsvImport("all")}
                    type="button"
                  >
                    {isImportingAssets ? t("assets.importing") : t("assets.csv.importAssets")}
                  </button>
                </div>
              </div>

              <div className="asset-import-preview-stats">
                {[
                  [t("assets.csv.stats.rows"), csvImportPreview.summary.totalRows],
                  [t("assets.csv.stats.uniqueAssets"), csvImportPreview.summary.uniqueCodes],
                  [t("assets.csv.stats.toImport"), csvDerivedSummary?.importableCount ?? csvImportPreview.summary.importableCount],
                  [t("assets.csv.stats.ready"), csvDerivedSummary?.readyDrafts.length ?? 0],
                  [t("assets.csv.stats.needsReview"), csvDerivedSummary?.needsReviewDrafts.length ?? 0],
                  [t("assets.csv.stats.totalUnits"), csvDerivedSummary?.importableStock ?? csvImportPreview.summary.importableStock],
                  [t("assets.csv.stats.existing"), csvDerivedSummary?.existingCount ?? csvImportPreview.summary.existingCodes],
                  [t("assets.reconciliation.stat", { defaultValue: "conciliables" }), csvReconciliationCandidates.length],
                  [t("assets.csv.stats.generatedCodes"), csvImportPreview.summary.generatedCodes],
                  [t("assets.csv.stats.mergedRows"), csvImportPreview.summary.duplicateRows],
                ].map(([label, value]) => (
                  <span key={label}>
                    <strong>{value}</strong>
                    {label}
                  </span>
                ))}
                <span className={csvDerivedSummary?.warningCount ? "asset-import-stat-warning" : undefined}>
                  <strong>{csvDerivedSummary?.warningCount ?? csvImportPreview.summary.warnings.length}</strong>
                  {t("assets.csv.stats.warnings")}
                </span>
                <span className={csvImportPreview.errors.length ? "asset-import-stat-error" : undefined}>
                  <strong>{csvImportPreview.errors.length}</strong>
                  {t("assets.csv.stats.errors")}
                </span>
              </div>

              {/*
                The mistakes the August sheets actually contained, named before
                anything is written. Each one is a counted error from
                .intake/caso-estudio-porto-rico/evidencia-hojas.json, and none
                of them blocks the import — a technician who cannot import
                writes the inventory somewhere else, and then it does not exist.
              */}
              {csvImportPreview.summary.guards.length ? (
                <div className="asset-import-guards">
                  {csvImportPreview.summary.guards.map((guard) => (
                    <div className="asset-import-guard" key={guard.kind}>
                      <AlertTriangle size={14} />
                      <span>{t(`assets.csv.guards.${guard.kind}`, guard.values)}</span>
                    </div>
                  ))}
                </div>
              ) : null}

              {csvReviewDrafts.length ? (
                <div className="asset-import-review">
                  <div className="asset-import-review-header">
                    <div>
                      <strong>{t("assets.csv.reviewTitle")}</strong>
                      <span>{t("assets.csv.reviewBody")}</span>
                    </div>
                    <div className="asset-import-review-header-actions">
                      {csvHiddenReviewCount ? <span>{t("assets.csv.moreRowsHidden", { count: csvHiddenReviewCount })}</span> : null}
                      {(csvDerivedSummary?.importableDrafts.length ?? 0) > 8 ? (
                        <button
                          className="ghost-control action-row-button"
                          onClick={() => setCsvShowAllRows((current) => !current)}
                          type="button"
                        >
                          {csvShowAllRows ? t("assets.csv.showLess") : t("assets.csv.showAll")}
                        </button>
                      ) : null}
                    </div>
                  </div>
                  <div className="asset-import-review-table">
                    <div className="asset-import-review-row is-header">
                      <span>{t("assets.csv.reviewColumns.row")}</span>
                      <span>{t("assets.csv.reviewColumns.status")}</span>
                      <span>{t("assets.csv.reviewColumns.asset")}</span>
                      <span>{t("assets.csv.reviewColumns.code")}</span>
                      <span>{t("assets.csv.reviewColumns.category")}</span>
                      <span>{t("assets.csv.reviewColumns.location")}</span>
                      <span>{t("assets.csv.reviewColumns.qty")}</span>
                      <span>{t("assets.csv.reviewColumns.serial")}</span>
                      <span>{t("assets.csv.reviewColumns.condition")}</span>
                    </div>
                    {csvReviewDrafts.map((draft) => (
                      <Fragment key={draft.importRowNumber}>
                        <div className="asset-import-review-row">
                          <span className="asset-import-review-row-number">{draft.importRowNumber}</span>
                          <span
                            className={`asset-import-row-status${
                              csvDerivedSummary?.issueCountByRow[draft.importRowNumber]
                                ? " needs-review"
                                : draft.importWarnings?.length
                                  ? " has-warning"
                                  : ""
                            }`}
                          >
                            {csvDerivedSummary?.issueCountByRow[draft.importRowNumber]
                              ? t("assets.csv.status.needsReview")
                              : draft.importWarnings?.length
                                ? t("assets.csv.status.review")
                                : t("assets.csv.status.ready")}
                          </span>
                          <input
                            aria-label={t("assets.csv.aria.assetName", { row: draft.importRowNumber })}
                            className="asset-import-review-input"
                            onChange={handleCsvTextEdit(draft.importRowNumber, "name")}
                            value={draft.name}
                          />
                          <input
                            aria-label={t("assets.csv.aria.assetCode", { row: draft.importRowNumber })}
                            className="asset-import-review-input asset-import-review-code"
                            onChange={handleCsvTextEdit(draft.importRowNumber, "internalCode")}
                            value={draft.internalCode}
                          />
                          <select
                            aria-label={t("assets.csv.aria.category", { row: draft.importRowNumber })}
                            className="asset-import-review-input"
                            onChange={handleCsvSelectEdit(draft.importRowNumber, "categoryId")}
                            value={draft.categoryId}
                          >
                            {catalog.categories.map((category) => (
                              <option key={category.id} value={category.id}>
                                {category.code} · {category.name}
                              </option>
                            ))}
                          </select>
                          <select
                            aria-label={t("assets.csv.aria.location", { row: draft.importRowNumber })}
                            className="asset-import-review-input"
                            onChange={handleCsvSelectEdit(draft.importRowNumber, "defaultLocationId")}
                            value={draft.defaultLocationId ?? ""}
                          >
                            <option value="">{t("assets.csv.noLocation")}</option>
                            {catalog.locations.map((location) => (
                              <option key={location.id} value={location.id}>
                                {location.code} · {location.name}
                              </option>
                            ))}
                          </select>
                          <input
                            aria-label={t("assets.csv.aria.quantity", { row: draft.importRowNumber })}
                            className="asset-import-review-input asset-import-review-quantity"
                            min={0}
                            onChange={handleCsvQuantityEdit(draft.importRowNumber)}
                            type="number"
                            value={draft.totalQuantity}
                          />
                          <input
                            aria-label={t("assets.csv.aria.serial", { row: draft.importRowNumber })}
                            className="asset-import-review-input"
                            onChange={handleCsvTextEdit(draft.importRowNumber, "serialNumber")}
                            value={draft.serialNumber}
                          />
                          <span className="asset-import-review-condition">
                            <StatusBadge tone={presentAssetCondition(draft.conditionStatus, t).tone}>
                              {presentAssetCondition(draft.conditionStatus, t).label}
                            </StatusBadge>
                          </span>
                        </div>
                        <textarea
                          aria-label={t("assets.csv.aria.notes", { row: draft.importRowNumber })}
                          className="asset-import-review-notes"
                          onChange={handleCsvNotesEdit(draft.importRowNumber)}
                          placeholder={t("assets.csv.notes")}
                          rows={2}
                          value={draft.notes}
                        />
                        {draft.importWarnings?.length ? (
                          <div className="asset-import-review-row-note">
                            {t("assets.csv.rowNote", { row: draft.importRowNumber, message: draft.importWarnings.join(" ") })}
                          </div>
                        ) : null}
                      </Fragment>
                    ))}
                  </div>
                </div>
              ) : null}

              {csvImportPreview.summary.allRowsExist || csvImportPreview.summary.warnings.length || csvImportPreview.errors.length || csvDerivedSummary?.validationIssues.length ? (
                <div className="asset-import-preview-issues">
                  {csvImportPreview.summary.allRowsExist ? (
                    <div className="asset-import-preview-issue-card info">
                      <strong>{t("assets.csv.nothingNewTitle")}</strong>
                      <span>{t("assets.csv.nothingNewBody")}</span>
                      <span>{t("assets.csv.nothingNewFootnote")}</span>
                    </div>
                  ) : null}

                  {csvImportPreview.existingMatches.length ? (
                    <div className="asset-import-preview-issue-card neutral">
                      <strong>{t("assets.csv.existingMatches", { count: csvImportPreview.existingMatches.length })}</strong>
                      {csvImportPreview.existingMatches.slice(0, 5).map((match) => (
                        <span key={match.code}>
                          {t("assets.csv.existingMatchLine", {
                            code: match.code,
                            name: match.existingName,
                            count: match.existingStock,
                          })}
                        </span>
                      ))}
                      {csvImportPreview.existingMatches.length > 5 ? (
                        <span className="asset-import-more-matches">
                          {t("assets.csv.moreMatches", { count: csvImportPreview.existingMatches.length - 5 })}
                        </span>
                      ) : null}
                    </div>
                  ) : null}

                  {csvReconciliationCandidates.length ? (
                    <div className="asset-import-preview-issue-card info">
                      <strong>
                        {t("assets.reconciliation.previewTitle", {
                          count: csvReconciliationCandidates.length,
                          defaultValue: "Cantidad distinta en equipos existentes",
                        })}
                      </strong>
                      {csvReconciliationCandidates.slice(0, 5).map((match) => (
                        <span key={match.assetId}>
                          {match.code}: {match.existingStock} → {match.csvStock}
                        </span>
                      ))}
                      {csvReconciliationCandidates.length > 5 ? (
                        <span>{t("assets.csv.moreMatches", { count: csvReconciliationCandidates.length - 5 })}</span>
                      ) : null}
                      <button
                        className="ghost-control action-row-button"
                        disabled={isReconcilingAssets}
                        onClick={() => void handleReconcileCsvQuantities()}
                        type="button"
                      >
                        {t("assets.reconciliation.apply", { defaultValue: "Conciliar cantidades" })}
                      </button>
                    </div>
                  ) : null}

                  {csvImportPreview.summary.warnings.length ? (
                    <div className="asset-import-preview-issue-card warning">
                      <strong>{t("assets.csv.reviewBeforeImporting")}</strong>
                      {csvImportPreview.summary.warnings.slice(0, 4).map((warning) => (
                        <span key={warning}>{warning}</span>
                      ))}
                      {csvImportPreview.summary.warnings.length > 4 ? (
                        <span>{t("assets.csv.moreWarnings", { count: csvImportPreview.summary.warnings.length - 4 })}</span>
                      ) : null}
                    </div>
                  ) : null}

                  {csvImportPreview.errors.length ? (
                    <div className="asset-import-preview-issue-card error">
                      <strong>{t("assets.csv.fixRowsTitle")}</strong>
                      {csvImportPreview.errors.slice(0, 6).map((error) => (
                        <span key={`${error.rowNumber}-${error.message}`}>
                          {t("assets.csv.rowNote", { row: error.rowNumber, message: error.message })}
                        </span>
                      ))}
                      {csvImportPreview.errors.length > 6 ? (
                        <span>{t("assets.csv.moreRowErrors", { count: csvImportPreview.errors.length - 6 })}</span>
                      ) : null}
                    </div>
                  ) : null}

                  {csvDerivedSummary?.validationIssues.length ? (
                    <div className="asset-import-preview-issue-card error">
                      <strong>{t("assets.csv.reviewEditsTitle")}</strong>
                      {csvDerivedSummary.validationIssues.slice(0, 6).map((issue) => (
                        <span key={`${issue.rowNumber}-${issue.message}`}>
                          {t("assets.csv.rowNote", { row: issue.rowNumber, message: issue.message })}
                        </span>
                      ))}
                      {csvDerivedSummary.validationIssues.length > 6 ? (
                        <span>{t("assets.csv.moreRowIssues", { count: csvDerivedSummary.validationIssues.length - 6 })}</span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
          <DataTable
            activeRowId={selectedAssetId}
            autoScrollToActiveRow
            controlsTrailingAddon={
              <ListSortMenuButton
                activeSortLabel={assetControls.activeSortOption ? t(assetControls.activeSortOption.label) : undefined}
                onSortByChange={assetControls.setSortField}
                onToggleSortDirection={assetControls.toggleSortDirection}
                sortBy={assetControls.sortBy}
                sortDirection={assetControls.sortDirection}
                sortOptions={translatedSortOptions}
              />
            }
            columns={assetColumns}
            rowActions={(row) => {
              const actions: DataTableRowAction<(typeof assets)[number]>[] = [
                {
                key: "open",
                label: t("assets.quickPreview.openDetail"),
                icon: <ExternalLink size={14} />,
                onSelect: (target) => navigate(`/assets/${target.id}`),
                },
                {
                key: "edit",
                label: t("assets.quickPreview.editAsset"),
                icon: <SquarePen size={14} />,
                onSelect: (target) => {
                  setSelectedAssetId(target.id);
                  setEditorMode("edit");
                  setEditorError(null);
                },
                },
                {
                key: "add-to-compare",
                label: t("assets.cart.addToCompare"),
                icon: <GitCompareArrows size={14} />,
                separatorBefore: true,
                onSelect: (target) => addAssetToCompare(target),
                },
              ];

              if (!isProjectMode) {
                actions.push(
                  {
                    key: "assign-move",
                    label: t("assets.cart.assignMove"),
                    icon: <MoveRight size={14} />,
                    onSelect: (target) => void openAssignMoveForAsset(target),
                  },
                  {
                    key: "assign-to-kit",
                    label: t("assets.cart.assignToKit", { defaultValue: "Asignar a Kit" }),
                    icon: <Boxes size={14} />,
                    disabled:
                      selectedRowIds.length > 1 &&
                        selectedRowIds.includes(row.id) &&
                        selectedAssets.some((asset) => asset.linkedKitCount > 0),
                    onSelect: (target) => openAssignKitForAsset(target),
                  },
                );
              }

              actions.push(
                {
                key: "create-packing-slip",
                label: t("assets.cart.createPackingSlip"),
                icon: <ClipboardList size={14} />,
                disabled: row.linkedKitCount > 0 || !resolveAssetAvailability(row).isAvailable,
                onSelect: (target) => openPackingSlipForAsset(target),
                },
                {
                key: "report-issue",
                label: t("assets.cart.reportIssue"),
                icon: <Siren size={14} />,
                onSelect: (target) => navigate(`/assets/${target.id}?report=incident`),
                },
                {
                key: "delete",
                label: t("assets.cart.deleteSelectedOne", { defaultValue: "Eliminar equipo" }),
                icon: <Trash2 size={14} />,
                tone: "danger",
                separatorBefore: true,
                onSelect: (target) => void handleDeleteAssetRow(target),
                },
              );

              return actions;
            }}
            defaultVisibleColumnKeys={isProjectMode ? projectAssetDefaultColumnKeys : assetDefaultColumnKeys}
            emptyContent={
              isProjectMode && !assetControls.searchValue.trim() ? (
                <div className="project-assets-empty-state">
                  <div className="project-assets-empty-icon" aria-hidden="true">
                    <Boxes size={18} />
                  </div>
                  <div className="project-assets-empty-copy">
                    <span>{t("assets.empty.projectKicker")}</span>
                    <strong>{t("assets.empty.tableNoneProjectTitle")}</strong>
                    <p>{t("assets.empty.tableNoneBodyProject")}</p>
                  </div>
                  <div className="project-assets-empty-actions">
                    <button
                      className="asset-create-button action-row-button"
                      onClick={() =>
                        navigate("/assets", {
                          state: {
                            assignProjectId: projectId ?? undefined,
                            assignProjectName: projectName ?? undefined,
                          } satisfies AssetsRouteState,
                        })
                      }
                      type="button"
                    >
                      <Plus size={14} />
                      <span>{t("assets.projectActions.assignAssets")}</span>
                    </button>
                    <button className="ghost-control action-row-button" onClick={() => navigate("/catalog")} type="button">
                      {t("assets.empty.openCatalog")}
                    </button>
                  </div>
                </div>
              ) : (
                <GuidedEmptyState
                  title={assetControls.searchValue ? t("assets.empty.tableNoMatches") : t("assets.empty.tableNoneTitle")}
                  body={assetControls.searchValue ? t("assets.empty.tableNoMatchesBody") : t("assets.empty.tableNoneBody")}
                  tone="subtle"
                  actionLabel={assetControls.searchValue ? t("assets.empty.clearSearch") : undefined}
                  onAction={assetControls.searchValue ? () => assetControls.setSearchValue("") : undefined}
                  tips={assetControls.searchValue ? undefined : assetEmptyTips("assets.empty.tipsTable")}
                />
              )
            }
            getRowId={(row) => row.id}
            onRowClick={(row) => setSelectedAssetId(row.id)}
            onRowDoubleClick={(row) => navigate(`/assets/${row.id}`)}
            onSortRequest={assetControls.handleColumnSortRequest}
            persistKey={isProjectMode ? "project-assets-registry-v2" : "assets-registry-v2"}
            pruneSelectionOnRowsChange={false}
            fillParent
            rows={visibleAssets}
            shellClassName="table-shell-wide-scroll table-shell-fill"
            selectable
            selectedRowIds={selectedRowIds}
            sortState={
              assetControls.activeColumnKey
                ? {
                    columnKey: assetControls.activeColumnKey,
                    direction: assetControls.sortDirection,
                  }
                : null
            }
            onSelectedRowIdsChange={handleCartSelectionChange}
          />
        </SurfaceCard>

        {selectedAssets.length || activeAsset ? (
          <div className={`asset-side-rail${selectedAssets.length > 1 ? " is-selection-mode" : ""}`}>
            <AssetOperationCart
              items={selectedAssets}
              kitLockTooltip={selectedKitLockTooltip}
              onAddToCompare={() => {
                addItems(selectedAssets.map(buildAssetCompareItem));
                toast.info(
                  t("assets.cart.compareAddedTitle", { defaultValue: "Comparar equipos" }),
                  t("assets.cart.compareAddedBody", {
                    defaultValue: "Añadidos a la bandeja de comparación — ábrela abajo para verlos lado a lado.",
                  }),
                );
              }}
              onClear={clearOperationCart}
              onCreatePackingSlip={() => {
                if (!selectedDepartmentScopeTooltip) {
                  setPackingPanelOpen(true);
                  setActionPanelOpen(false);
                  setPackingError(null);
                }

              }}
              onCreateRma={() => navigate("/incidents")}
              onDeleteSelected={handleDeleteSelectedAssets}
              onOpenAssignMove={openAssignMoveForSelection}
              onOpenAssignToKit={openAssignKitForSelection}
              onOpenAssetDetail={(assetId) => navigate(`/assets/${assetId}?report=incident`)}
              onOpenProjectReturns={isProjectMode && projectId ? () => navigate(`/projects/${projectId}/packing`) : undefined}
              packingProjectId={packingDefaultProjectId}
              packingSourceKitId={effectivePackingSourceKitId}
              projectMode={isProjectMode}
              departmentScopeTooltip={selectedDepartmentScopeTooltip}
              deleteDisabled={selectedDeleteBlockedAssets.length > 0}
              deleteTooltip={selectedDeleteBlockedTooltip}
              onQuantityChange={updateCartQuantity}
              onReleaseAssignedAssets={handleReleaseAssignedAssets}
              onRemove={removeFromCart}
            />

            {activeAsset && selectedAssets.length <= 1 ? (
              <SurfaceCard
                aside={
                  <button
                    aria-label={t("assets.quickPreview.closeAria")}
                    className="icon-ghost-control"
                    onClick={() => setSelectedAssetId(null)}
                    type="button"
                  >
                    <X size={14} />
                  </button>
                }
                className="asset-quick-preview-card"
                title={
                  <span className="asset-quick-preview-title">
                    <span>{activeAsset.name}</span>
                    <StatusBadge tone={presentAssetStatus(activeAsset.status, t).tone}>
                      {presentAssetStatus(activeAsset.status, t).label}
                    </StatusBadge>
                  </span>
                }
              >
                <>
                  <div className="summary-grid">
                    {activeAssetPreviewRows.map((row) => (
                      <div key={row.label} className="summary-row">
                        <span className="summary-label">{row.label}</span>
                        <span className="summary-value">{row.value}</span>
                      </div>
                    ))}
                  </div>

                  <div className="asset-preview-image-strip">
                    {activeAssetImages.length ? (
                      activeAssetImages.map((file) => (
                        <button
                          key={file.id}
                          className="asset-preview-image-card"
                          disabled={openingPreviewImageId === file.id}
                          onClick={() => {
                            setActionError(null);
                            void (async () => {
                              try {
                                setOpeningPreviewImageId(file.id);
                                await openAssetFile(file.id);
                              } catch (nextError) {
                                setActionError(getUserFacingErrorMessage(nextError, t("assets.toasts.unableOpenImage")));
                                await reloadSelectedAssetDetail();
                              } finally {
                                setOpeningPreviewImageId(null);
                              }
                            })();
                          }}
                          type="button"
                        >
                          {file.previewDataUrl ? (
                            <img alt={file.originalName} src={file.previewDataUrl} />
                          ) : (
                            <span>{t("assets.quickPreview.previewUnavailable")}</span>
                          )}
                        </button>
                      ))
                    ) : (
                      <div className="asset-preview-image-empty">{t("assets.quickPreview.noImages")}</div>
                    )}
                  </div>

                  <div className="action-panel-actions action-panel-actions-start asset-quick-preview-actions">
                    <button
                      className="ghost-control"
                      aria-label={
                        isUploadingPreviewImages
                          ? t("assets.quickPreview.adding")
                          : activeAssetImageSlots <= 0
                            ? t("assets.quickPreview.twoImagesMax")
                            : t("assets.quickPreview.addImages")
                      }
                      disabled={isUploadingPreviewImages || activeAssetImageSlots <= 0}
                      onClick={() => {
                        setActionError(null);

                        void (async () => {
                          try {
                            setIsUploadingPreviewImages(true);
                            const result = await uploadAssetImages(activeAsset.id);
                            await Promise.all([reloadSelectedAssetDetail(), reload()]);
                            toast.success(t("assets.toasts.doneTitle"), result.summary);
                          } catch (nextError) {
                            setActionError(getUserFacingErrorMessage(nextError, t("assets.toasts.unableAddImages")));
                          } finally {
                            setIsUploadingPreviewImages(false);
                          }
                        })();
                      }}
                      type="button"
                    >
                      <FileUp size={14} />
                      <span>
                        {isUploadingPreviewImages
                          ? t("assets.quickPreview.adding")
                          : activeAssetImageSlots <= 0
                            ? t("assets.quickPreview.twoImagesMax")
                            : t("assets.quickPreview.addImages")}
                      </span>
                    </button>
                    <button
                      className="ghost-control"
                      aria-label={t("assets.quickPreview.editAsset")}
                      onClick={() => {
                        setEditorMode("edit");
                        setEditorError(null);
                      }}
                      type="button"
                    >
                      <SquarePen size={14} />
                      <span>{t("assets.quickPreview.editAsset")}</span>
                    </button>
                    <button
                      className="ghost-control"
                      aria-label={t("assets.quickPreview.assignToKit", { defaultValue: "Asignar a Kit" })}
                      data-tooltip={activeAsset.linkedKitCount > 0 ? t("assets.quickPreview.kitLockedTip", { defaultValue: "Ya pertenece a un kit" }) : undefined}
                      onClick={() => openAssignKitForAsset(activeAsset)}
                      type="button"
                    >
                      <Boxes size={14} />
                      <span>{t("assets.quickPreview.assignToKit", { defaultValue: "Asignar a Kit" })}</span>
                    </button>
                    <button
                      className="action-primary-button"
                      aria-label={t("assets.quickPreview.openDetail")}
                      onClick={() => navigate(`/assets/${activeAsset.id}`)}
                      type="button"
                    >
                      <ExternalLink size={14} />
                      <span>{t("assets.quickPreview.openDetail")}</span>
                    </button>
                  </div>
                </>
              </SurfaceCard>
            ) : null}
          </div>
        ) : null}
      </ResizableSideRailLayout>
      ) : null}
      {confirmDialog}
    </div>
  );
};

const GlobalAssetsMetrics = () => {
  const { t } = useTranslation();
  const { activeWorkspaceId } = useWorkspace();
  const { data: assetsOverview, error } = useAssetsOverview({ workspaceId: activeWorkspaceId });
  // Operational cards only earn space when they need attention — hide the zeros
  // so a clean inventory shows a short, meaningful strip instead of a wall of 0s.
  const operationalCards = [
    { ...assetsOverview.cards.overdueReturns, label: t("assets.metrics.overdueReturns") },
    { ...assetsOverview.cards.openPackingSlips, label: t("assets.metrics.openPackingSlips") },
    { ...assetsOverview.cards.activeIncidents, label: t("assets.metrics.activeIncidents") },
    { ...assetsOverview.cards.maintenanceWatch, label: t("assets.metrics.maintenanceWatch") },
  ].filter((card) => String(card.value).trim() !== "0" && String(card.value).trim() !== "");
  const overviewCards = [
    {
      label: t("assets.metrics.totalUnits"),
      value: assetsOverview.totalAssets,
      tone: "info" as const,
    },
    {
      label: t("assets.metrics.reservedOut"),
      value: assetsOverview.assignedAssets,
      tone: "info" as const,
    },
    ...operationalCards,
  ];

  return (
    <>
      {error ? <div className="action-feedback action-feedback-error">{t("assets.metricsUnavailable", { message: error })}</div> : null}
      <div className="overview-operational-grid overview-operational-grid-assets">
        {overviewCards.map((card) => (
          <SurfaceCard key={card.label} className="overview-operational-card" title={card.label}>
            <span className={`overview-operational-value metric-tone-${card.tone}`}>{card.value}</span>
          </SurfaceCard>
        ))}
      </div>
    </>
  );
};
