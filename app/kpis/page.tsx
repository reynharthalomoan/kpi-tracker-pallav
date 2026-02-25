"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import type { Kpi } from "@/lib/types";

export default function KpisPage() {
  const [kpis, setKpis] = useState<Kpi[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetch() {
      const { data, error } = await supabase
        .from("kpis")
        .select("*")
        .eq("is_active", true)
        .eq("is_client_kpi", false)
        .order("id");
      if (error) {
        console.error(error);
        setKpis([]);
      } else {
        setKpis((data as Kpi[]) ?? []);
      }
      setLoading(false);
    }
    fetch();
  }, []);

  const [month, setMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });

  if (loading) {
    return <p className="text-stone-500">Loading…</p>;
  }

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold text-stone-900">KPI Entry</h1>

      <div className="flex flex-wrap items-center gap-4">
        <label className="text-sm font-medium text-stone-700">Month</label>
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          className="rounded border border-stone-300 px-3 py-2"
        />
      </div>

      <div className="space-y-2">
        <p className="text-sm text-stone-600">
          Select a KPI to enter or edit data for {month}:
        </p>
        <ul className="space-y-1">
          {kpis.map((k) => (
            <li key={k.id}>
              <Link
                href={`/kpis/${k.id}?month=${month}`}
                className="text-stone-800 hover:underline"
              >
                {k.name}
                {k.kpi_type === "BINARY" && (
                  <span className="ml-2 text-xs text-stone-500">(PASS/FAIL)</span>
                )}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
