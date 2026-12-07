/** Tipos do Financeiro (adendo of): os da API vêm dos schemas de `@/api/costs`. */
export type { CostRow, Report } from "@/api/costs";

export type ExchangeQuote = { rate: number; source: string; quoted_at: string };

export interface CostsRange {
  /** Preset ativo. "custom" quando o intervalo veio das datas. */
  period: string;
  /** yyyy-MM-dd — só preenchidos quando period === "custom". */
  startDate?: string;
  endDate?: string;
}
