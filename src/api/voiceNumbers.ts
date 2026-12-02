import { z } from "zod";
import { api } from "./client";

/**
 * Números de voz com aprovação (plano de papéis D22, onda 8, adendo mv): a AG3 escolhe o número na Twilio e pede ao
 * cliente com o preço mensal; o gestor aprova ou recusa no workspace e, aprovado, o número é comprado e entra na
 * cobrança. Só o N3, o financeiro e o admin global da AG3 (o servidor confere).
 */

export const NUMBER_KINDS = [
  { key: "local", label: "Fixo" },
  { key: "mobile", label: "Celular" },
] as const;
export type NumberKind = (typeof NUMBER_KINDS)[number]["key"];

const availableSchema = z.object({
  phone_number: z.string(),
  friendly_name: z.string().optional(),
  locality: z.string().nullable().optional(),
  region: z.string().nullable().optional(),
  address_requirements: z.string().optional(),
  capabilities: z.record(z.string(), z.boolean()).optional(),
});
export type AvailableNumber = z.infer<typeof availableSchema>;

const requestSchema = z.object({
  id: z.string(),
  company_id: z.string(),
  phone_number: z.string(),
  number_type: z.string(),
  country: z.string(),
  locality: z.string().optional(),
  region: z.string().optional(),
  monthly_price_cents: z.number(),
  status: z.enum([
    "pending",
    "approved",
    "rejected",
    "purchased",
    "failed",
    "released",
    "canceled",
  ]),
  requested_at: z.string(),
  decided_at: z.string().optional(),
  note: z.string().optional(),
  error: z.string().optional(),
  telephony_number_id: z.string().optional(),
});
export type NumberRequest = z.infer<typeof requestSchema>;
export type NumberBilling = "automatic" | "manual" | "partner";

const listSchema = z.object({
  data: z.array(requestSchema),
  billing: z.enum(["automatic", "manual", "partner"]),
});
const one = z.object({ data: requestSchema });
const base = (companyId: string) =>
  `/partners/companies/${encodeURIComponent(companyId)}/voice-numbers`;

export const voiceNumbersApi = {
  available: async (params: { kind: NumberKind; ddd?: string; contains?: string }) =>
    (
      await api.get(
        "/partners/staff/voice-numbers/available",
        z.object({ data: z.array(availableSchema) }),
        params
      )
    ).data,

  list: async (companyId: string) => api.get(base(companyId), listSchema),

  request: async (
    companyId: string,
    input: {
      phone_number: string;
      number_type: NumberKind;
      monthly_price_cents: number;
      locality?: string;
      region?: string;
    }
  ): Promise<NumberRequest> => (await api.post(base(companyId), one, input)).data,

  /** Retira o pedido que ainda aguarda o cliente. */
  cancel: async (companyId: string, requestId: string, note = ""): Promise<NumberRequest> =>
    (await api.post(`${base(companyId)}/${encodeURIComponent(requestId)}/cancel`, one, { note }))
      .data,

  /** Devolve o número comprado à Twilio e tira o adicional da cobrança. */
  release: async (companyId: string, requestId: string, note = ""): Promise<NumberRequest> =>
    (await api.post(`${base(companyId)}/${encodeURIComponent(requestId)}/release`, one, { note }))
      .data,
};
