"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type {
  Client,
  VBizopsClientRecovery,
  VBizopsMonthlyAggregate,
} from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";
import { ClientKpiForm } from "@/components/ClientKpiForm";

function formatMonth(month: string) {
  const [y, m] = month.split("-");
  const d = new Date(parseInt(y, 10), parseInt(m, 10) - 1);
  return d.toLocaleDateString("en-US", { year: "numeric", month: "long" });
}

export default function BizOpsPage() {
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
  const [clients, setClients] = useState<Client[]>([]);
  const [recoveries, setRecoveries] = useState<VBizopsClientRecovery[]>([]);
  const [aggregate, setAggregate] = useState<VBizopsMonthlyAggregate | null>(
    null
  );
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  async function fetchData() {
    setLoading(true);

    const { data: clientsData } = await supabase
      .from("clients")
      .select("*")
      .order("name");
    setClients((clientsData as Client[]) ?? []);

    const { data: recData } = await supabase
      .from("v_bizops_client_recovery")
      .select("*")
      .eq("month", month)
      .order("achievement_to_target", { ascending: false, nullsFirst: false });
    setRecoveries((recData as VBizopsClientRecovery[]) ?? []);

    const { data: aggData } = await supabase
      .from("v_bizops_monthly_aggregate")
      .select("*")
      .eq("month", month)
      .maybeSingle();
    setAggregate((aggData as VBizopsMonthlyAggregate) ?? null);

    setLoading(false);
  }

  useEffect(() => {
    fetchData();
  }, [month]);

  const editingRecovery = editingId
    ? recoveries.find((r) => r.id === editingId)
    : null;

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold text-stone-900">
        BizOps Client Recovery
      </h1>
      <p className="text-stone-600">
        Cash Collected vs Plan — enter per-client recovery data.
      </p>

      <div className="flex flex-wrap items-center gap-4">
        <label className="text-sm font-medium text-stone-700">Month</label>
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="rounded border border-stone-300 px-3 py-2"
        />
      </div>

      {aggregate && (
        <div className="rounded border border-stone-200 bg-stone-50 p-4">
          <h2 className="mb-2 font-medium text-stone-800">
            Monthly aggregate ({formatMonth(month)})
          </h2>
          <div className="flex flex-wrap gap-4 text-sm">
            <span>
              Total outstanding:{" "}
              {aggregate.total_outstanding?.toLocaleString() ?? "—"}
            </span>
            <span>
              Total target: {aggregate.total_target_amount?.toLocaleString() ?? "—"}
            </span>
            <span>
              Total collected:{" "}
              {aggregate.total_collected?.toLocaleString() ?? "—"}
            </span>
            {aggregate.achievement_to_target != null && (
              <span>
                Achievement:{" "}
                {(aggregate.achievement_to_target * 100).toFixed(1)}%
              </span>
            )}
            <StatusBadge status={aggregate.status} />
          </div>
        </div>
      )}

      {showForm && !editingId ? (
        <div className="max-w-xl rounded border border-stone-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-medium text-stone-800">
            Add client record
          </h2>
          <ClientKpiForm
            month={month}
            clients={clients}
            onSuccess={() => {
              setShowForm(false);
              fetchData();
            }}
          />
          <button
            onClick={() => setShowForm(false)}
            className="mt-4 text-sm text-stone-600 hover:underline"
          >
            Cancel
          </button>
        </div>
      ) : editingRecovery ? (
        <div className="max-w-xl rounded border border-stone-200 bg-white p-6 shadow-sm">
          <h2 className="mb-4 text-lg font-medium text-stone-800">
            Edit: {editingRecovery.client_name}
          </h2>
          <ClientKpiForm
            month={month}
            clients={clients}
            existing={editingRecovery}
            onSuccess={() => {
              setEditingId(null);
              fetchData();
            }}
          />
          <button
            onClick={() => setEditingId(null)}
            className="mt-4 text-sm text-stone-600 hover:underline"
          >
            Cancel
          </button>
        </div>
      ) : (
        <button
          onClick={() => setShowForm(true)}
          className="rounded bg-stone-800 px-4 py-2 text-white hover:bg-stone-700"
        >
          Add client record
        </button>
      )}

      {loading ? (
        <p className="text-stone-500">Loading…</p>
      ) : recoveries.length === 0 ? (
        <p className="text-stone-500">
          No client records for {formatMonth(month)}. Add clients in the
          database if needed.
        </p>
      ) : (
        <div className="overflow-x-auto rounded border border-stone-200">
          <table className="min-w-full divide-y divide-stone-200">
            <thead className="bg-stone-100">
              <tr>
                <th className="px-4 py-3 text-left text-sm font-medium text-stone-700">
                  Client
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-stone-700">
                  Outstanding
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-stone-700">
                  Target
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-stone-700">
                  Collected
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-stone-700">
                  Achievement
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-stone-700">
                  Status
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-stone-700">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200 bg-white">
              {recoveries.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-medium">{r.client_name}</td>
                  <td className="px-4 py-3 text-stone-600">
                    {r.outstanding_amount?.toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-stone-600">
                    {r.target_amount?.toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-stone-600">
                    {r.actual_collected?.toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-stone-600">
                    {r.achievement_to_target != null
                      ? `${(r.achievement_to_target * 100).toFixed(1)}%`
                      : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="px-4 py-3">
                    {!r.is_locked && (
                      <button
                        onClick={() => setEditingId(r.id)}
                        className="text-sm text-stone-700 hover:underline"
                      >
                        Edit
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
