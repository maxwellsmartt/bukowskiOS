import { PackagePlus, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import type { CatalogSnapshot } from "@contracts";
import { SelectField } from "@shared/components/SelectField";
import { SurfaceCard } from "@shared/components/SurfaceCard";
import { mintAssetCode } from "@shared/lib/assetCodes";
import { composeAssetName } from "@shared/lib/assetNaming";

/**
 * Equipment that joins a project in the middle of it: bought on location,
 * handed to the technician on set, or pulled from a drawer at 7am.
 *
 * This is the step that failed most. Registering it properly meant leaving the
 * slip, opening the inventory, filling a form built for a careful desk session,
 * and then coming back to find the slip and add the item — four screens for
 * something that happens in a hurry, so it did not happen at all and the
 * equipment travelled unrecorded.
 *
 * So: one screen, the fewest fields that still produce a real record, and what
 * is not known gets marked as pending rather than invented. The asset is
 * created and lands on this slip in one action.
 */

export type QuickAssetEntryDraft = {
  brand: string;
  model: string;
  name: string;
  categoryId: string;
  quantity: number;
  internalCode: string;
  serialNumber?: string;
  pendingFields: string[];
  notes?: string;
};

type QuickAssetEntryPanelProps = {
  categories: CatalogSnapshot["categories"];
  error: string | null;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (value: QuickAssetEntryDraft) => Promise<void>;
  slipNumber: string;
};

export const QuickAssetEntryPanel = ({
  categories,
  error,
  isSubmitting,
  onClose,
  onSubmit,
  slipNumber,
}: QuickAssetEntryPanelProps) => {
  const { t } = useTranslation();
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [internalCode, setInternalCode] = useState("");
  // Minted once per panel, so the number the technician sees in the summary is
  // the number the equipment ends up carrying.
  const [mintedCode] = useState(mintAssetCode);
  const [serialNumber, setSerialNumber] = useState("");
  const [notes, setNotes] = useState("");

  const name = useMemo(() => composeAssetName({ brand, model }), [brand, model]);
  const parsedQuantity = Number.parseInt(quantity, 10);
  const validQuantity = Number.isInteger(parsedQuantity) && parsedQuantity > 0 ? parsedQuantity : 0;
  const canSubmit = !isSubmitting && name.trim().length > 0 && Boolean(categoryId) && validQuantity > 0;

  // What is left blank is not silently fine: it comes back as a pending mark,
  // which is findable, instead of an empty cell nobody ever returns to.
  const pendingFields = useMemo(() => {
    const fields: string[] = [];

    if (!internalCode.trim()) {
      fields.push("codigo");
    }

    if (!serialNumber.trim()) {
      fields.push("serial");
    }

    return fields;
  }, [internalCode, serialNumber]);

  return (
    <SurfaceCard
      aside={
        <button aria-label={t("common.close", { defaultValue: "Cerrar" })} className="icon-ghost-control" onClick={onClose} type="button">
          <X size={14} />
        </button>
      }
      className="packing-detail-card"
      subtitle={t("packing.quickEntry.subtitle", {
        defaultValue: "Se registra en el inventario y entra a {{slip}} en un solo paso.",
        slip: slipNumber,
      })}
      title={t("packing.quickEntry.title", { defaultValue: "Equipo que entra ahora" })}
    >
      <div className="action-form-grid">
        <label className="action-field">
          <span className="action-field-label">{t("packing.quickEntry.brand", { defaultValue: "Marca" })}</span>
          <input
            autoFocus
            className="action-field-control"
            onChange={(event) => setBrand(event.target.value)}
            placeholder={t("packing.quickEntry.brandPlaceholder", { defaultValue: "SmallHD" })}
            value={brand}
          />
        </label>

        <label className="action-field">
          <span className="action-field-label">{t("packing.quickEntry.model", { defaultValue: "Modelo" })}</span>
          <input
            className="action-field-control"
            onChange={(event) => setModel(event.target.value)}
            placeholder={t("packing.quickEntry.modelPlaceholder", { defaultValue: "Cine 7" })}
            value={model}
          />
        </label>

        <label className="action-field">
          <span className="action-field-label">{t("packing.quickEntry.category", { defaultValue: "Categoría" })}</span>
          <SelectField onChange={(event) => setCategoryId(event.target.value)} value={categoryId}>
            <option value="">{t("packing.quickEntry.chooseCategory", { defaultValue: "Elegir categoría" })}</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.code} · {category.name}
              </option>
            ))}
          </SelectField>
        </label>

        <label className="action-field">
          <span className="action-field-label">{t("packing.quickEntry.quantity", { defaultValue: "Cantidad" })}</span>
          <input
            className="action-field-control"
            inputMode="numeric"
            min={1}
            onChange={(event) => setQuantity(event.target.value)}
            type="number"
            value={quantity}
          />
        </label>

        <label className="action-field">
          <span className="action-field-label">{t("packing.quickEntry.code", { defaultValue: "Código interno" })}</span>
          <input
            className="action-field-control"
            onChange={(event) => setInternalCode(event.target.value)}
            placeholder={mintedCode}
            value={internalCode}
          />
        </label>

        <label className="action-field">
          <span className="action-field-label">{t("packing.quickEntry.serial", { defaultValue: "Serial" })}</span>
          <input
            className="action-field-control"
            onChange={(event) => setSerialNumber(event.target.value)}
            placeholder={t("packing.quickEntry.serialPlaceholder", { defaultValue: "En blanco: queda pendiente" })}
            value={serialNumber}
          />
        </label>

        <label className="action-field action-field-wide">
          <span className="action-field-label">{t("packing.quickEntry.notes", { defaultValue: "De dónde salió" })}</span>
          <input
            className="action-field-control"
            onChange={(event) => setNotes(event.target.value)}
            placeholder={t("packing.quickEntry.notesPlaceholder", {
              defaultValue: "Comprado en ruta, prestado por otra producción, llegó del taller…",
            })}
            value={notes}
          />
        </label>
      </div>

      <div className="action-panel-summary">
        <span>{name.trim() || t("packing.quickEntry.nameEmpty", { defaultValue: "Marca y modelo arman el nombre" })}</span>
        {internalCode.trim() ? null : (
          <span>
            {t("packing.quickEntry.mintedCode", {
              defaultValue: "Se le pone el código {{code}}. Escríbelo en el equipo con cinta.",
              code: mintedCode,
            })}
          </span>
        )}
        {pendingFields.length ? (
          <span>
            {t("packing.quickEntry.willMarkPending", {
              defaultValue: "Queda pendiente: {{fields}}",
              fields: pendingFields.map((field) => t(`assets.pendingFields.${field}`, { defaultValue: field })).join(", "),
            })}
          </span>
        ) : null}
      </div>

      {error ? <div className="action-feedback action-feedback-error">{error}</div> : null}

      <div className="action-panel-actions">
        <button className="ghost-control cancel-control" onClick={onClose} type="button">
          {t("common.cancel")}
        </button>
        <button
          className="action-primary-button"
          disabled={!canSubmit}
          onClick={() =>
            void onSubmit({
              brand: brand.trim(),
              model: model.trim(),
              name: name.trim(),
              categoryId,
              quantity: validQuantity,
              internalCode: internalCode.trim() || mintedCode,
              serialNumber: serialNumber.trim() || undefined,
              pendingFields,
              notes: notes.trim() || undefined,
            })
          }
          type="button"
        >
          <PackagePlus size={14} />
          <span>
            {isSubmitting
              ? t("packing.quickEntry.adding", { defaultValue: "Agregando…" })
              : t("packing.quickEntry.add", { defaultValue: "Registrar y agregar al slip" })}
          </span>
        </button>
      </div>
    </SurfaceCard>
  );
};
