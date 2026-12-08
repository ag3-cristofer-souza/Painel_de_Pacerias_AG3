import { z } from "zod";
import { api } from "./client";

/**
 * Custos de todos os clientes (plano de papéis D19, onda 7a, adendo na): as rotas `/admin/costs/*` do Django, que aceitam
 * a sessão do Painel para o financeiro e o admin global da AG3 (o N3 saiu no adendo of). Valores em dólar, a moeda dos provedores. O consumo
 * na chave própria do cliente fica fora do total (`client_paid_cost`).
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
  /** Consumo na chave própria do cliente: quem paga é ele (onda 7.0a). Ausente em servidor antigo. */
  client_paid_cost: z.number().optional(),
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

// ── Financeiro (adendo of): as telas que vieram do app do cliente ("Custos e consumo") ──

/** Filtro das rotas de custos: atalho (`7d`…) ou intervalo (`start_date`/`end_date`, yyyy-MM-dd), e o cliente. */
export type CostsParams = Record<string, string | number | undefined>;

const amountSchema = z.object({
  currency: z.string(),
  actual: z.number(),
  estimated: z.number(),
  unknown: z.number(),
  /** Chave própria do cliente (onda 7.0a): fora do custo da AG3. */
  client_paid: z.number().optional(),
});

const costRowSchema = z.object({
  company_id: z.string().nullable(),
  company_name: z.string().optional(),
  provider: z.string(),
  costs: z.array(amountSchema),
  registered_instances: z.number().optional(),
  instances_without_external_id: z.number().optional(),
  instance_projection: z
    .object({
      unit_price: z.number(),
      quantity: z.number(),
      total: z.number(),
      currency: z.string(),
      basis: z.string(),
    })
    .nullable()
    .optional(),
  usage_records: z.number(),
  unpriced_records: z.number(),
  client_key_records: z.number().optional(),
  total_tokens: z.number(),
  messages_in: z.number(),
  messages_out: z.number(),
  messages_other: z.number(),
});
export type CostRow = z.infer<typeof costRowSchema>;

const reportSchema = z.object({
  inventory_as_of: z.string().optional(),
  validation: z
    .object({
      reconciliation_status: z.string(),
      messages_without_provider: z.number(),
      token_mismatch_records: z.number(),
      unreferenced_records: z.number(),
      zero_cost_records: z.number(),
    })
    .optional(),
  providers: z.array(costRowSchema),
  by_company: z.array(costRowSchema),
  range: z.object({ start: z.string(), end: z.string(), timezone: z.string() }),
});
export type Report = z.infer<typeof reportSchema>;

const reconciliationSchema = z.object({
  attributed_cost: z.number(),
  unassigned_cost: z.number(),
  internal_total: z.number(),
  official_total: z.number().nullable(),
  difference: z.number().nullable(),
  difference_percent: z.number().nullable(),
  within_one_percent: z.boolean().nullable(),
  status: z.string(),
  message: z.string(),
  unpriced_records: z.number(),
  other_currency_records: z.number(),
  client_key_records: z.number().optional(),
  range: z.object({ start: z.string(), end_exclusive: z.string(), timezone: z.string() }),
});
export type Reconciliation = z.infer<typeof reconciliationSchema>;

const fullSummarySchema = summarySchema.extend({
  by_cost_source: money,
  priced_records: z.number(),
  by_company: z.array(companyCostSchema),
});
export type FullCostSummary = z.infer<typeof fullSummarySchema>;

const officialSchema = z.object({
  status: z.string(),
  source: z.string(),
  total_cost: z.number().nullable(),
  currency: z.string(),
  message: z.string().optional(),
  range: z.object({ start: z.string(), end_exclusive: z.string(), timezone: z.string() }),
  by_system: z.array(
    z.object({
      project_id: z.string(),
      system: z.string(),
      total_cost: z.number(),
      by_line_item: money,
    })
  ),
  by_line_item: z.array(z.object({ line_item: z.string(), total_cost: z.number() })),
  by_model: z.array(
    z.object({
      project_id: z.string(),
      system: z.string(),
      model: z.string(),
      input_tokens: z.number(),
      cached_input_tokens: z.number(),
      output_tokens: z.number(),
      requests: z.number(),
    })
  ),
  by_solution: z.array(
    z.object({
      solution: z.string(),
      events: z.number(),
      tokens: z.number(),
      internal_estimate: z.number(),
      allocation_share: z.number().nullable(),
      allocated_cost: z.number().nullable(),
      cost_source: z.string(),
    })
  ),
  internal_estimate: z.number(),
  variance_from_internal_estimate: z.number().nullable(),
  allocation_method: z.string(),
  system_cost_is_exact: z.boolean(),
  solution_cost_is_allocated: z.boolean(),
});
export type OfficialOpenAI = z.infer<typeof officialSchema>;

/** Origem do custo de um registro: informado, calculado, antigo ou sem preço. */
const costSource = z.string();

const callRowSchema = z.object({
  id: z.string(),
  started_at: z.string().nullable(),
  company_id: z.string().nullable(),
  call_sid: z.string().nullable(),
  status: z.string().nullable(),
  duration_seconds: z.number().nullable(),
  cost_usd: z.number().nullable(),
  cost_source: costSource,
});
export type CallCostRow = z.infer<typeof callRowSchema>;

const logRowSchema = z.object({
  id: z.string(),
  created_at: z.string().nullable(),
  company_id: z.string().nullable(),
  provider: z.string().nullable(),
  model: z.string().nullable().optional(),
  feature: z.string().nullable(),
  cost: z.number().nullable(),
  currency: z.string().nullable(),
  cost_source: costSource.optional(),
  cost_category: z.string().optional(),
  meta: z.record(z.string(), z.unknown()).nullable().optional(),
});
export type CostLogRow = z.infer<typeof logRowSchema>;

const page = <T extends z.ZodTypeAny>(row: T) =>
  z.object({ data: z.array(row), total: z.number(), limit: z.number(), offset: z.number() });
export type Page<T> = { data: T[]; total: number; limit: number; offset: number };

const companyOptionSchema = z.array(
  z.object({ id: z.string(), name: z.string().nullable().optional() })
);

// ── Financeiro: margem e histórico (adendo oh) — valores em reais, do fechamento mensal ──
const providerValueSchema = z.object({ provider: z.string(), value: z.number().nullable() });

const marginRowSchema = z.object({
  company_id: z.string().nullable(),
  name: z.string(),
  partner: z.string(),
  direct: z.boolean(),
  plan_key: z.string(),
  revenue_billed: z.number(),
  revenue_paid: z.number(),
  revenue_overdue: z.number(),
  charges: z.number(),
  cost: z.number().nullable(),
  instance_cost: z.number(),
  instances: z.record(z.string(), z.number()),
  margin: z.number().nullable(),
  margin_pct: z.number().nullable(),
  previous_margin: z.number().nullable(),
  by_provider: z.array(providerValueSchema),
});
export type MarginRow = z.infer<typeof marginRowSchema>;

const marginSchema = z.object({
  month: z.string(),
  computed_at: z.string().nullable(),
  closed: z.boolean(),
  instances_estimated: z.boolean(),
  usd_brl: z.number().nullable(),
  usd_brl_date: z.string().nullable(),
  totals: z.object({
    revenue_billed: z.number(),
    revenue_paid: z.number(),
    revenue_overdue: z.number(),
    cost: z.number(),
    margin: z.number(),
    incomplete: z.boolean(),
    clients: z.number(),
    billed_clients: z.number(),
    losing: z.number(),
  }),
  rows: z.array(marginRowSchema),
  system: marginRowSchema.nullable(),
});
export type Margin = z.infer<typeof marginSchema>;

const historyMonthSchema = z.object({
  month: z.string(),
  has_data: z.boolean(),
  closed: z.boolean(),
  instances_estimated: z.boolean(),
  incomplete: z.boolean(),
  revenue_billed: z.number(),
  revenue_paid: z.number(),
  cost: z.number(),
  margin: z.number(),
  billed_clients: z.number(),
  by_provider: z.array(providerValueSchema),
});
export type HistoryMonth = z.infer<typeof historyMonthSchema>;

const historySchema = z.object({
  months: z.array(historyMonthSchema),
  company_id: z.string().nullable(),
  company_name: z.string().nullable(),
});
export type FinanceHistory = z.infer<typeof historySchema>;

// ── Financeiro: alertas de consumo e tetos (adendo oi) — valores em reais ──
const financeAlertSchema = z.object({
  id: z.string(),
  company_id: z.string(),
  name: z.string(),
  partner: z.string(),
  direct: z.boolean(),
  month: z.string(),
  kind: z.enum(["limit", "growth"]),
  kind_label: z.string(),
  cost: z.number(),
  limit: z.number().nullable(),
  previous_cost: z.number().nullable(),
  growth_pct: z.number().nullable(),
  threshold_pct: z.number().nullable(),
  created_at: z.string(),
  notified_at: z.string().nullable(),
  acknowledged_at: z.string().nullable(),
  acknowledged_by_name: z.string(),
});
export type FinanceAlert = z.infer<typeof financeAlertSchema>;

const financeAlertsSchema = z.object({
  month: z.string(),
  open: z.number(),
  rows: z.array(financeAlertSchema),
});

const limitsSchema = z.object({
  default: z.object({
    limit: z.number().nullable(),
    growth_pct: z.number().nullable(),
    min_cost: z.number(),
  }),
  companies: z.array(
    z.object({
      company_id: z.string(),
      name: z.string(),
      limit: z.number().nullable(),
      growth_pct: z.number().nullable(),
      updated_at: z.string(),
    })
  ),
});
export type CostLimits = z.infer<typeof limitsSchema>;

// ── Financeiro: faturas dos provedores e cobranças do Asaas (adendo oj) ──
const invoiceSchema = z.object({
  id: z.string(),
  provider: z.string(),
  month: z.string(),
  amount: z.number(),
  currency: z.string(),
  notes: z.string(),
  file_name: z.string(),
  /** Link assinado de poucos minutos (bucket privado): nunca guardar. */
  file_url: z.string().nullable(),
  created_at: z.string(),
});
export type ProviderInvoice = z.infer<typeof invoiceSchema>;

const invoiceComparisonSchema = z.object({
  provider: z.string(),
  currency: z.string(),
  /** `null`: provedor de infraestrutura (só tem a fatura) ou sem uso no fechamento. */
  estimated: z.number().nullable(),
  invoiced: z.number().nullable(),
  difference: z.number().nullable(),
  difference_pct: z.number().nullable(),
  invoices: z.number(),
});
export type InvoiceComparison = z.infer<typeof invoiceComparisonSchema>;

const invoicesSchema = z.object({
  month: z.string(),
  rows: z.array(invoiceSchema),
  comparison: z.array(invoiceComparisonSchema),
  providers: z.array(z.object({ key: z.string(), estimated: z.boolean() })),
});
export type ProviderInvoices = z.infer<typeof invoicesSchema>;

export const CHARGE_STATUSES = ["paid", "pending", "overdue", "refunded", "chargeback"] as const;
const chargeSchema = z.object({
  id: z.string(),
  company_id: z.string(),
  name: z.string(),
  partner: z.string(),
  direct: z.boolean(),
  description: z.string(),
  amount: z.number(),
  status: z.enum(CHARGE_STATUSES),
  method: z.string(),
  due_date: z.string().nullable(),
  invoice_url: z.string().nullable(),
});
export type AsaasCharge = z.infer<typeof chargeSchema>;

const chargesSchema = z.object({
  month: z.string(),
  rows: z.array(chargeSchema),
  totals: z.array(
    z.object({ status: z.enum(CHARGE_STATUSES), count: z.number(), amount: z.number() })
  ),
  cost: z.number().nullable(),
  cost_incomplete: z.boolean(),
});
export type AsaasCharges = z.infer<typeof chargesSchema>;

export const costsApi = {
  summary: async (period: CostPeriod) =>
    (await api.get("/admin/costs/summary", z.object({ data: summarySchema }), { period })).data,
  byCompany: async (period: CostPeriod) =>
    (
      await api.get("/admin/costs/by-company", z.object({ data: z.array(companyCostSchema) }), {
        period,
      })
    ).data,
  exchangeRate: async () =>
    (await api.get("/admin/costs/exchange-rate", z.object({ data: rateSchema }))).data,

  /** Relatório por cliente e provedor (`/admin/costs/internal`): cards, detalhamento, CSV e PDF. */
  internal: async (params: CostsParams) =>
    (await api.get("/admin/costs/internal", z.object({ data: reportSchema }), params)).data,
  /** Conciliação com a fatura da OpenAI (dias completos UTC, sem o de hoje). */
  reconciliation: async (params: CostsParams) =>
    (await api.get("/admin/costs/reconciliation", z.object({ data: reconciliationSchema }), params))
      .data,
  summaryFull: async (params: CostsParams) =>
    (await api.get("/admin/costs/summary", z.object({ data: fullSummarySchema }), params)).data,
  /** Fatura oficial da OpenAI (Costs/Usage API): a organização toda, sem filtro de cliente. */
  official: async (params: CostsParams) =>
    (await api.get("/admin/costs/official", z.object({ data: officialSchema }), params)).data,
  calls: (params: CostsParams) => api.get("/admin/costs/calls", page(callRowSchema), params),
  messages: (params: CostsParams) => api.get("/admin/costs/messages", page(logRowSchema), params),
  logs: (params: CostsParams) => api.get("/admin/costs/logs", page(logRowSchema), params),
  /** Clientes para o filtro (lista sem envelope, como no FastAPI), em ordem alfabética. */
  companies: async () =>
    (await api.get("/admin/companies", companyOptionSchema))
      .map((c) => ({ id: c.id, name: c.name || c.id }))
      .sort((a, b) => a.name.localeCompare(b.name)),

  /** Margem do mês por cliente (receita do Asaas − custo), prejuízo primeiro. `month` = AAAA-MM-01. */
  margin: async (month?: string) =>
    (await api.get("/admin/costs/margin", z.object({ data: marginSchema }), { month })).data,
  /** Receita, custo por provedor e margem mês a mês: a AG3 inteira ou um cliente. */
  history: async (months: number, companyId?: string) =>
    (
      await api.get("/admin/costs/history", z.object({ data: historySchema }), {
        months,
        company_id: companyId,
      })
    ).data,

  /** Alertas de consumo do mês (não vistos primeiro). */
  alerts: async (month?: string) =>
    (await api.get("/admin/costs/alerts", z.object({ data: financeAlertsSchema }), { month })).data,
  ackAlert: async (id: string) =>
    (
      await api.post(
        `/admin/costs/alerts/${encodeURIComponent(id)}/ack`,
        z.object({ data: financeAlertSchema })
      )
    ).data,
  limits: async () => (await api.get("/admin/costs/limits", z.object({ data: limitsSchema }))).data,
  setDefaultLimit: async (body: {
    limit: number | null;
    growth_pct: number | null;
    min_cost: number | null;
  }) => (await api.put("/admin/costs/limits/default", z.object({ data: limitsSchema }), body)).data,
  setCompanyLimit: async (
    companyId: string,
    body: { limit: number | null; growth_pct: number | null }
  ) =>
    (
      await api.put(
        `/admin/costs/limits/companies/${encodeURIComponent(companyId)}`,
        z.object({ data: limitsSchema }),
        body
      )
    ).data,
  clearCompanyLimit: async (companyId: string) =>
    (
      await api.delete(
        `/admin/costs/limits/companies/${encodeURIComponent(companyId)}`,
        z.object({ data: limitsSchema })
      )
    ).data,

  /** Faturas dos provedores no mês e a comparação estimado × faturado. `month` = AAAA-MM-01. */
  invoices: async (month?: string) =>
    (await api.get("/admin/costs/invoices", z.object({ data: invoicesSchema }), { month })).data,
  /** Multipart: `provider`, `month`, `amount`, `currency`, `notes` e `file` (opcional). */
  createInvoice: async (form: FormData) =>
    (await api.upload("/admin/costs/invoices", z.object({ data: invoiceSchema }), form)).data,
  /** Apaga a fatura e o arquivo; devolve o mês dela atualizado. */
  deleteInvoice: async (id: string) =>
    (
      await api.delete(
        `/admin/costs/invoices/${encodeURIComponent(id)}`,
        z.object({ data: invoicesSchema })
      )
    ).data,
  /** Cobranças do Asaas com vencimento no mês (todas as situações) e o custo do mês. */
  charges: async (month?: string) =>
    (await api.get("/admin/costs/charges", z.object({ data: chargesSchema }), { month })).data,
};
