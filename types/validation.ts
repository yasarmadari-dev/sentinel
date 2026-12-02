import type { ErrorType, GroundTruth } from "./shipment";

// The structured data read from the three documents.
// On Day 6, Claude will produce this from the raw text.
export type ExtractedShipment = Pick<
  GroundTruth,
  "invoice" | "packingList" | "billOfLading"
>;

// One problem found by a validator
export type Issue = {
  type: ErrorType;
  message: string;
};