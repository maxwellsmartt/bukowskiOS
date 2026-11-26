import type { CommandActorType, CommandSourceChannel } from "./asset-commands";
import type { CurrencyRateSource, CurrencyRateType } from "./finance-currency-commands";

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
