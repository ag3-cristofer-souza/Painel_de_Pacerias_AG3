import { z } from "zod";
import { api } from "./client";

/**
 * Custos de todos os clientes (plano de papéis, onda 7, adendo mu): as consultas de `/admin/costs/*` do Django em
 * `/partners/staff/costs/*`. Só o N3, o financeiro e o admin global da AG3. Valores em dólar, a moeda dos provedores.
 */

export const COST_PERIODS = [
  { key: "24h", label: "Últimas 24 horas" },
  { key: "7d", label: "Últimos 7 dias" },
  { key: "30d", label: "Últimos 30 dias" },
  { key: "90d", label: "Últimos 90 dias" },
] as const;
export type CostPeriod = (typeof COST_PERIODS)[number]["key"];

const money = z.record(z.string(), z.number());

const companyCostSchema = z.object({
  company_id: z.string(),
  total_cost: z.number(),
  by_provider: money,
  company_name: z.string().optional(),
});
export type CompanyCost = z.infer<typeof companyCostSchema>;

const summarySchema = z.object({
  total_cost: z.number(),
  by_provider: money,
  by_category: money,
  total_calls: z.number(),
  total_minutes: z.number(),
  total_messages: z.number(),
  total_tokens: z.number(),
  unpriced_records: z.number(),
  unattributed_cost: z.number(),
  currency: z.string(),
});
export type CostSummary = z.infer<typeof summarySchema>;

const rateSchema = z.object({
  status: z.string(),
  rate: z.number().nullable(),
  quoted_at: z.string().nullable(),
  source: z.string(),
});
export type ExchangeRate = z.infer<typeof rateSchema>;

export const costsApi = {
  summary: async (period: CostPeriod) =>
    (await api.get("/partners/staff/costs/summary", z.object({ data: summarySchema }), { period }))
      .data,
  byCompany: async (period: CostPeriod) =>
    (
      await api.get(
        "/partners/staff/costs/by-company",
        z.object({ data: z.array(companyCostSchema) }),
        { period }
      )
    ).data,
  exchangeRate: async () =>
    (await api.get("/partners/staff/costs/exchange-rate", z.object({ data: rateSchema }))).data,
};
