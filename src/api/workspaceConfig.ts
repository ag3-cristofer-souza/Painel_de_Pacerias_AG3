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
};
