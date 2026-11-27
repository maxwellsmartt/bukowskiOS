import { PackageCheck, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import type {
  AssetListRow,
  CatalogSnapshot,
  PackingSlipAssetSelection,
  PackingSlipPurpose,
  PackingSlipRow,
  ProjectCardRow,
} from "@contracts";
import { useProjectDetail } from "@features/projects/useProjectsData";
import { SelectField } from "@shared/components/SelectField";
import { SurfaceCard } from "@shared/components/SurfaceCard";
import { resolveAssetPackingAvailability, summarizeUnavailableAssets } from "@shared/lib/assetAvailability";

export type PackingSlipBuilderDraft = {
  assetSelections: PackingSlipAssetSelection[];
  /**
   * Put this equipment on a slip the crew already has, instead of opening a new
   * one. The day-12 rental: a parallel slip or a close-and-reissue both lose the
   * document they are holding.
   */
  appendToSlipId?: string;
  purpose?: PackingSlipPurpose;
  projectId: string;
  projectUnitId?: string;
  departmentId?: string;
  responsibleUserId?: string;
  returnDueAt?: string;
  notes?: string;
};

type PackingSlipBuilderPanelProps = {
  defaultDepartmentId?: string | null;
  defaultProjectId: string | null;
  departments: CatalogSnapshot["departments"];
  error: string | null;
  /** Slips still open, so late arrivals can join one instead of starting another. */
  openSlips?: PackingSlipRow[];
  initialAssetSelections?: PackingSlipAssetSelection[];
  isSubmitting: boolean;
  onAssetSelectionsChange?: (selections: PackingSlipAssetSelection[]) => void;
  onClose: () => void;
  onSubmit: (value: PackingSlipBuilderDraft) => Promise<void>;
  projects: ProjectCardRow[];
  selectedAssets: AssetListRow[];
  selectedCount: number;
  sourceKitId?: string | null;
  users: CatalogSnapshot["users"];
};

const normalizeOptional = (value: string) => {
  const nextValue = value.trim();
  return nextValue ? nextValue : undefined;
};

const toSuggestedReturnDateTime = (dateValue: string | null | undefined) => {
  if (!dateValue) {
    return "";
  }

  const parsedDate = new Date(`${dateValue}T00:00:00`);
  if (Number.isNaN(parsedDate.getTime())) {
    return "";
  }

  parsedDate.setDate(parsedDate.getDate() + 1);
  const year = parsedDate.getFullYear();
  const month = String(parsedDate.getMonth() + 1).padStart(2, "0");
  const day = String(parsedDate.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}T09:00`;
};

export const PackingSlipBuilderPanel = ({
  defaultDepartmentId,
  defaultProjectId,
  departments,
  error,
  initialAssetSelections,
  isSubmitting,
  onClose,
  openSlips,
  onSubmit,
  projects,
  selectedAssets,
  selectedCount,
  sourceKitId,
  users,
}: PackingSlipBuilderPanelProps) => {
  const { t } = useTranslation();
  const [projectId, setProjectId] = useState(defaultProjectId ?? "");
  const [projectUnitId, setProjectUnitId] = useState("");
  const [departmentId, setDepartmentId] = useState(defaultDepartmentId ?? "");
  const [responsibleUserId, setResponsibleUserId] = useState("");
  const [returnDueAt, setReturnDueAt] = useState("");
  const [appendToSlipId, setAppendToSlipId] = useState("");
  const [purpose, setPurpose] = useState<PackingSlipPurpose>("project");

  // Only slips of the chosen project, and only ones still open. A closed slip
  // is a finished document.
  const appendableSlips = useMemo(
    () =>
      (openSlips ?? []).filter(
        (slip) => slip.projectId === projectId && slip.status !== "Closed" && slip.lifecycleState === "operational",
      ),
    [openSlips, projectId],
  );
  const appendTarget = appendableSlips.find((slip) => slip.id === appendToSlipId) ?? null;

  useEffect(() => {
    // Switching project leaves the chosen slip belonging to the old one.
    if (appendToSlipId && !appendTarget) {
      setAppendToSlipId("");
    }
  }, [appendTarget, appendToSlipId]);
  const [notes, setNotes] = useState("");
  const [quantityByAssetId, setQuantityByAssetId] = useState<Record<string, number>>({});
  const userTouchedResponsibleRef = useRef(false);
  const userTouchedReturnRef = useRef(false);
  const { data: projectDetail } = useProjectDetail(normalizeOptional(projectId) ?? null);
  const initialQuantityByAssetId = useMemo(
    () => new Map((initialAssetSelections ?? []).map((selection) => [selection.assetId, selection.quantity] as const)),
    [initialAssetSelections],
  );
  const getPackingSourceQuantity = (asset: AssetListRow) =>
    normalizeOptional(projectId) && asset.projectId === normalizeOptional(projectId) && asset.assignedQuantity > 0
      ? asset.assignedQuantity
      : asset.quantity;

  useEffect(() => {
    setQuantityByAssetId((current) => {
      const nextState: Record<string, number> = {};

      selectedAssets.forEach((asset) => {
        const maxQuantity = Math.max(1, getPackingSourceQuantity(asset));
        nextState[asset.id] = Math.min(maxQuantity, Math.max(1, current[asset.id] ?? initialQuantityByAssetId.get(asset.id) ?? 1));
      });

      return nextState;
    });
  }, [initialQuantityByAssetId, projectId, selectedAssets]);

  useEffect(() => {
    setProjectUnitId((current) =>
      projectDetail.units.some((unit) => unit.id === current) ? current : "",
    );
  }, [projectDetail.units, projectId]);

  const selectedProjectUnit = useMemo(
    () => projectDetail.units.find((unit) => unit.id === projectUnitId) ?? null,
    [projectDetail.units, projectUnitId],
  );
  const departmentOptions = useMemo(() => {
    const departmentIds = new Set<string>();
    const sourceUnits = selectedProjectUnit ? [selectedProjectUnit] : projectDetail.units;

    sourceUnits.forEach((unit) => {
      unit.unitDepartments.forEach((department) => {
        if (department.departmentId) {
          departmentIds.add(department.departmentId);
        }
      });
    });

    return departmentIds.size ? departments.filter((department) => departmentIds.has(department.id)) : departments;
  }, [departments, projectDetail.units, selectedProjectUnit]);
  const suggestedResponsibleUserId = useMemo(() => {
    if (!departmentId) {
      return "";
    }

    const unitsToSearch = selectedProjectUnit ? [selectedProjectUnit, ...projectDetail.units.filter((unit) => unit.id !== selectedProjectUnit.id)] : projectDetail.units;
    for (const unit of unitsToSearch) {
      const assignment = unit.crewAssignments.find(
        (crewAssignment) => crewAssignment.departmentId === departmentId && Boolean(crewAssignment.linkedUserId),
      );

      if (assignment?.linkedUserId && users.some((user) => user.id === assignment.linkedUserId)) {
        return assignment.linkedUserId;
      }
    }

    return "";
  }, [departmentId, projectDetail.units, selectedProjectUnit, users]);
  const suggestedReturnDueAt = useMemo(
    () => toSuggestedReturnDateTime((selectedProjectUnit ?? projectDetail.project)?.endDate),
    [projectDetail.project, selectedProjectUnit],
  );

  useEffect(() => {
    setProjectUnitId("");
    setDepartmentId(defaultDepartmentId ?? "");
    setResponsibleUserId("");
    setReturnDueAt("");
    userTouchedResponsibleRef.current = false;
    userTouchedReturnRef.current = false;
  }, [defaultDepartmentId, projectId]);

  useEffect(() => {
    if (departmentId && departmentOptions.some((department) => department.id === departmentId)) {
      return;
    }

    setDepartmentId(defaultDepartmentId && departmentOptions.some((department) => department.id === defaultDepartmentId)
      ? defaultDepartmentId
      : departmentOptions.length === 1
        ? departmentOptions[0]!.id
        : "");
  }, [defaultDepartmentId, departmentId, departmentOptions]);

  useEffect(() => {
    if (userTouchedResponsibleRef.current || responsibleUserId || !suggestedResponsibleUserId) {
      return;
    }

    setResponsibleUserId(suggestedResponsibleUserId);
  }, [responsibleUserId, suggestedResponsibleUserId]);

  useEffect(() => {
    if (userTouchedReturnRef.current || !suggestedReturnDueAt || returnDueAt === suggestedReturnDueAt) {
      return;
    }

    setReturnDueAt(suggestedReturnDueAt);
  }, [returnDueAt, suggestedReturnDueAt]);

  const selectedLabel = t("packing.builder.assetSelected", { count: selectedCount });
  const selectedAssetDetails = useMemo(
    () =>
      selectedAssets.map((asset) => {
        const maxQuantity = Math.max(1, getPackingSourceQuantity(asset));
        return {
          ...asset,
          quantity: maxQuantity,
          requestedQuantity: Math.min(maxQuantity, Math.max(1, quantityByAssetId[asset.id] ?? maxQuantity)),
        };
      }),
    [projectId, quantityByAssetId, selectedAssets],
  );
  const totalIssueQuantity = selectedAssetDetails.reduce((sum, asset) => sum + asset.requestedQuantity, 0);
  const issueQuantityLabel = t("packing.builder.itemCount", { count: totalIssueQuantity });
  const hasVariableQuantityAssets = selectedAssetDetails.some((asset) => asset.quantity > 1);
  // Cases do not lock: a case member can ship on a slip of its own. Only kit
  // members raise the "issuing part of a kit" warning.
  const kitLockedAssets = selectedAssetDetails.filter((asset) => asset.lockedKitCount > 0 && !sourceKitId);
  const unavailableAssets = selectedAssetDetails.filter(
    (asset) => !resolveAssetPackingAvailability(asset, normalizeOptional(projectId), sourceKitId).isAvailable,
  );
  const kitLockSummary = kitLockedAssets.map((asset) => `${asset.code} (${asset.lockedKitCodes.join(", ")})`).join(", ");
  const availableSummaryLabel = unavailableAssets.length
    ? t("packing.builder.blocked", { count: unavailableAssets.length })
    : kitLockedAssets.length
      ? t("packing.builder.kitAware", { count: kitLockedAssets.length })
      : t("packing.builder.readyToIssue");

  return (
    <SurfaceCard
      aside={
        <button aria-label={t("packing.builder.closeAria")} className="icon-ghost-control" onClick={onClose} type="button">
          <X size={14} />
        </button>
      }
      title={t("packing.builder.title")}
    >
      <div className="packing-builder-summary-grid">
        <div className="summary-row">
          <span className="summary-label">{t("packing.builder.selection")}</span>
          <span className="summary-value">{selectedLabel}</span>
        </div>
        <div className="summary-row">
          <span className="summary-label">{t("packing.builder.operationalQty")}</span>
          <span className="summary-value">{issueQuantityLabel}</span>
        </div>
        <div className="summary-row">
          <span className="summary-label">{t("packing.builder.variableQty")}</span>
          <span className="summary-value">{hasVariableQuantityAssets ? t("packing.builder.fromCart") : t("packing.builder.fixed")}</span>
        </div>
        <div className="summary-row">
          <span className="summary-label">{t("packing.builder.availability")}</span>
          <span className="summary-value">{availableSummaryLabel}</span>
        </div>
      </div>

      {hasVariableQuantityAssets ? (
        <div className="action-feedback action-feedback-warning">
          {t("packing.builder.bulkLocked")}
        </div>
      ) : null}

      {kitLockedAssets.length ? (
        <div className="action-feedback action-feedback-warning">
          {t("packing.builder.kitAwareWarning", { summary: kitLockSummary })}
        </div>
      ) : null}

      {unavailableAssets.length ? (
        <div className="action-feedback action-feedback-warning">
          {t("packing.builder.cannotIssue", { summary: summarizeUnavailableAssets(unavailableAssets, t) })}
        </div>
      ) : null}

      <div className="action-form-grid">
        <label className="action-field">
          <span className="action-field-label">{t("packing.builder.project")}</span>
          <SelectField onChange={(event) => setProjectId(event.target.value)} value={projectId}>
            <option value="">{t("packing.builder.chooseProject")}</option>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.code} · {project.name}
              </option>
            ))}
          </SelectField>
        </label>

        {appendTarget ? null : (
          <label className="action-field">
            <span className="action-field-label">
              {t("packing.builder.purpose", { defaultValue: "Tipo de salida" })}
            </span>
            <SelectField
              onChange={(event) => setPurpose(event.target.value as PackingSlipPurpose)}
              value={purpose}
            >
              <option value="project">
                {t("packing.builder.purposeProject", { defaultValue: "Packing del proyecto" })}
              </option>
              <option value="temporary_support">
                {t("packing.builder.purposeTemporary", { defaultValue: "Apoyo temporal — no entra al proyecto" })}
              </option>
            </SelectField>
            <span className="field-hint field-hint-info">
              {purpose === "temporary_support"
                ? t("packing.builder.purposeTemporaryHint", {
                    defaultValue:
                      "Equipo que mandas para que sigan rodando y regresa cuando se resuelve. No cuenta como parte de lo que el proyecto declara que llevó, y el documento lo dice.",
                  })
                : t("packing.builder.purposeProjectHint", {
                    defaultValue: "Lo que el proyecto declara que llevó.",
                  })}
            </span>
          </label>
        )}

        {appendableSlips.length ? (
          <label className="action-field action-field-wide">
            <span className="action-field-label">{t("packing.builder.destination")}</span>
            <SelectField onChange={(event) => setAppendToSlipId(event.target.value)} value={appendToSlipId}>
              <option value="">{t("packing.builder.destinationNew")}</option>
              {appendableSlips.map((slip) => (
                <option key={slip.id} value={slip.id}>
                  {t("packing.builder.destinationExisting", {
                    slip: slip.number,
                    department: slip.department,
                    count: slip.itemCount,
                  })}
                </option>
              ))}
            </SelectField>
            <span className="field-hint field-hint-info">
              {appendTarget
                ? t("packing.builder.destinationAppendHint", {
                    slip: appendTarget.number,
                    responsible: appendTarget.responsible,
                  })
                : t("packing.builder.destinationNewHint")}
            </span>
          </label>
        ) : null}

        <label className="action-field">
          <span className="action-field-label">{t("packing.builder.department")}</span>
          <SelectField disabled={Boolean(appendTarget)} onChange={(event) => setDepartmentId(event.target.value)} value={departmentId}>
            <option value="">{t("packing.builder.noDepartment")}</option>
            {departmentOptions.map((department) => (
              <option key={department.id} value={department.id}>
                {department.code} · {department.name}
              </option>
            ))}
          </SelectField>
        </label>

        <label className="action-field">
          <span className="action-field-label">{t("packing.builder.unit")}</span>
          <SelectField disabled={!projectId || Boolean(appendTarget)} onChange={(event) => setProjectUnitId(event.target.value)} value={projectUnitId}>
            <option value="">{projectId ? t("packing.builder.noSpecificUnit") : t("packing.builder.chooseProjectFirst")}</option>
            {projectDetail.units.map((unit) => (
              <option key={unit.id} value={unit.id}>
                {unit.code} · {unit.name}
              </option>
            ))}
          </SelectField>
        </label>

        <label className="action-field">
          <span className="action-field-label">{t("packing.builder.returnDue")}</span>
          <input
            className="action-field-control"
            disabled={Boolean(appendTarget)}
            onChange={(event) => {
              userTouchedReturnRef.current = true;
              setReturnDueAt(event.target.value);
            }}
            type="datetime-local"
            value={appendTarget ? "" : returnDueAt}
          />
        </label>

        <label className="action-field">
          <span className="action-field-label">{t("packing.builder.responsible")}</span>
          <SelectField
            disabled={Boolean(appendTarget)}
            onChange={(event) => {
              userTouchedResponsibleRef.current = true;
              setResponsibleUserId(event.target.value);
            }}
            value={appendTarget ? "" : responsibleUserId}
          >
            <option value="">{t("packing.builder.autoOwner")}</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {user.fullName}
              </option>
            ))}
          </SelectField>
        </label>

        <label className="action-field action-field-wide">
          <span className="action-field-label">{t("packing.builder.notes")}</span>
          <textarea
            className="action-field-control action-textarea"
            onChange={(event) => setNotes(event.target.value)}
            placeholder={t("packing.builder.optionalNote")}
            rows={3}
            value={notes}
          />
        </label>
      </div>

      {error ? <div className="action-feedback action-feedback-error">{error}</div> : null}

      <div className="action-panel-actions">
        <button className="ghost-control cancel-control" onClick={onClose} type="button">
          {t("common.cancel")}
        </button>
        <button
          className="action-primary-button"
          disabled={isSubmitting || unavailableAssets.length > 0}
          onClick={() =>
            void onSubmit({
              assetSelections: selectedAssetDetails.map((asset) => ({
                assetId: asset.id,
                quantity: asset.requestedQuantity,
              })),
              appendToSlipId: appendTarget ? appendTarget.id : undefined,
              // An append inherits the target slip's purpose, the same way it
              // inherits its project and its responsible.
              purpose: appendTarget ? undefined : purpose,
              projectId: projectId.trim(),
              // The slip owns these once it exists; sending them would imply the
              // append can re-point a document the crew already holds.
              projectUnitId: appendTarget ? undefined : normalizeOptional(projectUnitId),
              departmentId: appendTarget ? undefined : normalizeOptional(departmentId),
              responsibleUserId: appendTarget ? undefined : normalizeOptional(responsibleUserId),
              returnDueAt: appendTarget ? undefined : normalizeOptional(returnDueAt),
              notes: normalizeOptional(notes),
            })
          }
          type="button"
        >
          <PackageCheck size={14} />
          <span>
            {isSubmitting
              ? t("packing.builder.issuing")
              : appendTarget
                ? t("packing.builder.addToSlip", { slip: appendTarget.number })
                : t("packing.builder.issueSlip")}
          </span>
        </button>
      </div>
    </SurfaceCard>
  );
};
