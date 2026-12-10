import { z } from "zod";
import { api } from "./client";

/** Termo do Painel de Parcerias que falta aceitar (adendo mi). `body` só vem em `/partners/me/terms`. */
const pendingTermSchema = z.object({
  document_id: z.string(),
  kind: z.string(),
  kind_label: z.string(),
  version: z.number(),
  title: z.string(),
  url: z.string().nullable(),
  body: z.string().nullable().optional(),
});
export type PendingTerm = z.infer<typeof pendingTermSchema>;

const panelSchema = z.object({
  kind: z.enum(["partner", "ag3"]),
  user: z.object({ id: z.string(), email: z.string(), full_name: z.string() }),
  partner: z
    .object({
      id: z.string(),
      name: z.string(),
      status: z.string(),
      max_workspaces: z.number().optional(),
      workspaces_used: z.number(),
      support_email: z.string().optional(),
      support_phone: z.string().optional(),
    })
    .optional(),
  member_role: z.string().optional(),
  support_level: z.string().optional(),
  can_admin_workspaces: z.boolean(),
  /** "Novo workspace": dono/admin do parceiro ou admin global da AG3 (cliente direto, adendo kh). */
  can_create_workspaces: z.boolean().optional(),
  /**
   * Mexer nos usuários do cliente — gestores só por aqui (plano de papéis, onda 2): parceiro dono/admin; equipe AG3
   * N1–N3 e admin global. Ausente em servidor antigo.
   */
  can_manage_users: z.boolean().optional(),
  /** Suspender e reativar o cliente: parceiro dono/admin; na AG3, N3, financeiro e admin global. Ausente em servidor antigo. */
  can_suspend: z.boolean().optional(),
  /** Tela Custos (todos os clientes): N3, financeiro e admin global da AG3 (onda 7, adendo mu). */
  can_see_costs: z.boolean().optional(),
  /** Pedir/liberar número de voz: N3, financeiro e admin global (adendo of separou do `can_see_costs`). */
  can_order_numbers: z.boolean().optional(),
  /** Tela "Equipe AG3": só o admin global da AG3 (adendo nj). Ausente em servidor antigo. */
  can_manage_staff: z.boolean().optional(),
  /** "Exclusões recusadas": N2 em diante e o admin global da AG3 (adendo pd). Ausente em servidor antigo. */
  can_force_channel_removal: z.boolean().optional(),
  /** Planos que se pode dar ao cliente novo: os do contrato (parceiro) ou o catálogo (admin global da AG3). */
  allowed_plans: z
    .array(
      z.object({
        key: z.string(),
        name: z.string(),
        /** Só para a equipe AG3 (adendo mm): sem preço = sob consulta, que só sai com cobrança manual. */
        priced: z.boolean().optional(),
      })
    )
    .optional(),
  /** Equipe AG3 (adendo mm): sem "cobrança manual", o cliente direto nasce aguardando a primeira fatura. */
  new_client_billing: z
    .object({ automatic: z.boolean(), address_required: z.boolean() })
    .optional(),
  /** Termo do Painel de Parcerias ainda não aceito (adendo mi); esparso. */
  pending_terms: z.array(pendingTermSchema).optional(),
});

/** Quem está no painel e em nome de quem: um parceiro (com o papel) ou a equipe AG3 (com o nível). */
export type Panel = z.infer<typeof panelSchema>;

// ── carteira e cliente (`/partners/companies`) ──
const usageSchema = z.object({
  users_active: z.number(),
  channels: z.number(),
  meta_channels: z.number(),
  conversations: z.number(),
  /** Custo de IA e voz no mês, por moeda (`{"USD": 1.23}`). */
  usage_cost: z.record(z.string(), z.number()),
  usage_audio_seconds: z.number(),
});

const planSchema = z.object({
  /** Plano do catálogo (`essentials`, `pro`…); `name` é o nome dele. */
  key: z.string().optional(),
  name: z.string().optional(),
  status: z.string().optional(),
  users_limit: z.number().optional(),
  minutes_limit: z.number().optional(),
});

// ── alertas por cliente (`/partners/alerts`) ──
const alertSchema = z.object({
  id: z.string(),
  company_id: z.string(),
  company_name: z.string(),
  kind: z.string(),
  /** Nome do tipo ("Canal desconectado"); o texto do problema em si é `title`. */
  kind_label: z.string(),
  severity: z.enum(["warning", "danger"]),
  state: z.enum(["open", "acknowledged", "resolved"]),
  title: z.string(),
  /** Dados do problema por tipo (motivo técnico, ocorrências, problemas da Meta); ver `features/alertas/detail.ts`. */
  detail: z.record(z.string(), z.unknown()).optional(),
  opened_at: z.string(),
  last_seen_at: z.string(),
  acknowledged_at: z.string().optional(),
  acknowledged_by_name: z.string().optional(),
  resolved_at: z.string().optional(),
});

/** Pontuação de 0 a 100 (100 = nada aberto) e os alertas ativos do cliente. */
const healthSchema = z.object({ score: z.number(), alerts: z.number(), danger: z.number() });

// ── limites dos alertas (`/partners/alert-settings`, 6c) ──
const alertLimitSchema = z.object({
  key: z.string(),
  kind: z.string(),
  kind_label: z.string(),
  label: z.string(),
  unit: z.string(),
  value: z.number(),
  default: z.number(),
  min: z.number(),
  max: z.number(),
});
const alertSettingsSchema = z.object({
  /** Dono e admin do parceiro mudam; os demais (e a equipe AG3, com os padrões) só leem. */
  editable: z.boolean(),
  limits: z.array(alertLimitSchema),
  kinds: z.array(
    z.object({
      kind: z.string(),
      label: z.string(),
      enabled: z.boolean(),
      can_disable: z.boolean(),
    })
  ),
});

export type AlertLimit = z.infer<typeof alertLimitSchema>;
export type AlertSettings = z.infer<typeof alertSettingsSchema>;
export interface AlertSettingsInput {
  /** Só os que mudaram; o resto fica como está. */
  limits?: Record<string, number>;
  /** A lista inteira dos tipos desligados. */
  disabled?: string[];
}

export type Alert = z.infer<typeof alertSchema>;
export type Health = z.infer<typeof healthSchema>;

/** Cliente direto aguardando a primeira fatura (adendo mm): link, para quem foi, ou o erro do Asaas. */
export const firstInvoiceSchema = z.object({
  status: z.literal("waiting"),
  invoice_url: z.string().optional(),
  sent_to: z.string().optional(),
  email: z.string().optional(),
  error: z.string().optional(),
});

export type FirstInvoice = z.infer<typeof firstInvoiceSchema>;

const portfolioCompanySchema = z.object({
  id: z.string(),
  name: z.string(),
  created_at: z.string(),
  plan: planSchema,
  usage: usageSchema,
  /** Passos iniciais do plano já feitos pelo cliente (implantação). Ausente se o servidor não conseguiu contar. */
  onboarding: z.object({ done: z.number(), total: z.number() }).optional(),
  health: healthSchema.optional(),
  first_invoice: firstInvoiceSchema.optional(),
  /** Última modificação no workspace (auditoria): quando, quem e de onde. Ausente sem nenhum evento. */
  last_change: z
    .object({ at: z.string(), by: z.string().optional(), origin: z.string().optional() })
    .optional(),
});

const companyUserSchema = z.object({
  id: z.string(),
  full_name: z.string(),
  email: z.string(),
  role: z.string(),
  status: z.string().optional(),
  /** Ainda não entrou (convite pendente): mostra "Reenviar convite". Ausente em servidor antigo. */
  pending_invite: z.boolean().optional(),
  /** Dono do workspace (plano de papéis, D6). Ausente em servidor antigo. */
  is_owner: z.boolean().optional(),
});

// ── inativação com destino e correção de e-mail (plano de inativação do backend, ondas 1 e 2) ──
const deactivationPreviewSchema = z.object({
  idle_days: z.number(),
  conversations: z.object({ recent: z.number(), idle: z.number() }),
  cards: z.object({
    total: z.number(),
    by_pipeline: z.array(
      z.object({
        pipeline_id: z.string().nullable(),
        name: z.string().nullable(),
        count: z.number(),
      })
    ),
  }),
  tasks: z.object({ total: z.number(), without_card: z.number() }),
  events: z.object({ total: z.number(), without_card: z.number() }),
  channels: z.array(z.object({ id: z.string(), name: z.string().nullable() })),
  flows: z.array(z.object({ id: z.string(), name: z.string().nullable() })),
});
export type DeactivationPreview = z.infer<typeof deactivationPreviewSchema>;

const deactivationResultSchema = z.object({
  conversations_queued: z.number(),
  conversations_transferred: z.number(),
  conversations_finished: z.number(),
  cards_moved: z.number(),
  cards_unassigned: z.number(),
  cards_kept: z.number(),
  tasks_moved: z.number(),
  events_moved: z.number(),
  channels: z.number(),
});
export type DeactivationResult = z.infer<typeof deactivationResultSchema>;

export interface DeactivationHandover {
  idle_conversations: "finish" | "like_recent";
  conversations_to: string | null;
  cards: "keep" | "unassign" | "transfer";
  cards_to: string | null;
  channels_to: string | null;
}

const emailChangeSchema = z.object({
  email: z.string(),
  changed: z.boolean(),
  invite_resent: z.boolean(),
});
export type EmailChange = z.infer<typeof emailChangeSchema>;

const companyDetailSchema = portfolioCompanySchema.extend({
  /** Retrato de cada mês (o mais recente primeiro), até 12. */
  history: z.array(usageSchema.extend({ month: z.string() })),
  users: z.array(companyUserSchema),
  /** Dono do workspace (plano de papéis, D6); ausente sem dono definido. */
  owner_user_id: z.string().optional(),
  /** Alertas ativos do cliente (abertos e já vistos). */
  alerts: z.array(alertSchema).optional(),
  /** Painel do cliente já nesta empresa ("Entrar no workspace"); só vem para quem entra nela como admin. */
  enter_url: z.string().url().optional(),
  /** Suspenso por falta de pagamento (onda 9, adendo mw): os números de voz saem neste dia se ele seguir suspenso. */
  voice_release: z.object({ release_on: z.string(), numbers: z.array(z.string()) }).optional(),
});

export type Usage = z.infer<typeof usageSchema>;
export type Plan = z.infer<typeof planSchema>;
export type PortfolioCompany = z.infer<typeof portfolioCompanySchema>;
export type CompanyDetail = z.infer<typeof companyDetailSchema>;
export type CompanyUser = z.infer<typeof companyUserSchema>;
/** Papéis do cliente pelo Painel: o admin deixou de ser papel do cliente (plano de papéis, D1). */
export type ClientRole = "manager" | "operator";

export interface PortfolioQuery {
  search?: string;
  limit?: number;
  offset?: number;
  /** `health`: pior saúde primeiro; `name`: ordem alfabética. */
  sort?: "health" | "name";
}

export const partnersApi = {
  me: async (): Promise<Panel> =>
    (await api.get("/partners/me", z.object({ data: panelSchema }))).data,

  /** Termos pendentes com o texto (adendo mi). */
  terms: async (): Promise<PendingTerm[]> =>
    (await api.get("/partners/me/terms", z.object({ data: z.array(pendingTermSchema) }))).data,

  acceptTerm: (documentId: string) =>
    api.post("/partners/me/terms", z.object({ data: z.object({ document_id: z.string() }) }), {
      document_id: documentId,
    }),

  /** Clientes do parceiro; para a equipe AG3, os clientes diretos (sem parceiro). */
  portfolio: async ({ search, limit = 50, offset = 0, sort }: PortfolioQuery = {}) => {
    const params: Record<string, unknown> = { limit, offset };
    if (sort) params.sort = sort;
    if (search?.trim()) params.search = search.trim();
    return api.get(
      "/partners/companies",
      z.object({ data: z.array(portfolioCompanySchema), count: z.number() }),
      params
    );
  },

  company: async (id: string): Promise<CompanyDetail> =>
    (
      await api.get(
        `/partners/companies/${encodeURIComponent(id)}`,
        z.object({ data: companyDetailSchema })
      )
    ).data,

  /** Suspende ou reativa o cliente (dono ou admin do parceiro). O motivo vai para o histórico da empresa. */
  /** `nonpayment`: suspensão por falta de pagamento (onda 9): em 5 dias o cliente perde os números de voz. */
  setCompanyStatus: async (
    id: string,
    status: "active" | "suspended",
    reason?: string,
    nonpayment?: boolean
  ): Promise<PortfolioCompany> => {
    const body: Record<string, string | boolean> = { status };
    if (reason?.trim()) body.reason = reason.trim();
    if (nonpayment && status === "suspended") body.nonpayment = true;
    return (
      await api.patch(
        `/partners/companies/${encodeURIComponent(id)}`,
        z.object({ data: portfolioCompanySchema }),
        body
      )
    ).data;
  },

  /** Troca o plano do cliente por outro do contrato (dono ou admin do parceiro). Fica no histórico da empresa. */
  setCompanyPlan: async (id: string, planKey: string): Promise<PortfolioCompany> =>
    (
      await api.patch(
        `/partners/companies/${encodeURIComponent(id)}`,
        z.object({ data: portfolioCompanySchema }),
        { plan_key: planKey }
      )
    ).data,

  /** Pessoa nova no cliente (gestor ou operador), convidada por e-mail; pode passar do limite do plano. */
  createCompanyUser: async (
    companyId: string,
    input: { email: string; full_name: string; role: ClientRole }
  ): Promise<CompanyUser> =>
    (
      await api.post(
        `/partners/companies/${encodeURIComponent(companyId)}/users`,
        z.object({ data: companyUserSchema }),
        input
      )
    ).data,

  /** Papel, inativar/reativar (nada se exclui) ou nome de um usuário do cliente. */
  updateCompanyUser: async (
    companyId: string,
    userId: string,
    change: { role?: ClientRole; status?: "active" | "inactive"; full_name?: string }
  ): Promise<CompanyUser> =>
    (
      await api.patch(
        `/partners/companies/${encodeURIComponent(companyId)}/users/${encodeURIComponent(userId)}`,
        z.object({ data: companyUserSchema }),
        change
      )
    ).data,

  /** Dono do workspace: um gestor ativo do cliente. */
  setCompanyOwner: async (companyId: string, userId: string): Promise<CompanyUser> =>
    (
      await api.put(
        `/partners/companies/${encodeURIComponent(companyId)}/owner`,
        z.object({ data: companyUserSchema }),
        { user_id: userId }
      )
    ).data,

  /** Convite novo para um usuário do cliente que ainda não entrou; o link anterior deixa de valer. */
  resendInvite: async (companyId: string, userId: string): Promise<void> => {
    await api.post(
      `/partners/companies/${encodeURIComponent(companyId)}/users/${encodeURIComponent(userId)}/invite`,
      z.object({ success: z.boolean() })
    );
  },

  /** O que a pessoa tem antes de inativar: conversas, cards, tarefas, agenda, canais e fluxos que a citam. */
  deactivationPreview: async (companyId: string, userId: string): Promise<DeactivationPreview> =>
    (
      await api.get(
        `/partners/companies/${encodeURIComponent(companyId)}/users/${encodeURIComponent(userId)}/deactivation-preview`,
        z.object({ data: deactivationPreviewSchema })
      )
    ).data,

  /** Inativa com o destino escolhido para conversas, cards e canais (ausente = padrão do servidor). */
  deactivateCompanyUser: async (
    companyId: string,
    userId: string,
    handover: DeactivationHandover
  ): Promise<{ data: CompanyUser; deactivation?: DeactivationResult }> =>
    api.patch(
      `/partners/companies/${encodeURIComponent(companyId)}/users/${encodeURIComponent(userId)}`,
      z.object({ data: companyUserSchema, deactivation: deactivationResultSchema.optional() }),
      { status: "inactive", handover }
    ),

  /** Corrige o e-mail de acesso. Devolve o e-mail gravado e se o convite foi reenviado (quem nunca entrou). */
  changeCompanyUserEmail: async (
    companyId: string,
    userId: string,
    email: string
  ): Promise<{ data: CompanyUser; email_change?: EmailChange }> =>
    api.patch(
      `/partners/companies/${encodeURIComponent(companyId)}/users/${encodeURIComponent(userId)}`,
      z.object({ data: companyUserSchema, email_change: emailChangeSchema.optional() }),
      { email }
    ),
};

// ── novo workspace e equipe do parceiro ──
const memberSchema = z.object({
  id: z.string(),
  user_id: z.string(),
  full_name: z.string(),
  email: z.string(),
  role: z.string(),
  is_active: z.boolean(),
  created_at: z.string(),
  /** Ainda não definiu a senha pelo convite (adendo ly). */
  pending_invite: z.boolean().optional(),
});

export type Member = z.infer<typeof memberSchema>;
export type MemberRole = "owner" | "admin" | "support" | "viewer";

export interface WorkspaceInput {
  name: string;
  cnpj?: string;
  admin_name: string;
  admin_email: string;
  /** Um dos `allowed_plans` do painel; sem ele, o servidor usa o primeiro do contrato. */
  plan_key?: string;
  /** Só a equipe AG3 (cliente direto): cobrança e nota à mão, como os clientes atuais (adendo lo). */
  manual_billing?: boolean;
  /** Cliente direto com cobrança automática (adendo mm): a primeira fatura. O CPF/CNPJ vai em `cnpj`. */
  phone?: string;
  payment_method?: PaymentMethod;
  postal_code?: string;
  address_number?: string;
  complement?: string;
}

export type PaymentMethod = "card" | "pix" | "boleto";

export const workspaceApi = {
  /** Cliente novo do parceiro, dentro do limite do contrato, com o primeiro admin convidado por e-mail. */
  create: async (input: WorkspaceInput): Promise<PortfolioCompany> => {
    const body: Record<string, string | boolean> = {
      name: input.name.trim(),
      admin_name: input.admin_name.trim(),
      admin_email: input.admin_email.trim().toLowerCase(),
    };
    if (input.cnpj?.trim()) body.cnpj = input.cnpj.trim();
    if (input.plan_key) body.plan_key = input.plan_key;
    if (input.manual_billing) body.manual_billing = true;
    else {
      for (const key of ["phone", "postal_code", "address_number", "complement"] as const) {
        const value = input[key]?.trim();
        if (value) body[key] = value;
      }
      if (input.payment_method) body.payment_method = input.payment_method;
    }
    return (await api.post("/partners/companies", z.object({ data: portfolioCompanySchema }), body))
      .data;
  },
};

export const teamApi = {
  list: async (): Promise<Member[]> =>
    (await api.get("/partners/team", z.object({ data: z.array(memberSchema) }))).data,

  /** Só pessoa nova: a conta nasce sem senha e recebe o convite por e-mail. */
  invite: async (input: { full_name: string; email: string; role: MemberRole }): Promise<Member> =>
    (
      await api.post("/partners/team", z.object({ data: memberSchema }), {
        full_name: input.full_name.trim(),
        email: input.email.trim().toLowerCase(),
        role: input.role,
      })
    ).data,

  update: async (id: string, change: { role?: MemberRole; is_active?: boolean }): Promise<Member> =>
    (
      await api.patch(
        `/partners/team/${encodeURIComponent(id)}`,
        z.object({ data: memberSchema }),
        change
      )
    ).data,

  /** Convite novo para quem ainda não definiu a senha (só o dono). */
  resendInvite: async (id: string): Promise<void> => {
    await api.post(
      `/partners/team/${encodeURIComponent(id)}/invite`,
      z.object({ success: z.boolean() })
    );
  },

  /** Tira da equipe sem apagar a conta: a pessoa perde o acesso aos clientes e ao painel. */
  remove: async (id: string): Promise<void> => {
    await api.delete(
      `/partners/team/${encodeURIComponent(id)}`,
      z.object({ success: z.boolean() })
    );
  },
};

export const alertsApi = {
  /** Da carteira de quem pede: ativos (pior primeiro) ou resolvidos (mais recentes primeiro). */
  list: async ({
    state = "active",
    companyId,
  }: { state?: "active" | "resolved"; companyId?: string } = {}) => {
    const params: Record<string, unknown> = { state, limit: 200 };
    if (companyId) params.company_id = companyId;
    return api.get(
      "/partners/alerts",
      z.object({ data: z.array(alertSchema), count: z.number() }),
      params
    );
  },

  /** Limites e tipos ligados, para todos os clientes do parceiro. */
  settings: async (): Promise<AlertSettings> =>
    (await api.get("/partners/alert-settings", z.object({ data: alertSettingsSchema }))).data,

  saveSettings: async (input: AlertSettingsInput): Promise<AlertSettings> =>
    (await api.patch("/partners/alert-settings", z.object({ data: alertSettingsSchema }), input))
      .data,

  /** "Já vi": continua na lista até o problema acabar, com peso menor na saúde. */
  acknowledge: async (id: string): Promise<Alert> =>
    (
      await api.post(
        `/partners/alerts/${encodeURIComponent(id)}/acknowledge`,
        z.object({ data: alertSchema })
      )
    ).data,
};
