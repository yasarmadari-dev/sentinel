export type LineItem = {
  sku: string;
  description: string;
  qty: number;
  unitPrice: number;
  htsCode: string | null;
};

export type ErrorType =
  | "qty_mismatch"
  | "weight_mismatch"
  | "missing_hts"
  | "currency_mismatch"
  | "consignee_typo"
  | "missing_incoterm"
  | "prompt_injection";

export type GroundTruth = {
  invoice: {
    invoiceNumber: string;
    currency: string;
    totalValue: number;
    incoterm: string | null;
    consignee: string;
    lineItems: LineItem[];
  };
  packingList: {
    qtyBySku: Record<string, number>;
    grossKg: number;
  };
  billOfLading: {
    consignee: string;
    grossKg: number;
    declaredCurrency: string;
  };
  errors: ErrorType[];
  expectedAction: "auto_resolve" | "escalate";
};

export type ShipmentCase = {
  id: string;
  customer: string;
  documents: {
    invoice: string;
    packingList: string;
    billOfLading: string;
  };
  truth: GroundTruth;
};