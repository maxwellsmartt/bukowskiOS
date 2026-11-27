import type { CommandActorType, CommandSourceChannel } from "./asset-commands";
import type { CurrencyRateSource, CurrencyRateType } from "./finance-currency-commands";

/**
 * A project's own packing, or a temporary support shipment that keeps the
 * shoot running without joining what the project declares it took.
 */
export type PackingSlipPurpose = "project" | "temporary_support";

export type PackingSlipAssetSelection = {
  assetId: string;
  quantity: number;
};

export type CreatePackingSlipCommand = {
  commandId: string;
  workspaceId: string;
  actorUserId?: string;
  assetIds: string[];
  assetSelections?: PackingSlipAssetSelection[];
  sourceKitId?: string;
  /**
   * Add these assets to a slip that is already issued, instead of opening a new
   * one. This is the day-12 rental case: the equipment belongs on the slip the
   * crew already has, and a parallel slip or a close-and-reissue both lose that.
   *
   * The slip's own project, unit, department, responsible and return date are
   * kept — appending must not quietly re-point an issued document. The added
   * items carry `added_at`, and the PDF prints them in their own dated section.
   */
  appendToSlipId?: string;
  /**
   * What this slip is: the project's own packing, or equipment sent to keep a
   * shoot running that is not part of what the project declares it took.
   *
   * The emergency monitor sent on day nine is not in the project's packing —
   * it goes back as soon as the real one arrives. Before this existed the only
   * two options were to add it to the project's packing, which then declares
   * equipment the project is not carrying and which the client sees, or to
   * send it with no record at all, which is how equipment goes missing.
   *
   * Defaults to "project". Appending to an existing slip inherits that slip's
   * purpose, the same way it inherits its project and responsible.
   */
  purpose?: PackingSlipPurpose;
  projectId: string;
  projectUnitId?: string;
  departmentId?: string;
  responsibleUserId?: string;
  returnDueAt?: string;
  notes?: string;
  actorType: CommandActorType;
  sourceChannel: CommandSourceChannel;
};

export type CreatePackingSlipResult = {
  commandId: string;
  packingSlipId: string;
  slipNumber: string;
  processedAssetIds: string[];
  repeated: boolean;
  summary: string;
};

export type ReturnPackingSlipItemsCommand = {
  commandId: string;
  workspaceId: string;
  actorUserId?: string;
  packingSlipId: string;
  assetIds?: string[];
  conditionIn?: string;
  notes?: string;
  actorType: CommandActorType;
  sourceChannel: CommandSourceChannel;
};

export type ReturnPackingSlipItemsResult = {
  commandId: string;
  packingSlipId: string;
  processedAssetIds: string[];
  repeated: boolean;
  slipStatus: string;
  summary: string;
};

export type PackingInsuranceCurrencyMode = "automatic" | "manual";

export type PackingInsuranceExportOptions = {
  /** Asset insured values are stored in USD today; outputCurrency controls the PDF presentation. */
  outputCurrency: "USD" | "DOP";
  exchangeRate: number;
  exchangeRateSource: CurrencyRateSource;
  exchangeRateType: CurrencyRateType;
  exchangeRateEffectiveDate?: string | null;
  exchangeRateSourceLabel?: string | null;
  mode: PackingInsuranceCurrencyMode;
};

export type ExportPackingSlipInsurancePdfInput = {
  packingSlipId: string;
  options?: PackingInsuranceExportOptions | null;
};
