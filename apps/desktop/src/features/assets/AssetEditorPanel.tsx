import { Archive, Save, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import type { AssetEditorSnapshot, CatalogSnapshot } from "@contracts";
import { ConfirmDialog } from "@shared/components/ConfirmDialog";
import { SelectField } from "@shared/components/SelectField";
import { StatusBadge } from "@shared/components/StatusBadge";
import { SurfaceCard } from "@shared/components/SurfaceCard";
import { mintAssetCode } from "@shared/lib/assetCodes";
import { composeAssetName, findAssetNameWarnings } from "@shared/lib/assetNaming";

export type AssetEditorDraft = {
  name: string;
  internalCode: string;
  categoryId: string;
  brand?: string;
  model?: string;
  serialNumber?: string;
  description?: string;
  defaultLocationId?: string;
  conditionStatus: string;
  notes?: string;
  purchasePrice?: number;
  additionalCosts?: number;
  replacementValue?: number;
  currentBookValue?: number;
  ownershipType?: string;
  rentalSupplier?: string;
  rentalReturnDue?: string;
  pendingFields?: string[];
  missingParts?: Array<{ part: string; note?: string }>;
  qrCodeValue?: string;
};

type AssetEditorPanelProps = {
  categories: CatalogSnapshot["categories"];
  error: string | null;
  initialValue?: AssetEditorSnapshot | null;
  isArchiving?: boolean;
  isSubmitting: boolean;
  locations: CatalogSnapshot["locations"];
  mode: "create" | "edit";
  onArchive?: () => Promise<void>;
  onClose: () => void;
  onSubmit: (value: AssetEditorDraft) => Promise<void>;
};

const conditionOptions = ["Good", "Review", "Damaged"] as const;
const ownershipValues = ["owned", "rented", "consigned"] as const;
/**
 * The closed list of what an asset can be missing. Same order the form asks for
 * the fields in, so the row reads as "which of these do I not have".
 */
const pendingFieldValues = ["codigo", "serial", "categoria", "ubicacion", "modelo", "cantidad", "nombre"] as const;

const normalizeOptional = (value: string) => {
  const nextValue = value.trim();
  return nextValue ? nextValue : undefined;
};

export const AssetEditorPanel = ({
  categories,
  error,
  initialValue,
  isArchiving = false,
  isSubmitting,
  locations,
  mode,
  onArchive,
  onClose,
  onSubmit,
}: AssetEditorPanelProps) => {
  const { t } = useTranslation();
  const [confirmArchiveOpen, setConfirmArchiveOpen] = useState(false);
  const [manualName, setManualName] = useState(initialValue?.name ?? "");
  // Composed for a new asset; left alone for one that already exists, because
  // "LAPTOP DE QTAKE G" is how that machine is known and the manual's own rule
  // is to respect the equipment's name.
  const [isNameAuto, setIsNameAuto] = useState(mode === "create");
  // A new asset without a code is saved anyway, with one the app invents.
  // Minted up front rather than on submit, so the technician sees the number
  // before saving and can write it on the equipment with tape.
  const [mintedCode] = useState(() => (mode === "create" ? mintAssetCode() : ""));
  const [internalCode, setInternalCode] = useState(initialValue?.internalCode ?? mintedCode);
  const [categoryId, setCategoryId] = useState(initialValue?.categoryId ?? categories[0]?.id ?? "");
  const [brand, setBrand] = useState(initialValue?.brand ?? "");
  const [model, setModel] = useState(initialValue?.model ?? "");
  const [serialNumber, setSerialNumber] = useState(initialValue?.serialNumber ?? "");
  const [description, setDescription] = useState(initialValue?.description ?? "");
  // Guard against orphaned/legacy location references (e.g. left by the Rentman
  // 2021 import): if the stored location is no longer in the catalog, start the
  // field empty so the displayed placeholder matches what actually gets saved.
  const [defaultLocationId, setDefaultLocationId] = useState(
    initialValue?.defaultLocationId && locations.some((location) => location.id === initialValue.defaultLocationId)
      ? initialValue.defaultLocationId
      : "",
  );
  const [conditionStatus, setConditionStatus] = useState(initialValue?.conditionStatus ?? "Good");
  const [notes, setNotes] = useState(initialValue?.notes ?? "");
  const [purchasePrice, setPurchasePrice] = useState(
    typeof initialValue?.purchasePrice === "number" ? String(initialValue.purchasePrice) : "",
  );
  const [additionalCosts, setAdditionalCosts] = useState(
    typeof initialValue?.additionalCosts === "number" ? String(initialValue.additionalCosts) : "",
  );
  const [replacementValue, setReplacementValue] = useState(
    typeof initialValue?.replacementValue === "number" ? String(initialValue.replacementValue) : "",
  );
  const [currentBookValue, setCurrentBookValue] = useState(
    typeof initialValue?.currentBookValue === "number" ? String(initialValue.currentBookValue) : "",
  );
  const [ownershipType, setOwnershipType] = useState(initialValue?.ownershipType ?? "owned");
  const [rentalSupplier, setRentalSupplier] = useState(initialValue?.rentalSupplier ?? "");
  const [rentalReturnDue, setRentalReturnDue] = useState(initialValue?.rentalReturnDue ?? "");
  const [pendingFields, setPendingFields] = useState<string[]>(initialValue?.pendingFields ?? []);
  const [missingParts, setMissingParts] = useState<string[]>(
    (initialValue?.missingParts ?? []).map((entry) => entry.part),
  );
  const [missingPartDraft, setMissingPartDraft] = useState("");
  const [qrCodeValue, setQrCodeValue] = useState(initialValue?.qrCodeValue ?? initialValue?.primaryCodeValue ?? "");

  const title = mode === "create" ? t("assets.editor.titleNew") : t("assets.editor.titleEdit");
  const primaryCodeValue = useMemo(
    () => initialValue?.primaryCodeValue || qrCodeValue.trim() || t("assets.editor.willGenerate"),
    [initialValue, qrCodeValue, t],
  );

  const composedName = useMemo(() => composeAssetName({ brand, model }), [brand, model]);
  // What actually gets saved: the composed name while the app is filling it in,
  // the typed one once the technician takes over.
  const name = isNameAuto ? composedName : manualName;
  // A code the app invented is a code nobody has confirmed, so it goes out
  // marked pending — otherwise it reads like a label somebody wrote down.
  const isCodeMinted = Boolean(mintedCode) && internalCode.trim().toUpperCase() === mintedCode;

  const addMissingPart = () => {
    const part = missingPartDraft.trim();

    if (!part) {
      return;
    }

    setMissingParts((current) =>
      current.some((value) => value.toLowerCase() === part.toLowerCase()) ? current : [...current, part],
    );
    setMissingPartDraft("");
  };

  const nameWarnings = useMemo(
    () => (isNameAuto ? [] : findAssetNameWarnings(manualName, { brand, model })),
    [brand, isNameAuto, manualName, model],
  );

  return (
    <SurfaceCard
      aside={
        <button aria-label={t("assets.editor.close")} className="icon-ghost-control" onClick={onClose} type="button">
          <X size={14} />
        </button>
      }
      title={title}
    >
      {mode === "edit" ? (
        <div className="summary-grid compact-summary-grid">
          <div className="summary-row">
            <span className="summary-label">{t("assets.editor.primaryCode")}</span>
            <span className="summary-value">{primaryCodeValue}</span>
          </div>
          <div className="summary-row">
            <span className="summary-label">{t("assets.editor.status")}</span>
            <span className="summary-value">
              <StatusBadge tone={initialValue?.isActive ? "success" : "neutral"}>
                {initialValue?.isActive ? t("assets.editor.active") : t("assets.editor.archived")}
              </StatusBadge>
            </span>
          </div>
        </div>
      ) : null}

      <div className="action-form-grid">
        {/*
          Brand and model come before the name because the name is built from
          them. The manual spends a page on MARCA + MODELO + RASGO and on the
          six ways the sheets broke it; composing the name makes the formula
          structural instead of a rule to remember. They used to sit behind
          "more details" together with the serial — the three things a
          technician actually reads off the equipment in hand.
        */}
        <label className="action-field">
          <span className="action-field-label">{t("assets.editor.brand")}</span>
          <input className="action-field-control" onChange={(event) => setBrand(event.target.value)} value={brand} />
        </label>

        <label className="action-field">
          <span className="action-field-label">{t("assets.editor.model")}</span>
          <input className="action-field-control" onChange={(event) => setModel(event.target.value)} value={model} />
        </label>

        <label className="action-field action-field-wide">
          <span className="action-field-label action-field-label-with-action">
            {t("assets.editor.name")}
            <button
              className="action-field-label-action"
              onClick={() => {
                if (isNameAuto) {
                  setManualName(composedName);
                  setIsNameAuto(false);
                  return;
                }
                setIsNameAuto(true);
              }}
              type="button"
            >
              {isNameAuto ? t("assets.editor.nameWriteByHand") : t("assets.editor.nameRebuild")}
            </button>
          </span>
          <input
            className="action-field-control"
            onChange={(event) => setManualName(event.target.value)}
            readOnly={isNameAuto}
            value={name}
          />
          {isNameAuto ? (
            <span className="field-hint field-hint-info">{t("assets.editor.nameAutoHint")}</span>
          ) : (
            nameWarnings.map((warning) => (
              <span className="field-hint field-hint-warning" key={warning}>
                {t(`assets.editor.nameWarnings.${warning}`)}
              </span>
            ))
          )}
        </label>

        <label className="action-field">
          <span className="action-field-label">{t("assets.editor.serial")}</span>
          <input className="action-field-control" onChange={(event) => setSerialNumber(event.target.value)} value={serialNumber} />
        </label>

        <label className="action-field">
          <span className="action-field-label">{t("assets.editor.assetCode")}</span>
          <input
            className="action-field-control"
            onChange={(event) => setInternalCode(event.target.value.toUpperCase())}
            value={internalCode}
          />
          {isCodeMinted ? (
            <span className="field-hint field-hint-info">
              {t("assets.editor.mintedCodeHint", {
                defaultValue:
                  "Lo puso el app porque no escribiste uno. Escríbelo en el equipo con cinta, o cámbialo por el de la etiqueta. Queda marcado como código pendiente.",
              })}
            </span>
          ) : null}
        </label>

        <label className="action-field">
          <span className="action-field-label">{t("assets.editor.category")}</span>
          <SelectField onChange={(event) => setCategoryId(event.target.value)} value={categoryId}>
            <option value="">{t("assets.editor.chooseCategory")}</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.code} · {category.name}
              </option>
            ))}
          </SelectField>
        </label>

        <label className="action-field">
          <span className="action-field-label">{t("assets.editor.defaultLocation")}</span>
          <SelectField onChange={(event) => setDefaultLocationId(event.target.value)} value={defaultLocationId}>
            <option value="">{t("assets.editor.noDefaultLocation")}</option>
            {locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.code} · {location.name}
              </option>
            ))}
          </SelectField>
        </label>

        <fieldset className="action-field action-field-wide pending-fieldset">
          <legend className="action-field-label">{t("assets.editor.pending")}</legend>
          <div className="pending-options">
            {pendingFieldValues.map((field) => {
              const isOn = pendingFields.includes(field);
              return (
                <button
                  aria-pressed={isOn}
                  className={`pending-option${isOn ? " is-on" : ""}`}
                  key={field}
                  onClick={() =>
                    setPendingFields((current) =>
                      current.includes(field) ? current.filter((value) => value !== field) : [...current, field],
                    )
                  }
                  type="button"
                >
                  {t(`assets.pendingFields.${field}`)}
                </button>
              );
            })}
          </div>
          <span className="field-hint field-hint-info">{t("assets.editor.pendingHint")}</span>
        </fieldset>

        <fieldset className="action-field action-field-wide pending-fieldset">
          <legend className="action-field-label">
            {t("assets.editor.missingParts", { defaultValue: "Piezas que le faltan" })}
          </legend>
          {missingParts.length ? (
            <div className="pending-options">
              {missingParts.map((part) => (
                <button
                  className="pending-option is-on"
                  key={part}
                  onClick={() => setMissingParts((current) => current.filter((value) => value !== part))}
                  title={t("assets.editor.missingPartRemove", { defaultValue: "Quitar: ya no le falta" })}
                  type="button"
                >
                  {part}
                  <X aria-hidden size={11} />
                </button>
              ))}
            </div>
          ) : null}
          <div className="missing-part-entry">
            <input
              className="action-input"
              onChange={(event) => setMissingPartDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  addMissingPart();
                }
              }}
              placeholder={t("assets.editor.missingPartPlaceholder", { defaultValue: "Power, cable HDMI, montura…" })}
              value={missingPartDraft}
            />
            <button
              className="ghost-control"
              disabled={!missingPartDraft.trim()}
              onClick={addMissingPart}
              type="button"
            >
              {t("assets.editor.missingPartAdd", { defaultValue: "Agregar" })}
            </button>
          </div>
          <span className="field-hint field-hint-info">
            {t("assets.editor.missingPartsHint", {
              defaultValue:
                "El equipo funciona pero le falta una pieza. No es lo mismo que Dañado: un equipo incompleto se sigue usando y por eso nadie lo reporta.",
            })}
          </span>
        </fieldset>

        <label className="action-field">
          <span className="action-field-label">{t("assets.editor.condition")}</span>
          <SelectField onChange={(event) => setConditionStatus(event.target.value)} value={conditionStatus}>
            {conditionOptions.map((option) => (
              <option key={option} value={option}>
                {t(`assets.editor.conditions.${option}`)}
              </option>
            ))}
          </SelectField>
        </label>

      </div>

      <details className="detail-disclosure">
        <summary className="detail-disclosure-summary">{t("assets.editor.moreDetails")}</summary>
        <div className="detail-disclosure-content">
          <div className="action-form-grid">
            <label className="action-field">
              <span className="action-field-label">{t("assets.editor.ownership")}</span>
              <SelectField onChange={(event) => setOwnershipType(event.target.value)} value={ownershipType}>
                {ownershipValues.map((value) => (
                  <option key={value} value={value}>
                    {t(`assets.editor.ownershipTypes.${value}`)}
                  </option>
                ))}
              </SelectField>
            </label>

            {ownershipType !== "owned" ? (
              <>
                <label className="action-field">
                  <span className="action-field-label">{t("assets.editor.rentalSupplier")}</span>
                  <input
                    className="action-field-control"
                    onChange={(event) => setRentalSupplier(event.target.value)}
                    value={rentalSupplier}
                  />
                </label>

                <label className="action-field">
                  <span className="action-field-label">{t("assets.editor.rentalReturnDue")}</span>
                  <input
                    className="action-field-control"
                    onChange={(event) => setRentalReturnDue(event.target.value)}
                    type="date"
                    value={rentalReturnDue ? rentalReturnDue.slice(0, 10) : ""}
                  />
                  <span className="field-hint field-hint-info">{t("assets.editor.rentalReturnDueHint")}</span>
                </label>
              </>
            ) : null}

            <div className="action-form-section-label action-field-wide">{t("assets.editor.insuranceValues")}</div>

            <label className="action-field">
              <span className="action-field-label">{t("assets.editor.purchasePrice")}</span>
              <input
                className="action-field-control"
                inputMode="decimal"
                onChange={(event) => setPurchasePrice(event.target.value)}
                placeholder={t("assets.editor.placeholders.optional")}
                value={purchasePrice}
              />
            </label>

            <label className="action-field">
              <span className="action-field-label">{t("assets.editor.additionalCosts")}</span>
              <input
                className="action-field-control"
                inputMode="decimal"
                onChange={(event) => setAdditionalCosts(event.target.value)}
                placeholder={t("assets.editor.placeholders.shippingCustoms")}
                value={additionalCosts}
              />
            </label>

            <label className="action-field">
              <span className="action-field-label">{t("assets.editor.currentValue")}</span>
              <input
                className="action-field-control"
                inputMode="decimal"
                onChange={(event) => setCurrentBookValue(event.target.value)}
                placeholder={t("assets.editor.placeholders.manualInsured")}
                value={currentBookValue}
              />
            </label>

            <label className="action-field">
              <span className="action-field-label">{t("assets.editor.replacementValue")}</span>
              <input
                className="action-field-control"
                inputMode="decimal"
                onChange={(event) => setReplacementValue(event.target.value)}
                placeholder="Optional"
                value={replacementValue}
              />
            </label>

            <label className="action-field action-field-wide">
              <span className="action-field-label">{t("assets.editor.qrValue")}</span>
              <input
                className="action-field-control"
                onChange={(event) => setQrCodeValue(event.target.value)}
                placeholder={t("assets.editor.placeholders.qrAuto")}
                value={qrCodeValue}
              />
            </label>

            <label className="action-field action-field-wide">
              <span className="action-field-label">{t("assets.editor.description")}</span>
              <textarea
                className="action-field-control action-textarea"
                onChange={(event) => setDescription(event.target.value)}
                placeholder={t("assets.editor.placeholders.shortDescription")}
                rows={3}
                value={description}
              />
            </label>

            <label className="action-field action-field-wide">
              <span className="action-field-label">{t("assets.editor.notes")}</span>
              <textarea
                className="action-field-control action-textarea"
                onChange={(event) => setNotes(event.target.value)}
                placeholder={t("assets.editor.placeholders.optionalNote")}
                rows={3}
                value={notes}
              />
            </label>
          </div>
        </div>
      </details>

      {error ? <div className="action-feedback action-feedback-error">{error}</div> : null}

      <div className="action-panel-actions">
        {mode === "edit" && onArchive ? (
          <button className="ghost-control" disabled={isArchiving} onClick={() => setConfirmArchiveOpen(true)} type="button">
            <Archive size={14} />
            <span>{isArchiving ? t("assets.editor.archiving") : t("assets.editor.archiveAsset")}</span>
          </button>
        ) : (
          <button className="ghost-control cancel-control" onClick={onClose} type="button">
            {t("assets.editor.cancel")}
          </button>
        )}

        <button
          className="action-primary-button"
          disabled={isSubmitting}
          onClick={() =>
            void onSubmit({
              name: name.trim(),
              internalCode: internalCode.trim().toUpperCase(),
              categoryId,
              brand: normalizeOptional(brand),
              model: normalizeOptional(model),
              serialNumber: normalizeOptional(serialNumber),
              // Only sent when the equipment is not ours; switching back to
              // "owned" clears them rather than leaving a stale return date
              // that nothing will ever act on.
              rentalSupplier: ownershipType === "owned" ? undefined : normalizeOptional(rentalSupplier),
              rentalReturnDue: ownershipType === "owned" ? undefined : normalizeOptional(rentalReturnDue),
              pendingFields: isCodeMinted && !pendingFields.includes("codigo") ? [...pendingFields, "codigo"] : pendingFields,
              missingParts: missingParts.map((part) => ({ part })),
              description: normalizeOptional(description),
              defaultLocationId: normalizeOptional(defaultLocationId),
              conditionStatus,
              notes: normalizeOptional(notes),
              purchasePrice: normalizeOptional(purchasePrice) ? Number(purchasePrice) : undefined,
              additionalCosts: normalizeOptional(additionalCosts) ? Number(additionalCosts) : undefined,
              replacementValue: normalizeOptional(replacementValue) ? Number(replacementValue) : undefined,
              currentBookValue: normalizeOptional(currentBookValue) ? Number(currentBookValue) : undefined,
              ownershipType: normalizeOptional(ownershipType) ?? "owned",
              qrCodeValue: normalizeOptional(qrCodeValue),
            })
          }
          type="button"
        >
          <Save size={14} />
          <span>{isSubmitting ? t("assets.editor.saving") : mode === "create" ? t("assets.editor.createAsset") : t("assets.editor.saveAsset")}</span>
        </button>
      </div>

      <ConfirmDialog
        body={t("assets.editor.archiveConfirmBody")}
        confirmLabel={t("assets.editor.archiveAsset")}
        isOpen={confirmArchiveOpen}
        isSubmitting={isArchiving}
        onCancel={() => setConfirmArchiveOpen(false)}
        onConfirm={async () => {
          await onArchive?.();
          setConfirmArchiveOpen(false);
        }}
        title={t("assets.editor.archiveAsset")}
        tone="danger"
      />
    </SurfaceCard>
  );
};
