import type { KpiStatus } from "@/lib/types";

const styles: Record<KpiStatus, string> = {
  GREEN: "bg-emerald-100 text-emerald-800 border-emerald-200",
  AMBER: "bg-amber-100 text-amber-800 border-amber-200",
  RED: "bg-red-100 text-red-800 border-red-200",
};

export function StatusBadge({ status }: { status: KpiStatus }) {
  return (
    <span
      className={`inline-flex rounded border px-2 py-0.5 text-xs font-medium ${styles[status] ?? styles.RED}`}
    >
      {status}
    </span>
  );
}
