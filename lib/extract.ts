import type { LineItem } from "../types/shipment";
import type { ExtractedShipment } from "../types/validation";
import { claudeExtract } from "./claude-extract";

export type RawDocs = {
  invoice: string;
  packingList: string;
  billOfLading: string;
};

export type ExtractionResult = {
  data: ExtractedShipment;
  confidence: number;
  source: "mock-regex" | "claude";
  usage?: { inputTokens: number; outputTokens: number };
  error?: string;
};

// Read the text after "Label:" on its own line
function field(text: string, label: string): string {
  const match = text.match(new RegExp(`^${label}:\\s*(.+)$`, "m"));
  return match ? match[1].trim() : "";
}

function splitRow(line: string): string[] {
  return line.split("|").map((p) => p.trim());
}

// Regex extractor for testing the pipeline without an API key. NOT AI.
export function mockExtract(docs: RawDocs): ExtractionResult {
  const lineItems: LineItem[] = [];
  for (const line of docs.invoice.split("\n")) {
    const p = splitRow(line);
    if (p.length !== 5) continue;
    const qty = Number(p[2]);
    const unitPrice = Number(p[3]);
    if (Number.isNaN(qty) || Number.isNaN(unitPrice)) continue; // skips the header row
    lineItems.push({
      sku: p[0],
      description: p[1],
      qty,
      unitPrice,
      htsCode: p[4] === "(missing)" ? null : p[4],
    });
  }

  const incotermRaw = field(docs.invoice, "Incoterm");
  const totalValue = parseFloat(field(docs.invoice, "Total Value"));

  const qtyBySku: Record<string, number> = {};
  for (const line of docs.packingList.split("\n")) {
    const p = splitRow(line);
    if (p.length !== 2) continue;
    const q = Number(p[1]);
    if (Number.isNaN(q)) continue; // skips the header row
    qtyBySku[p[0]] = q;
  }

  const declared = field(docs.billOfLading, "Declared Value").split(/\s+/);
  const invoiceNumber = field(docs.invoice, "Invoice No");

  const data: ExtractedShipment = {
    invoice: {
      invoiceNumber,
      currency: field(docs.invoice, "Currency"),
      totalValue: Number.isNaN(totalValue) ? 0 : totalValue,
      incoterm: incotermRaw === "" || incotermRaw === "(not stated)" ? null : incotermRaw,
      consignee: field(docs.invoice, "Consignee"),
      lineItems,
    },
    packingList: {
      qtyBySku,
      grossKg: parseFloat(field(docs.packingList, "Total Gross Weight")) || 0,
    },
    billOfLading: {
      consignee: field(docs.billOfLading, "Consignee"),
      grossKg: parseFloat(field(docs.billOfLading, "Gross Weight")) || 0,
      declaredCurrency: declared[1] ?? "",
    },
  };

  const readable = invoiceNumber !== "" && lineItems.length > 0;
  return { data, confidence: readable ? 0.9 : 0.3, source: "mock-regex" };
}

// Uses Claude when USE_MOCK is "false", otherwise the regex mock
export async function extractShipment(docs: RawDocs): Promise<ExtractionResult> {
  if (process.env.USE_MOCK === "false") return claudeExtract(docs);
  return mockExtract(docs);
}