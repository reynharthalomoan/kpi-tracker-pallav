"use client";

import { useState } from "react";
import type { Kpi, KpiType, MonthlyKpiRecord } from "@/lib/types";

interface KpiFormProps {
  kpi: Kpi;
  month: string;
  existing?: MonthlyKpiRecord | null;
  onSuccess?: () => void;
}

export function KpiForm({ kpi, month, existing, onSuccess }: KpiFormProps) {
  const [targetValue, setTargetValue] = useState(
    existing?.target_value?.toString() ?? ""
  );
  const [actualNumeric, setActualNumeric] = useState(
    existing?.actual_numeric?.toString() ?? ""
  );
  const [actualText, setActualText] = useState<
    "PASS" | "FAIL" | ""
  >((existing?.actual_text as "PASS" | "FAIL") ?? "");
  const [commentary, setCommentary] = useState(existing?.commentary ?? "");
  const [evidenceLink, setEvidenceLink] = useState(
    existing?.evidence_link ?? ""
  );
  const [lock, setLock] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isLocked = existing?.is_locked ?? false;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const { supabase } = await import("@/lib/supabase");

    const payload: Record<string, unknown> = {
      month,
      kpi_id: kpi.id,
      client_id: null,
      outstanding_amount: null,
      target_amount: null,
      actual_collected: null,
      commentary: commentary || null,
      evidence_link: evidenceLink || null,
      is_locked: lock,
    };

    if (kpi.kpi_type === "BINARY") {
      if (!actualText) {
        setError("Select PASS or FAIL");
        setLoading(false);
        return;
      }
      payload.target_value = null;
      payload.actual_numeric = null;
      payload.actual_text = actualText;
    } else {
      const target = parseFloat(targetValue);
      const actual = parseFloat(actualNumeric);
      if (isNaN(target) || isNaN(actual)) {
        setError("Enter valid numeric target and actual");
        setLoading(false);
        return;
      }
      if (kpi.kpi_type === "INDEX" && (actual < 0 || actual > 100)) {
        setError("Actual must be between 0 and 100 for INDEX KPIs");
        setLoading(false);
        return;
      }
      payload.target_value = target;
      payload.actual_numeric = actual;
      payload.actual_text = null;
    }

    if (lock && (!commentary.trim() || !evidenceLink.trim())) {
      setError("Commentary and evidence link required when locking");
      setLoading(false);
      return;
    }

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
        setTargetValue("");
        setActualNumeric("");
        setActualText("");
        setCommentary("");
        setEvidenceLink("");
        setLock(false);
      }
    } catch (e: unknown) {
      setError(
        e instanceof Error ? e.message : "Failed to save"
      );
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

      {kpi.kpi_type !== "BINARY" && (
        <div>
          <label className="block text-sm font-medium text-stone-700">
            Target {kpi.unit_of_measure ? `(${kpi.unit_of_measure})` : ""}
          </label>
          <input
            type="number"
            step="any"
            value={targetValue}
            onChange={(e) => setTargetValue(e.target.value)}
            className="mt-1 w-full rounded border border-stone-300 px-3 py-2"
            required={kpi.kpi_type !== "BINARY"}
          />
        </div>
      )}

      {kpi.kpi_type === "BINARY" ? (
        <div>
          <label className="block text-sm font-medium text-stone-700">
            Result
          </label>
          <select
            value={actualText}
            onChange={(e) => setActualText(e.target.value as "PASS" | "FAIL" | "")}
            className="mt-1 w-full rounded border border-stone-300 px-3 py-2"
            required
          >
            <option value="">Select</option>
            <option value="PASS">PASS</option>
            <option value="FAIL">FAIL</option>
          </select>
        </div>
      ) : (
        <div>
          <label className="block text-sm font-medium text-stone-700">
            Actual {kpi.unit_of_measure ? `(${kpi.unit_of_measure})` : ""}
          </label>
          <input
            type="number"
            step="any"
            min={kpi.kpi_type === "INDEX" ? 0 : undefined}
            max={kpi.kpi_type === "INDEX" ? 100 : undefined}
            value={actualNumeric}
            onChange={(e) => setActualNumeric(e.target.value)}
            className="mt-1 w-full rounded border border-stone-300 px-3 py-2"
            required
          />
        </div>
      )}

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
