import { z } from "zod";
import { api } from "./client";

/** Visão AG3 (adendo lz): o dashboard do Django Admin, só para a equipe AG3. `health` só vem para N2/N3 e o admin global. */

const num = z.number();
const text = z.union([z.string(), z.number()]).transform(String);

const block = <T extends z.ZodTypeAny>(data: T) =>
  z.union([
    z.object({ ok: z.literal(true), ms: num, data }),
    z.object({ ok: z.literal(false), ms: num, error: z.string() }),
  ]);

const checkSchema = z.object({
  name: z.string(),
  status: z.string(),
  value: z.string(),
  detail: z.string(),
});

const healthSchema = z.object({
  overall: z.string(),
  counts: z.record(z.string(), num),
  version: z.string(),
  groups: z.array(z.object({ group: z.string(), checks: z.array(checkSchema) })),
  queues: z.array(
    z.object({
      name: z.string(),
      exists: z.boolean(),
      messages: num,
      consumers: num,
      dead: num,
      status: z.string(),
    })
  ),
});

const overviewSchema = z.object({
  companies: z.object({ total: num, suspended: num, new_month: num, new_week: num }),
  users: z.object({
    active: num,
    superusers: num,
    online: num,
    active_24h: num,
    online_by_system: z.array(z.object({ system: z.string(), count: num })),
  }),
  traffic: z.object({ inbound: text, outbound: text, failed: text, measured: z.boolean() }),
  instances: z.object({ total: num, connected: num, disconnected: num }),
  by_provider: z.array(z.object({ provider: z.string().nullable(), total: num, connected: num })),
  down: z.array(
    z.object({
      company_id: z.string(),
      company: z.string(),
      name: z.string().nullable(),
      provider: z.string(),
      status: z.string(),
      number: z.string(),
      direct: z.boolean(),
    })
  ),
  meta: z.object({ total: num, blocked: num, limited: num, red: num, token_expiring: num }),
  meta_problems: z.array(
    z.object({
      company_id: z.string(),
      company: z.string(),
      number: z.string().nullable(),
      situacao: z.string(),
      quality: z.string(),
      token: z.string().nullable(),
      direct: z.boolean(),
    })
  ),
  cost: z.array(z.object({ currency: z.string(), value: num })),
  audio_minutes: num,
  snapshot_ago: z.string().nullable(),
});

const partnersSchema = z.object({
  auto_suspend: z.boolean(),
  grace_days: num,
  partners_active: num,
  clients_partner: num,
  clients_direct: num,
  staff: z.array(z.object({ level: z.string(), count: num })),
  partners: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      status: z.string(),
      clients: num,
      max: num.nullable(),
      full: z.boolean(),
      members: num,
      late: num,
      last_access_ago: z.string(),
    })
  ),
  billing: z.object({
    enrolled: num,
    due_soon: num,
    overdue: num,
    postponed: num,
    suspended: num,
    partner_clients_without: num,
  }),
  late: z.array(
    z.object({
      company_id: z.string(),
      company: z.string(),
      partner: z.string(),
      due_date: z.string(),
      days_late: num,
      suspend_on: z.string(),
      days_to_suspension: num,
      postponed: z.boolean(),
      suspended: z.boolean(),
      direct: z.boolean(),
    })
  ),
});

const onboardingSchema = z.object({
  days: num,
  steps_total: num,
  stuck: num,
  complete: num,
  has_snapshot: z.boolean(),
  rows: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      created_at: z.string(),
      age_days: num,
      partner: z.string(),
      suspended: z.boolean(),
      users: num,
      logged: num,
      channels: num,
      connected: num,
      meta: num,
      assistants: num,
      conversations: num,
      steps: z.array(z.object({ label: z.string(), done: z.boolean() })),
      next: z.string().nullable(),
      direct: z.boolean(),
    })
  ),
  stalled: z.array(
    z.object({ id: z.string(), name: z.string(), created_at: z.string(), direct: z.boolean() })
  ),
});

/** Marketing dos clientes (adendo nu do backend): Meta Ads e conversões à Meta de quem tem algum dos dois ligado. */
const marketingSchema = z.object({
  window_days: num,
  problems: num,
  ads_connected: num,
  conversions_active: num,
  rows: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      partner: z.string(),
      suspended: z.boolean(),
      ads_connected: z.boolean(),
      ads_account: z.string(),
      ads_last_sync_at: z.string().nullable(),
      ads_status: z.string(),
      /** ok | atencao | bloqueada | "" (sem leitura) */
      ads_health: z.string(),
      conv_active: z.boolean(),
      conv_dataset: z.boolean(),
      conv_sent: num,
      conv_refused: num,
      conv_skipped: num,
      /** Esperando envio há mais de 30 min: worker de conversões parado. */
      conv_stuck: num,
      conv_last_sent_at: z.string().nullable(),
      problems: z.array(z.string()),
      direct: z.boolean(),
    })
  ),
});

/** IA (atendimento, transcrição, imagens, resumos…), voz (ligações, números, áudio sintetizado) ou outros (prospecção). */
const costKind = z.enum(["ia", "voz", "outros"]);

/** Custo de IA e voz por cliente no mês (adendo oe do backend), ao vivo de `usage_logs`. `id` nulo = agentes do sistema. */
const costsSchema = z.object({
  /** Alertas de consumo do mês ainda não vistos (adendo oi); ausente no backend antigo. */
  alerts_open: num.optional(),
  month: z.string(),
  clients: num,
  totals: z.array(z.object({ currency: z.string(), total: num, ia: num, voz: num, outros: num })),
  by_feature: z.array(
    z.object({ label: z.string(), kind: costKind, currency: z.string(), value: num })
  ),
  rows: z.array(
    z.object({
      id: z.string().nullable(),
      name: z.string(),
      partner: z.string(),
      suspended: z.boolean(),
      currency: z.string(),
      total: num,
      ia: num,
      voz: num,
      outros: num,
      audio_minutes: num,
      features: z.array(z.object({ label: z.string(), kind: costKind, value: num })),
      direct: z.boolean(),
    })
  ),
});

const dashboardSchema = z.object({
  generated_at: z.string(),
  ms: num,
  health: healthSchema.optional(),
  overview: block(overviewSchema),
  partners: block(partnersSchema),
  onboarding: block(onboardingSchema),
  /** Opcional: backend anterior ao adendo nu não manda. */
  marketing: block(marketingSchema).optional(),
  /** Opcional: backend anterior ao adendo oe não manda. */
  costs: block(costsSchema).optional(),
});

export type StaffDashboard = z.infer<typeof dashboardSchema>;
export type DashboardHealth = z.infer<typeof healthSchema>;
export type DashboardOverview = z.infer<typeof overviewSchema>;
export type DashboardPartners = z.infer<typeof partnersSchema>;
export type DashboardOnboarding = z.infer<typeof onboardingSchema>;
export type DashboardMarketing = z.infer<typeof marketingSchema>;
export type DashboardCosts = z.infer<typeof costsSchema>;
export type CostKind = z.infer<typeof costKind>;

export const staffApi = {
  /** `refresh`: refaz agora em vez de usar o retrato de até 1 minuto. */
  dashboard: async (refresh = false): Promise<StaffDashboard> =>
    (
      await api.get(
        "/partners/staff/dashboard",
        z.object({ data: dashboardSchema }),
        refresh ? { atualizar: true } : undefined
      )
    ).data,
};
