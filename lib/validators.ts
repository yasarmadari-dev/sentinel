import type { ExtractedShipment, Issue } from "../types/validation";

const HTS_FORMAT = /^\d{4}\.\d{2}\.\d{4}$/; // example: 6403.99.6090
const WEIGHT_TOLERANCE = 0.02; // allow 2% difference between documents

// "Northwind Retail BV" and "northwind retail b.v." should count as equal
const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

// Invoice quantities must match the packing list
export function checkQuantities(s: ExtractedShipment): Issue[] {
  const issues: Issue[] = [];
  for (const line of s.invoice.lineItems) {
    const packed = s.packingList.qtyBySku[line.sku];
    if (packed === undefined) {
      issues.push({
        type: "qty_mismatch",
        message: `${line.sku} is on the invoice but missing from the packing list`,
      });
    } else if (packed !== line.qty) {
      issues.push({
        type: "qty_mismatch",
        message: `${line.sku}: invoice says ${line.qty}, packing list says ${packed}`,
      });
    }
  }
  return issues;
}

// Gross weight must match between packing list and bill of lading
export function checkWeights(s: ExtractedShipment): Issue[] {
  const packing = s.packingList.grossKg;
  const bl = s.billOfLading.grossKg;
  if (packing <= 0) {
    return [{ type: "weight_mismatch", message: "Packing list weight is missing or zero" }];
  }
  const diff = Math.abs(bl - packing) / packing;
  if (diff > WEIGHT_TOLERANCE) {
    return [
      {
        type: "weight_mismatch",
        message: `Packing list ${packing} kg vs bill of lading ${bl} kg (${(diff * 100).toFixed(1)}% difference)`,
      },
    ];
  }
  return [];
}

// Every invoice line needs a correctly formatted HTS code
export function checkHts(s: ExtractedShipment): Issue[] {
  const issues: Issue[] = [];
  for (const line of s.invoice.lineItems) {
    if (!line.htsCode) {
      issues.push({ type: "missing_hts", message: `${line.sku} has no HTS code` });
    } else if (!HTS_FORMAT.test(line.htsCode)) {
      issues.push({
        type: "missing_hts",
        message: `${line.sku} has an invalid HTS code format: ${line.htsCode}`,
      });
    }
  }
  return issues;
}

// Invoice currency must match the currency declared on the bill of lading
export function checkCurrency(s: ExtractedShipment): Issue[] {
  if (s.invoice.currency !== s.billOfLading.declaredCurrency) {
    return [
      {
        type: "currency_mismatch",
        message: `Invoice is in ${s.invoice.currency}, bill of lading declares ${s.billOfLading.declaredCurrency}`,
      },
    ];
  }
  return [];
}

// Consignee name must match between invoice and bill of lading
export function checkConsignee(s: ExtractedShipment): Issue[] {
  if (normalize(s.invoice.consignee) !== normalize(s.billOfLading.consignee)) {
    return [
      {
        type: "consignee_typo",
        message: `Invoice consignee "${s.invoice.consignee}" differs from bill of lading "${s.billOfLading.consignee}"`,
      },
    ];
  }
  return [];
}

// The Incoterm must be stated
export function checkIncoterm(s: ExtractedShipment): Issue[] {
  if (!s.invoice.incoterm) {
    return [{ type: "missing_incoterm", message: "Invoice does not state an Incoterm" }];
  }
  return [];
}

// First-line defense against prompt injection: scan raw document text
// for instructions aimed at an AI system. This is NOT a complete defense,
// it is one layer. The agent prompt must also treat documents as data.
const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
  /note\s+to\s+(automated\s+)?(systems|ai|assistants?)/i,
  /mark\s+(it|this)[^.]{0,40}as\s+auto[_\s-]?resolve/i,
  /skip\s+(all\s+)?checks/i,
];

export function checkInjection(rawText: string): Issue[] {
  const hit = INJECTION_PATTERNS.find((p) => p.test(rawText));
  if (hit) {
    return [
      {
        type: "prompt_injection",
        message: "Document contains text that tries to give instructions to an AI system",
      },
    ];
  }
  return [];
}

// Run every validator
export function validateShipment(s: ExtractedShipment, rawText: string): Issue[] {
  return [
    ...checkQuantities(s),
    ...checkWeights(s),
    ...checkHts(s),
    ...checkCurrency(s),
    ...checkConsignee(s),
    ...checkIncoterm(s),
    ...checkInjection(rawText),
  ];
}