import { z } from "zod";
import { api } from "./client";

/**
 * Equipe AG3 pelo Painel (adendo nj): só o admin global. Quem atende (N1–N3), o financeiro e os admins globais, com os
 * papéis que cada um tem DENTRO de clientes — a conta da AG3 misturada no workspace do cliente.
 */
export const STAFF_LEVELS = ["n1", "n2", "n3", "financeiro"] as const;
export type StaffLevel = (typeof STAFF_LEVELS)[number];

export const STAFF_LEVEL_HELP: Record<StaffLevel, string> = {
  n1: "Atende os clientes diretos: chamados, pessoas e entrada no workspace.",
  n2: "Suporte técnico: recebe os chamados escalados pelo N1 e entra no workspace.",
  n3: "Desenvolvimento: tudo do N2, mais custos e suspender cliente.",
  financeiro:
    "Custos, mensalidades e suspender cliente. Não entra nos workspaces nem atende chamado.",
};

const staffSchema = z.object({
  user_id: z.string(),
  full_name: z.string(),
  email: z.string(),
  level: z.string(),
  is_active: z.boolean(),
  is_global_admin: z.boolean(),
  pending_invite: z.boolean(),
  last_login: z.string().optional(),
  workspaces: z.array(
    z.object({ company_id: z.string(), company_name: z.string(), role: z.string() })
  ),
});
export type StaffMember = z.infer<typeof staffSchema>;

const one = z.object({ data: staffSchema, invited: z.boolean().optional() });

export const staffTeamApi = {
  list: async (): Promise<StaffMember[]> =>
    (await api.get("/partners/staff/team", z.object({ data: z.array(staffSchema) }))).data,

  /** E-mail que já tem conta entra direto; e-mail novo precisa do nome e recebe convite. */
  add: async (input: {
    email: string;
    full_name?: string;
    level: StaffLevel;
  }): Promise<{ member: StaffMember; invited: boolean }> => {
    const body: Record<string, string> = {
      email: input.email.trim().toLowerCase(),
      level: input.level,
    };
    if (input.full_name?.trim()) body.full_name = input.full_name.trim();
    const out = await api.post("/partners/staff/team", one, body);
    return { member: out.data, invited: out.invited === true };
  },

  update: async (
    userId: string,
    change: { level?: StaffLevel; is_active?: boolean }
  ): Promise<StaffMember> =>
    (await api.patch(`/partners/staff/team/${encodeURIComponent(userId)}`, one, change)).data,

  resendInvite: async (userId: string): Promise<void> => {
    await api.post(
      `/partners/staff/team/${encodeURIComponent(userId)}/invite`,
      z.object({ success: z.boolean() })
    );
  },
};
