type LineItem = {
  sku: string;
  qty: number;
  unitPrice: number;
};

function totalValue(items: LineItem[]): number {
  return items.reduce((sum, item) => sum + item.qty * item.unitPrice, 0);
}

const items: LineItem[] = [
  { sku: "SHOE-001", qty: 100, unitPrice: 12.5 },
  { sku: "SHOE-002", qty: 50, unitPrice: 20 },
];

console.log(`Total: ${totalValue(items)}`);