"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { QueueRow } from "@/types/api";
import { Header, RiskBadge, StatusBadge } from "@/components/ui";

const TABS = [
  { key: "needs_review", label: "Needs review" },
  { key: "auto_resolved", label: "Auto-resolved" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "new", label: "Not processed" },
];

export default function QueuePage() {
  const [rows, setRows] = useState<QueueRow[]>([]);
  const [tab, setTab] = useState("needs_review");
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/queue", { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw new Error(`Server returned ${r.status}`);
        return r.json();
      })
      .then((data: QueueRow[]) => {
        if (cancelled) return;
        setRows(data);
        setError(null);
        setLoading(false);
      })
      .catch((e: Error) => {
        if (cancelled) return;
        setError(e.message);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of rows) c[r.status] = (c[r.status] ?? 0) + 1;
    return c;
  }, [rows]);

  const visible = rows.filter((r) => r.status === tab);
  const newCount = counts["new"] ?? 0;

  async function runAgent() {
    setRunning(true);
    setError(null);
    try {
      const res = await fetch("/api/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!res.ok) throw new Error(`Server returned ${res.status}`);
      setTab("needs_review");
      setReloadKey((k) => k + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Header />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">Exception queue</h1>
            <p className="text-sm text-slate-500">
              Escalated shipments, riskiest first. Open one to review it.
            </p>
          </div>
          {newCount > 0 && (
            <button
              onClick={runAgent}
              disabled={running}
              className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50"
            >
              {running ? "Running agent..." : `Run agent on ${newCount} new shipments`}
            </button>
          )}
        </div>

        {error && (
          <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            {error}
          </div>
        )}

        <div className="mb-4 flex flex-wrap gap-2">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`rounded-full border px-3 py-1 text-sm ${
                tab === t.key
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              {t.label} ({counts[t.key] ?? 0})
            </button>
          ))}
        </div>

        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-2">Risk</th>
                <th className="px-4 py-2">Shipment</th>
                <th className="px-4 py-2">Customer</th>
                <th className="px-4 py-2">Issues</th>
                <th className="px-4 py-2 text-right">Value</th>
                <th className="px-4 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    Loading...
                  </td>
                </tr>
              )}
              {!loading && visible.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                    {tab === "new"
                      ? "Every shipment has been processed."
                      : "Nothing here yet. If this is a fresh start, use the Run agent button."}
                  </td>
                </tr>
              )}
              {visible.map((r) => (
                <tr key={r.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                  <td className="px-4 py-2">
                    <RiskBadge score={r.risk} level={r.level} />
                  </td>
                  <td className="px-4 py-2 font-medium">
                    <Link href={`/review/${r.id}`} className="text-blue-700 hover:underline">
                      {r.id}
                    </Link>
                  </td>
                  <td className="px-4 py-2">{r.customer}</td>
                  <td className="px-4 py-2 text-slate-600">
                    {r.issueTypes.length > 0 ? r.issueTypes.join(", ").replace(/_/g, " ") : "-"}
                  </td>
                  <td className="px-4 py-2 text-right tabular-nums">
                    {r.totalValue.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                  </td>
                  <td className="px-4 py-2">
                    <StatusBadge status={r.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>
    </div>
  );
}