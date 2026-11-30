/** Textos dos códigos que vêm do backend. Código desconhecido aparece como veio, sem quebrar a tela. */

export type Tone = "neutral" | "success" | "warning" | "danger";

export interface StatusLabel {
  label: string;
  tone: Tone;
}

/** `companies.plan_status`. Só `suspended` bloqueia o cliente (o resto é informativo). */
export const PLAN_STATUS: Record<string, StatusLabel> = {
  active: { label: "Ativo", tone: "success" },
  suspended: { label: "Suspenso", tone: "danger" },
  past_due: { label: "Pagamento pendente", tone: "warning" },
  inactive: { label: "Inativo", tone: "neutral" },
  /** Cliente direto criado no painel aguardando a primeira fatura (adendo mm); trancado até pagar. */
  pending_payment: { label: "Aguardando pagamento", tone: "warning" },
};

export const planStatus = (status?: string): StatusLabel =>
  PLAN_STATUS[status ?? "active"] ?? { label: status ?? "", tone: "neutral" };

/** Papel do usuário dentro da empresa do cliente. */
export const COMPANY_ROLE_LABELS: Record<string, string> = {
  admin: "Administrador",
  manager: "Gestor",
  operator: "Operador",
};

export const USER_STATUS: Record<string, StatusLabel> = {
  active: { label: "Ativo", tone: "success" },
  inactive: { label: "Inativo", tone: "neutral" },
  suspended: { label: "Suspenso", tone: "danger" },
};

export const label = (map: Record<string, string>, code: string) => map[code] ?? code;

/** O que a suspensão faz, dito do mesmo jeito em todo lugar do painel (plano de parceiros §13, D20). */
export const SUSPENSION_EFFECTS =
  "Ninguém da empresa entra no sistema, nada sai pelo WhatsApp (IA, cadências, campanhas e fluxos param) e as mensagens que chegarem ficam guardadas, sem resposta automática.";

export const POSTPONE_KIND: Record<string, string> = {
  manual: "Adiamento manual",
  agreement: "Acordo com o cliente",
};

/** Forma de pagamento da fatura no Asaas (adendo mm). */
export const PAYMENT_METHODS: { value: "card" | "pix" | "boleto"; label: string }[] = [
  { value: "card", label: "Cartão" },
  { value: "pix", label: "Pix" },
  { value: "boleto", label: "Boleto" },
];
