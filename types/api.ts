export type Issue = { type: string; message: string };

// One row in the queue
export type QueueRow = {
  id: string;
  customer: string;
  status: string;
  action: string | null;
  confidence: number | null;
  issueTypes: string[];
  totalValue: number;
  risk: number;
  level: "high" | "medium" | "low";
  reasoning: string | null;
};

export type DecisionRow = {
  id: number;
  shipmentId: string;
  action: string;
  confidence: number;
  issuesJson: string;
  reasoning: string;
  createdAt: string;
};

export type AuditRow = {
  id: number;
  shipmentId: string;
  actor: string;
  event: string;
  detailJson: string;
  createdAt: string;
};

export type ShipmentDetail = {
  shipment: {
    id: string;
    customer: string;
    invoiceText: string;
    packingText: string;
    blText: string;
    status: string;
  };
  decisions: DecisionRow[];
  audit: AuditRow[];
};