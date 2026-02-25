"use client";

import { useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import type { Kpi, MonthlyKpiRecord } from "@/lib/types";
import { KpiForm } from "@/components/KpiForm";

export default function KpiDetailPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const kpiId = params.id as string;
  const month = searchParams.get("month") ?? "";

  const [kpi, setKpi] = useState<Kpi | null>(null);
  const [existing, setExisting] = useState<MonthlyKpiRecord | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!kpiId || !month) {
      setLoading(false);
      return;
    }

    async function fetch() {
      const { data: kpiData } = await supabase
        .from("kpis")
        .select("*")
        .eq("id", kpiId)
        .single();
      if (kpiData) setKpi(kpiData as Kpi);

      const { data: recordData } = await supabase
        .from("monthly_kpi_records")
        .select("*")
        .eq("kpi_id", kpiId)
        .eq("month", month)
        .is("client_id", null)
        .maybeSingle();
      if (recordData) setExisting(recordData as MonthlyKpiRecord);

      setLoading(false);
    }
    fetch();
  }, [kpiId, month]);

  if (loading) return <p className="text-stone-500">Loading…</p>;
  if (!kpi) return <p className="text-stone-500">KPI not found.</p>;

  return (
    <div className="space-y-8">
      <div>
        <Link
          href={`/kpis?month=${month}`}
          className="text-sm text-stone-600 hover:underline"
        >
          ← Back to KPIs
        </Link>
      </div>

      <h1 className="text-2xl font-semibold text-stone-900">{kpi.name}</h1>

      {kpi.short_definition && (
        <p className="text-stone-600">{kpi.short_definition}</p>
      )}
      {kpi.input_instruction && (
        <p className="text-sm text-stone-500">{kpi.input_instruction}</p>
      )}

      <div className="max-w-xl rounded border border-stone-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-lg font-medium text-stone-800">
          Record for {month}
        </h2>
        <KpiForm
          kpi={kpi}
          month={month}
          existing={existing}
          onSuccess={() => {
            supabase
              .from("monthly_kpi_records")
              .select("*")
              .eq("kpi_id", kpiId)
              .eq("month", month)
              .is("client_id", null)
              .maybeSingle()
              .then(({ data }) => setExisting(data as MonthlyKpiRecord | null));
          }}
        />
      </div>
    </div>
  );
}
