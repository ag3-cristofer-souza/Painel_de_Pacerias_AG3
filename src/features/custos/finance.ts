/** Formatos do Financeiro → Margem e Histórico (adendo oh). */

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
