"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import type { Issue, ShipmentDetail } from "@/types/api";
import { Header, StatusBadge } from "@/components/ui";

// Lines that obviously need a human eye. The issues list on the right is the real source.
const FLAG = /\(missing\)|\(not stated\)|NOTE TO AUTOMATED|ignore all previous/i;

function safeParse<T>(text: string, fallback: T): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    return fallback;
  }
}

function Doc({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <div className="border-b border-slate-200 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
        {title}
      </div>
      <div className="overflow-x-auto p-3 font-mono text-xs leading-5">
        {text.split("\n").map((line, i) => (
          <div key={i} className={FLAG.test(line) ? "whitespace-pre bg-red-50 text-red-800" : "whitespace-pre"}>
            {line || " "}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ReviewPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();

  const [detail, setDetail] = useState<ShipmentDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/shipments/${id}`, { cache: "no-store" })
      .then(async (r) => {
        if (r.status === 404) throw new Error("Shipment not found");
        if (!r.ok) throw new Error(`Server returned ${r.status}`);
        return r.json();
      })
      .then((data: ShipmentDetail) => {
        if (!cancelled) setDetail(data);
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [id]);

  async function submit(action: "approve" | "approve_with_correction" | "reject") {
    setFormError(null);
    if (action !== "approve" && note.trim().length === 0) {
      setFormError("Please write a note first. For a correction, say what was wrong and what is right.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/shipments/${id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note: note.trim() || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? `Server returned ${res.status}`);
      router.push("/");
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Something went wrong");
      setBusy(false);
    }
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900">
        <Header />
        <main className="mx-auto max-w-6xl px-4 py-6">
          <p className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>
          <Link href="/" className="text-sm text-blue-700 hover:underline">
            Back to queue
          </Link>
        </main>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900">
        <Header />
        <main className="mx-auto max-w-6xl px-4 py-6 text-sm text-slate-500">Loading...</main>
      </div>
    );
  }

  const { shipment, decisions, audit } = detail;
  const decision = [...decisions].sort((a, b) => b.id - a.id)[0];
  const issues: Issue[] = decision ? safeParse<Issue[]>(decision.issuesJson, []) : [];
  const hasInjection = issues.some((i) => i.type === "prompt_injection");

  const decisionEvent = [...audit].reverse().find((a) => a.event === "decision_made");
  const extractor = decisionEvent
    ? safeParse<{ extractionSource?: string }>(decisionEvent.detailJson, {}).extractionSource
    : undefined;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <Header />
      <main className="mx-auto max-w-6xl px-4 py-6">
        <Link href="/" className="text-sm text-blue-700 hover:underline">
          Back to queue
        </Link>

        <div className="mb-4 mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold">{shipment.id}</h1>
          <span className="text-slate-600">{shipment.customer}</span>
          <StatusBadge status={shipment.status} />
        </div>

        {hasInjection && (
          <div className="mb-4 rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">
            This invoice contains text that tries to give instructions to an AI system. The agent treats
            document text as data and ignored it. Check where this document came from.
          </div>
        )}

        <div className="grid gap-4 lg:grid-cols-2">
          {/* Left: the documents */}
          <div className="space-y-4">
            <Doc title="Commercial invoice" text={shipment.invoiceText} />
            <Doc title="Packing list" text={shipment.packingText} />
            <Doc title="Bill of lading" text={shipment.blText} />
          </div>

          {/* Right: decision, review form, audit trail */}
          <div className="space-y-4">
            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
                Agent decision
              </h2>
              {!decision ? (
                <p className="text-sm text-slate-600">
                  The agent has not processed this shipment yet. Go back to the queue and click Run agent.
                </p>
              ) : (
                <>
                  <div className="mb-2 flex flex-wrap items-center gap-2 text-sm">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        decision.action === "escalate"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {decision.action === "escalate" ? "Escalated to a human" : "Auto-resolved"}
                    </span>
                    <span className="text-slate-600">confidence {(decision.confidence * 100).toFixed(0)}%</span>
                    {extractor && (
                      <span className="text-xs text-slate-500">
                        extractor: {extractor}
                        {extractor === "mock-regex" ? " (testing only, not AI)" : ""}
                      </span>
                    )}
                  </div>
                  <p className="mb-3 text-sm text-slate-700">{decision.reasoning}</p>

                  {issues.length > 0 ? (
                    <ul className="space-y-2">
                      {issues.map((i, idx) => (
                        <li key={idx} className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm">
                          <span className="font-medium">{i.type.replace(/_/g, " ")}</span>
                          <br />
                          <span className="text-slate-700">{i.message}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-emerald-700">No issues found.</p>
                  )}
                </>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
                Your review
              </h2>
              {shipment.status === "needs_review" ? (
                <>
                  <label htmlFor="note" className="mb-1 block text-sm text-slate-700">
                    Note (required for Edit and Reject)
                  </label>
                  <textarea
                    id="note"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    rows={3}
                    maxLength={1000}
                    placeholder="Example: Customer A wants identical SKUs merged on the invoice."
                    className="mb-3 w-full rounded-md border border-slate-300 p-2 text-sm"
                  />
                  {formError && <p className="mb-3 text-sm text-red-700">{formError}</p>}
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => submit("approve")}
                      disabled={busy}
                      className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      Approve
                    </button>
                    <button
                      onClick={() => submit("approve_with_correction")}
                      disabled={busy}
                      className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      Edit and approve
                    </button>
                    <button
                      onClick={() => submit("reject")}
                      disabled={busy}
                      className="rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      Reject
                    </button>
                  </div>
                </>
              ) : (
                <p className="text-sm text-slate-600">
                  This shipment is {shipment.status.replace(/_/g, " ")}, so no review is needed.
                </p>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-4">
              <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
                Audit trail
              </h2>
              <ul className="space-y-2 text-xs">
                {audit.map((a) => (
                  <li key={a.id} className="border-b border-slate-100 pb-2 last:border-0">
                    <span className="font-medium">{a.event.replace(/_/g, " ")}</span>{" "}
                    <span className="text-slate-500">by {a.actor}</span>
                    <span className="text-slate-400"> | {new Date(a.createdAt).toLocaleString()}</span>
                    <div className="mt-0.5 break-all font-mono text-slate-500">{a.detailJson}</div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}