/** Formatos do Financeiro → Margem, Histórico, Alertas, Faturas e Fechamento (adendos oh–oj). */
import { parseMoneyCents } from "@/lib/format";

const brlFmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const brl = (v: number | null | undefined) => (v == null ? "—" : brlFmt.format(v));

const PROVIDERS: Record<string, string> = {
  openai: "OpenAI",
  "azure-openai": "Azure OpenAI",
  anthropic: "Anthropic",
  gemini: "Gemini",
  vapi: "VAPI",
  elevenlabs: "ElevenLabs",
  deepgram: "Deepgram",
  twilio: "Twilio",
  outscraper: "Outscraper",
  "z-api": "Z-API",
  wafly: "Wafly",
  meta: "Meta (WhatsApp oficial)",
  // só fatura (infraestrutura; adendo oj)
  hostinger: "Hostinger (servidores)",
  backblaze: "Backblaze (arquivos)",
  asaas: "Asaas (taxas)",
  google: "Google",
  outro: "Outro",
};
export const providerLabel = (p: string) => PROVIDERS[p] ?? p;

/** Os últimos 12 meses, do corrente para trás (`AAAA-MM-01`). */
export function lastMonths(n = 12, from = new Date()): string[] {
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    const d = new Date(from.getFullYear(), from.getMonth() - i, 1);
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`);
  }
  return out;
}

const moneyFmt: Record<string, Intl.NumberFormat> = {};
/** Valor na moeda dele (`USD` → `US$ 1,50`). */
export function money(v: number | null | undefined, currency = "BRL"): string {
  if (v == null) return "—";
  moneyFmt[currency] ??= new Intl.NumberFormat("pt-BR", { style: "currency", currency });
  return moneyFmt[currency].format(v);
}

/** Texto de reais (`"1.500,00"`) → número; vazio → `null`; inválido → `undefined`. */
export function reais(text: string): number | null | undefined {
  const cents = parseMoneyCents(text);
  return cents == null ? cents : cents / 100;
}

export const CHARGE_STATUS_LABELS: Record<string, string> = {
  paid: "Pago",
  pending: "Pendente",
  overdue: "Vencido",
  refunded: "Estornado",
  chargeback: "Chargeback",
};
