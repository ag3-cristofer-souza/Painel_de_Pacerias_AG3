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

export type Channel = z.infer<typeof channelSchema>;
export type ChannelWebhooks = z.infer<typeof webhooksSchema>;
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

  reconfigureWebhooks: async (companyId: string, channelId: string): Promise<void> => {
    await api.post(
      `${base(companyId)}/channels/${encodeURIComponent(channelId)}/webhooks`,
      z.object({ success: z.boolean() }),
      {}
    );
  },
};
