/**
 * Escapa texto para inserir em HTML montado à mão (o demonstrativo em PDF do Financeiro). Nome de cliente é dado de fora:
 * sempre passa por aqui. Cópia de `SistemaAG3.ai-Frontend/src/lib/escapeHtml.ts`.
 */
export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
