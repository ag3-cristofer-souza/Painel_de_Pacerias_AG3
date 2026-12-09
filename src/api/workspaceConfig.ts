import { z } from "zod";
import { api } from "./client";

/**
 * Configuração do workspace do cliente pelo Painel (plano de papéis do backend, onda 3a, D11): cortesias (exceções do
 * plano por empresa) e as páginas de cada pessoa. A cortesia libera a funcionalidade; o consumo continua cobrado do
 * cliente. Preço não se concede por aqui; o beta, só a AG3.
 */
const valueSchema = z.union([z.boolean(), z.number(), z.null()]);

const courtesyItemSchema = z.object({
  key: z.string(),
  label: z.string(),
  kind: z.enum(["screen", "feature", "limit"]),
  /** Recurso: se o plano dá. Limite: o número do plano, ou `null` = sem limite. */
  in_plan: valueSchema,
  /** O que vale agora (plano + exceções). */
  effective: valueSchema,
  override: z
    .object({
      value: valueSchema,
      reason: z.string().nullable(),
      expires_at: z.string().nullable(),
    })
    .optional(),
});

const courtesiesSchema = z.object({
  plan_key: z.string(),
  plan_name: z.string(),
  items: z.array(courtesyItemSchema),
});

const pagesSchema = z.object({
  catalog: z.array(
    z.object({ key: z.string(), label: z.string(), category: z.string().nullable() })
  ),
  /** O que gestor novo ganha nesta empresa. */
  default_manager: z.record(z.string(), z.boolean()),
  users: z.array(
    z.object({
      user_id: z.string(),
      full_name: z.string().nullable(),
      email: z.string().nullable(),
      role: z.string(),
      is_owner: z.boolean(),
      page_access: z.record(z.string(), z.boolean()),
    })
  ),
});

/** Canais do cliente (onda 3b, D12). O token nunca vem: só "••••1234" (ou "não usa"). */
const metaHealthSchema = z.object({
  /** disponivel | limitada | bloqueada | desconhecida */
  situacao: z.string().nullable(),
  rotulo: z.string().nullable(),
  problemas: z.array(
    z.object({
      codigo: z.number().nullable(),
      titulo: z.string().nullable(),
      acao: z.string().nullable(),
      gravidade: z.string().nullable(),
    })
  ),
  verificacao_negocio: z.string().nullable().optional(),
  revisao_conta: z.string().nullable().optional(),
  status_numero: z.string().nullable().optional(),
});

const channelDetailsSchema = z.object({
  criado_em: z.string().nullable(),
  perfil: z.string().nullable(),
  telefone_conectado: z.string().nullable(),
  assistente: z.object({ id: z.string(), nome: z.string() }).nullable(),
  ia_em_novas_conversas: z.boolean(),
  operadores: z.array(z.string()),
  equipe: z.string().nullable(),
  compartilhado: z.boolean(),
  travado_cobranca_em: z.string().nullable(),
  sincronizado_em: z.string().nullable(),
  erro_sincronizacao: z.string().nullable(),
  /** Avisos de conta abertos do canal; `support_detail` (motivo cru) só para a equipe AG3. */
  avisos: z.array(
    z.object({
      title: z.string(),
      action: z.string().optional(),
      ref: z.string().optional(),
      occurrences: z.number().optional(),
      opened_at: z.string().nullable().optional(),
      support_detail: z.string().optional(),
    })
  ),
});

const channelSchema = z.object({
  id: z.string(),
  display_name: z.string().nullable(),
  provider: z.string(),
  status: z.string().nullable(),
  number: z.string().nullable(),
  official: z.boolean(),
  credentials: z
    .object({ instance_token: z.string().nullable(), client_token: z.string().nullable() })
    .optional(),
  /** "Webhook & Segurança" da Meta. */
  meta: z
    .object({
      waba_id: z.string(),
      phone_number_id: z.string(),
      verified_name: z.string().nullable(),
      display_phone_number: z.string().nullable(),
      webhook_url: z.string(),
      webhook_subscribed: z.boolean(),
      webhook_subscribed_at: z.string().nullable(),
      business_portfolio_id: z.string().nullable().optional(),
      /** GREEN | YELLOW | RED */
      quality_rating: z.string().nullable().optional(),
      messaging_limit: z.string().nullable().optional(),
      /** api_only | coexistence */
      mode: z.string().nullable().optional(),
      onboarding_status: z.string().nullable().optional(),
      onboarding_error: z.string().nullable().optional(),
      keepalive_status: z.string().nullable().optional(),
      last_keepalive_at: z.string().nullable().optional(),
      /** Último veredito de saúde guardado; a tela não consulta a Meta ao abrir. */
      saude: metaHealthSchema.nullable().optional(),
      saude_em: z.string().nullable().optional(),
    })
    .optional(),
  /** O que a aba mostra além da credencial (adendo pc do backend). */
  detalhes: channelDetailsSchema.optional(),
  /** Só equipe AG3, canal não oficial: como achar a instância na conta do fornecedor. */
  fornecedor: z
    .object({ nome: z.string(), id: z.string().nullable(), nome_interno: z.string().nullable() })
    .optional(),
  /** O fornecedor recusou excluir este canal (adendo pa do backend); `pode_forcar` = N2 em diante. */
  recusa: z
    .object({ total: z.number(), ultima_em: z.string(), pode_forcar: z.boolean() })
    .optional(),
});

/** Prévia do acerto da mensalidade do canal: crédito dos dias pagos e não usados e o que cobrar à mão. */
const settlementPreviewSchema = z.object({
  automatica: z.boolean(),
  mensalidade_cents: z.number().optional(),
  credit_cents: z.number().optional(),
  charge_cents: z.number().optional(),
  erro: z.string().optional(),
});

/** Exclusão forçada pela equipe AG3: o que a janela mostra (adendo pa do backend). */
const forcedRemovalSchema = z.object({
  canal: z.object({
    id: z.string(),
    nome: z.string(),
    numero: z.string().nullable(),
    provider: z.string(),
    id_no_fornecedor: z.string().nullable(),
    nome_no_fornecedor: z.string().nullable(),
    status: z.string().nullable(),
  }),
  empresa: z.object({ id: z.string(), nome: z.string() }),
  /** Situação agora na conta do fornecedor (só leitura). */
  fornecedor: z.object({
    consultado: z.boolean(),
    motivo: z.string().optional(),
    existe: z.boolean().optional(),
    nome: z.string().nullable().optional(),
    conectado: z.boolean().optional(),
    cobranca: z.string().nullable().optional(),
    teste: z.boolean().optional(),
    vence_em: z.string().nullable().optional(),
  }),
  recusas: z.array(
    z.object({
      em: z.string(),
      tipo: z.string(),
      status: z.number().nullable(),
      mensagem: z.string().nullable(),
      ref: z.string().nullable(),
      por: z.string().nullable(),
    })
  ),
  /** O mesmo `removal-check` da tela de canais do cliente. */
  uso: z.object({
    bloqueios: z.array(
      z.object({ tipo: z.string(), id: z.string(), nome: z.string(), pausado: z.boolean() })
    ),
    conversas: z.object({ total: z.number(), abertas: z.number(), grupos: z.number() }),
    operadores: z.number(),
    execucoes_fluxo: z.number().optional(),
    destinos: z.array(
      z.object({ id: z.string(), nome: z.string(), provider: z.string(), oficial: z.boolean() })
    ),
  }),
  /** Acerto da mensalidade do canal se forçar agora (adendo pf do backend). */
  cobranca: settlementPreviewSchema.optional(),
});

const forcedDoneSchema = z.object({
  deleted: z.boolean(),
  id: z.string(),
  conversas: z
    .object({ transferidas: z.number(), arquivadas: z.number(), grupos: z.number() })
    .passthrough(),
  avisados: z.object({ bell: z.number(), emails: z.number() }),
  /** O que aconteceu com a mensalidade do canal (adendo pf do backend). */
  cobranca: z
    .object({
      automatica: z.boolean(),
      credito_cents: z.number().optional(),
      a_cobrar_cents: z.number().optional(),
      descontado_cents: z.number().optional(),
      fatura_vencimento: z.string().optional(),
      erro: z.string().optional(),
    })
    .optional(),
});

/** Para onde cada webhook aponta hoje no provedor (sem o segredo da ingestão). */
const webhooksSchema = z.object({
  destino: z.string(),
  ok: z.boolean().nullable(),
  verificavel: z.boolean(),
  campos: z.record(z.string(), z.string()),
  pendentes: z.array(z.string()),
  notifica_enviadas_por_mim: z.boolean().nullable(),
  provedor: z.string().optional(),
  aplicado_em: z.string().nullable().optional(),
});

/** Canal com exclusão recusada pelo fornecedor, de qualquer cliente (fila da equipe AG3, adendo pd). */
const channelRefusalSchema = z.object({
  empresa: z.object({ id: z.string(), nome: z.string(), parceiro: z.string().nullable() }),
  canal: z.object({
    id: z.string(),
    nome: z.string(),
    display_name: z.string().nullable(),
    numero: z.string().nullable(),
    provider: z.string(),
    status: z.string().nullable(),
  }),
  recusas: z.number(),
  ultima_em: z.string(),
  /** O cliente chegou às 3 tentativas e foi mandado ao suporte. */
  suporte: z.boolean(),
  ref: z.string().nullable().optional(),
});

export type Channel = z.infer<typeof channelSchema>;
export type ChannelRefusal = z.infer<typeof channelRefusalSchema>;
export type ChannelWebhooks = z.infer<typeof webhooksSchema>;
export type ForcedRemoval = z.infer<typeof forcedRemovalSchema>;
export type ForcedRemovalDone = z.infer<typeof forcedDoneSchema>;
export type CourtesyItem = z.infer<typeof courtesyItemSchema>;
export type Courtesies = z.infer<typeof courtesiesSchema>;
export type CompanyPages = z.infer<typeof pagesSchema>;
export type PageAccess = Record<string, boolean>;

const base = (companyId: string) => `/partners/companies/${encodeURIComponent(companyId)}`;
const ok = z.object({ success: z.boolean() });

export const workspaceConfigApi = {
  courtesies: async (companyId: string): Promise<Courtesies> =>
    (await api.get(`${base(companyId)}/courtesies`, z.object({ data: courtesiesSchema }))).data,

  /** Concede ou ajusta: recurso `true/false`; limite número ou `null` (sem limite). O motivo vai para o histórico. */
  setCourtesy: async (
    companyId: string,
    key: string,
    input: { value: boolean | number | null; reason: string }
  ): Promise<void> => {
    await api.put(`${base(companyId)}/courtesies/${encodeURIComponent(key)}`, ok, input);
  },

  removeCourtesy: async (companyId: string, key: string): Promise<void> => {
    await api.delete(`${base(companyId)}/courtesies/${encodeURIComponent(key)}`, ok);
  },

  pages: async (companyId: string): Promise<CompanyPages> =>
    (await api.get(`${base(companyId)}/pages`, z.object({ data: pagesSchema }))).data,

  setUserPages: async (
    companyId: string,
    userId: string,
    pageAccess: PageAccess
  ): Promise<void> => {
    await api.put(`${base(companyId)}/pages/users/${encodeURIComponent(userId)}`, ok, {
      page_access: pageAccess,
    });
  },

  setDefaultPages: async (companyId: string, pageAccess: PageAccess): Promise<void> => {
    await api.put(`${base(companyId)}/pages/default`, ok, { page_access: pageAccess });
  },

  channels: async (companyId: string): Promise<Channel[]> =>
    (await api.get(`${base(companyId)}/channels`, z.object({ data: z.array(channelSchema) }))).data,

  /** Só-escrita: campo vazio = manter o token atual. Recalibra e reaponta os webhooks no servidor. */
  setCredentials: async (
    companyId: string,
    channelId: string,
    input: { instance_token?: string; client_token?: string }
  ): Promise<Channel> =>
    (
      await api.put(
        `${base(companyId)}/channels/${encodeURIComponent(channelId)}/credentials`,
        z.object({ data: channelSchema }),
        input
      )
    ).data,

  webhooks: async (companyId: string, channelId: string): Promise<ChannelWebhooks> =>
    (
      await api.get(
        `${base(companyId)}/channels/${encodeURIComponent(channelId)}/webhooks`,
        z.object({ data: webhooksSchema })
      )
    ).data,

  /** Fila da equipe AG3: canais recusados de todos os clientes, diretos e de parceiro (adendo pd). */
  channelRefusals: async (): Promise<ChannelRefusal[]> =>
    (
      await api.get(
        "/partners/staff/channel-refusals",
        z.object({ data: z.array(channelRefusalSchema) })
      )
    ).data,

  forcedRemoval: async (companyId: string, channelId: string): Promise<ForcedRemoval> =>
    (
      await api.get(
        `${base(companyId)}/channels/${encodeURIComponent(channelId)}/forced-removal`,
        z.object({ data: forcedRemovalSchema })
      )
    ).data,

  /** "Forçar exclusão": o botão é a confirmação de que o fornecedor já removeu. Apaga só aqui. */
  forceRemoval: async (
    companyId: string,
    channelId: string,
    input: { conversas: "transferir" | "arquivar"; destino_id: string | null; confirmacao: string }
  ): Promise<ForcedRemovalDone> =>
    api.post(
      `${base(companyId)}/channels/${encodeURIComponent(channelId)}/forced-removal`,
      forcedDoneSchema,
      input
    ),

  reconfigureWebhooks: async (companyId: string, channelId: string): Promise<void> => {
    await api.post(
      `${base(companyId)}/channels/${encodeURIComponent(channelId)}/webhooks`,
      z.object({ success: z.boolean() }),
      {}
    );
  },
};
