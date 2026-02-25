export type KpiType = "NUMERIC" | "BINARY" | "INDEX";
export type Polarity = "HIGHER_IS_BETTER" | "LOWER_IS_BETTER";
export type KpiStatus = "GREEN" | "AMBER" | "RED";

export interface Kpi {
  id: number;
  name: string;
  short_definition: string | null;
  input_instruction: string | null;
  unit_of_measure: string | null;
  department_group_id: number;
  sub_department_id: number;
  owner_id: number;
  kpi_type: KpiType;
  polarity: Polarity;
  is_client_kpi: boolean;
  is_active: boolean;
}

export interface MonthlyKpiRecord {
  id: number;
  month: string;
  kpi_id: number;
  client_id: number | null;
  target_value: number | null;
  actual_numeric: number | null;
  actual_text: string | null;
  outstanding_amount: number | null;
  target_amount: number | null;
  actual_collected: number | null;
  commentary: string | null;
  evidence_link: string | null;
  is_locked: boolean;
}

export interface VKpiMonthlyStatus {
  id: number;
  month: string;
  kpi_id: number;
  kpi_name: string;
  kpi_type: KpiType;
  polarity: Polarity;
  unit_of_measure: string | null;
  target_value: number | null;
  actual_numeric: number | null;
  actual_text: string | null;
  commentary: string | null;
  evidence_link: string | null;
  is_locked: boolean;
  achievement_percentage: number | null;
  status: KpiStatus;
}

export interface VBizopsClientRecovery {
  id: number;
  month: string;
  client_id: number;
  client_name: string | null;
  outstanding_amount: number;
  target_amount: number;
  actual_collected: number;
  commentary: string | null;
  evidence_link: string | null;
  is_locked: boolean;
  recovery_rate: number | null;
  achievement_to_target: number | null;
  status: KpiStatus;
}

export interface VBizopsMonthlyAggregate {
  month: string;
  total_outstanding: number | null;
  total_target_amount: number | null;
  total_collected: number | null;
  recovery_rate: number | null;
  achievement_to_target: number | null;
  status: KpiStatus;
}

export interface Client {
  id: number;
  name: string;
}
