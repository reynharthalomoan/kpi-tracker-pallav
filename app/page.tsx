"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import type { VKpiMonthlyStatus } from "@/lib/types";
import { StatusBadge } from "@/components/StatusBadge";

function formatMonth(month: string) {
  const [y, m] = month.split("-");
  const d = new Date(parseInt(y, 10), parseInt(m, 10) - 1);
  return d.toLocaleDateString("en-US", { year: "numeric", month: "long" });
}

export default function DashboardPage() {
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
  const [statuses, setStatuses] = useState<VKpiMonthlyStatus[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetch() {
      setLoading(true);
      const { data, error } = await supabase
        .from("v_kpi_monthly_status")
        .select("*")
        .eq("month", month)
        .order("kpi_id");
      if (error) {
        console.error(error);
        setStatuses([]);
      } else {
        setStatuses((data as VKpiMonthlyStatus[]) ?? []);
      }
      setLoading(false);
    }
    fetch();
  }, [month]);

  const green = statuses.filter((s) => s.status === "GREEN").length;
  const amber = statuses.filter((s) => s.status === "AMBER").length;
  const red = statuses.filter((s) => s.status === "RED").length;

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold text-stone-900">Dashboard</h1>

      <div className="flex flex-wrap items-center gap-4">
        <label className="text-sm font-medium text-stone-700">Month</label>
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="rounded border border-stone-300 px-3 py-2"
        />
      </div>

      <div className="flex gap-4">
        <div className="rounded border border-emerald-200 bg-emerald-50 px-4 py-2">
          <span className="font-semibold text-emerald-800">{green}</span>{" "}
          <span className="text-emerald-700">GREEN</span>
        </div>
        <div className="rounded border border-amber-200 bg-amber-50 px-4 py-2">
          <span className="font-semibold text-amber-800">{amber}</span>{" "}
          <span className="text-amber-700">AMBER</span>
        </div>
        <div className="rounded border border-red-200 bg-red-50 px-4 py-2">
          <span className="font-semibold text-red-800">{red}</span>{" "}
          <span className="text-red-700">RED</span>
        </div>
      </div>

      {loading ? (
        <p className="text-stone-500">Loading…</p>
      ) : statuses.length === 0 ? (
        <p className="text-stone-500">
          No KPI records for {formatMonth(month)}.{" "}
          <Link href="/kpis" className="text-stone-800 underline">
            Add records
          </Link>
        </p>
      ) : (
        <div className="overflow-x-auto rounded border border-stone-200">
          <table className="min-w-full divide-y divide-stone-200">
            <thead className="bg-stone-100">
              <tr>
                <th className="px-4 py-3 text-left text-sm font-medium text-stone-700">
                  KPI
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-stone-700">
                  Target
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-stone-700">
                  Actual
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-stone-700">
                  Achievement
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-stone-700">
                  Status
                </th>
                <th className="px-4 py-3 text-left text-sm font-medium text-stone-700">
                  Locked
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200 bg-white">
              {statuses.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-3">
                    <Link
                      href={`/kpis/${s.kpi_id}?month=${month}`}
                      className="font-medium text-stone-900 hover:underline"
                    >
                      {s.kpi_name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-stone-600">
                    {s.target_value != null
                      ? s.actual_text != null
                        ? "—"
                        : s.target_value
                      : "—"}
                  </td>
                  <td className="px-4 py-3 text-stone-600">
                    {s.actual_numeric != null
                      ? s.actual_numeric
                      : s.actual_text ?? "—"}
                  </td>
                  <td className="px-4 py-3 text-stone-600">
                    {s.achievement_percentage != null
                      ? `${(s.achievement_percentage * 100).toFixed(1)}%`
                      : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={s.status} />
                  </td>
                  <td className="px-4 py-3 text-stone-600">
                    {s.is_locked ? "Yes" : "No"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div>
        <Link
          href="/bizops"
          className="text-stone-700 underline hover:text-stone-900"
        >
          View BizOps client recovery →
        </Link>
      </div>
    </div>
  );
}
