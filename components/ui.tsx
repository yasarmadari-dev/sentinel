import Link from "next/link";

const STATUS_STYLES: Record<string, string> = {
  new: "bg-slate-100 text-slate-700",
  auto_resolved: "bg-emerald-100 text-emerald-800",
  needs_review: "bg-amber-100 text-amber-800",
  approved: "bg-blue-100 text-blue-800",
  rejected: "bg-red-100 text-red-800",
};

const STATUS_LABELS: Record<string, string> = {
  new: "Not processed",
  auto_resolved: "Auto-resolved",
  needs_review: "Needs review",
  approved: "Approved",
  rejected: "Rejected",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
        STATUS_STYLES[status] ?? "bg-slate-100 text-slate-700"
      }`}
    >
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}

const RISK_STYLES = {
  high: "bg-red-100 text-red-800",
  medium: "bg-amber-100 text-amber-800",
  low: "bg-slate-100 text-slate-600",
};

export function RiskBadge({ score, level }: { score: number; level: "high" | "medium" | "low" }) {
  if (score === 0) return <span className="text-slate-400">-</span>;
  return (
    <span className={`inline-block rounded px-2 py-0.5 text-xs font-semibold ${RISK_STYLES[level]}`}>
      {level} {score}
    </span>
  );
}

export function Header() {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" className="text-lg font-semibold tracking-tight">
          Sentinel
        </Link>
        <span className="text-xs text-slate-500">
          Prototype | synthetic data | built with Claude
        </span>
      </div>
    </header>
  );
}