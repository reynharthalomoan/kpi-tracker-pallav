"use client";

import { useState } from "react";
import type { Client, VBizopsClientRecovery } from "@/lib/types";

interface ClientKpiFormProps {
  month: string;
  clients: Client[];
  existing?: VBizopsClientRecovery | null;
  onSuccess?: () => void;
}

export function ClientKpiForm({
  month,
  clients,
  existing,
  onSuccess,
}: ClientKpiFormProps) {
  const [clientId, setClientId] = useState(existing?.client_id ?? "");
  const [outstandingAmount, setOutstandingAmount] = useState(
    existing?.outstanding_amount?.toString() ?? ""
  );
  const [targetAmount, setTargetAmount] = useState(
    existing?.target_amount?.toString() ?? ""
  );
  const [actualCollected, setActualCollected] = useState(
    existing?.actual_collected?.toString() ?? ""
  );
  const [commentary, setCommentary] = useState(existing?.commentary ?? "");
  const [evidenceLink, setEvidenceLink] = useState(
    existing?.evidence_link ?? ""
  );
  const [lock, setLock] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isLocked = existing?.is_locked ?? false;

  const clientKpiId = 1; // Cash Collected vs Plan is KPI id 1 per seed

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const out = parseFloat(outstandingAmount);
    const target = parseFloat(targetAmount);
    const collected = parseFloat(actualCollected);

    if (
      !clientId ||
      isNaN(out) ||
      isNaN(target) ||
      isNaN(collected) ||
      out < 0 ||
      target <= 0 ||
      collected < 0
    ) {
      setError(
        "Client, outstanding (>=0), target (>0), and actual collected (>=0) required"
      );
      setLoading(false);
      return;
    }

    if (lock && (!commentary.trim() || !evidenceLink.trim())) {
      setError("Commentary and evidence link required when locking");
      setLoading(false);
      return;
    }

    const { supabase } = await import("@/lib/supabase");

    const payload = {
      month,
      kpi_id: clientKpiId,
      client_id: parseInt(clientId, 10),
      target_value: null,
      actual_numeric: null,
      actual_text: null,
      outstanding_amount: out,
      target_amount: target,
      actual_collected: collected,
      commentary: commentary || null,
      evidence_link: evidenceLink || null,
      is_locked: lock,
    };

    try {
      if (existing) {
        const { error: err } = await supabase
          .from("monthly_kpi_records")
          .update(payload)
          .eq("id", existing.id);
        if (err) throw err;
      } else {
        const { error: err } = await supabase
          .from("monthly_kpi_records")
          .insert(payload);
        if (err) throw err;
      }
      onSuccess?.();
      if (!existing) {
        setOutstandingAmount("");
        setTargetAmount("");
        setActualCollected("");
        setCommentary("");
        setEvidenceLink("");
        setLock(false);
      }
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "Failed to save");
    } finally {
      setLoading(false);
    }
  }

  if (isLocked) {
    return (
      <div className="rounded border border-stone-200 bg-stone-50 p-4 text-stone-600">
        This record is locked and cannot be edited.
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {error && (
        <div className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div>
        <label className="block text-sm font-medium text-stone-700">
          Client
        </label>
        <select
          value={clientId}
          onChange={(e) => setClientId(e.target.value)}
          className="mt-1 w-full rounded border border-stone-300 px-3 py-2"
          required
          disabled={!!existing}
        >
          <option value="">Select client</option>
          {clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium text-stone-700">
          Outstanding amount
        </label>
        <input
          type="number"
          step="any"
          min={0}
          value={outstandingAmount}
          onChange={(e) => setOutstandingAmount(e.target.value)}
          className="mt-1 w-full rounded border border-stone-300 px-3 py-2"
          required
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-stone-700">
          Target amount
        </label>
        <input
          type="number"
          step="any"
          min={0.01}
          value={targetAmount}
          onChange={(e) => setTargetAmount(e.target.value)}
          className="mt-1 w-full rounded border border-stone-300 px-3 py-2"
          required
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-stone-700">
          Actual collected
        </label>
        <input
          type="number"
          step="any"
          min={0}
          value={actualCollected}
          onChange={(e) => setActualCollected(e.target.value)}
          className="mt-1 w-full rounded border border-stone-300 px-3 py-2"
          required
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-stone-700">
          Commentary
        </label>
        <textarea
          value={commentary}
          onChange={(e) => setCommentary(e.target.value)}
          rows={2}
          className="mt-1 w-full rounded border border-stone-300 px-3 py-2"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-stone-700">
          Evidence link
        </label>
        <input
          type="url"
          value={evidenceLink}
          onChange={(e) => setEvidenceLink(e.target.value)}
          className="mt-1 w-full rounded border border-stone-300 px-3 py-2"
          placeholder="https://..."
        />
      </div>

      <div className="flex items-center gap-2">
        <input
          type="checkbox"
          id="lock"
          checked={lock}
          onChange={(e) => setLock(e.target.checked)}
        />
        <label htmlFor="lock" className="text-sm text-stone-700">
          Lock this record (requires commentary and evidence)
        </label>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="rounded bg-stone-800 px-4 py-2 text-white hover:bg-stone-700 disabled:opacity-50"
      >
        {loading ? "Saving…" : existing ? "Update" : "Save"}
      </button>
    </form>
  );
}
