/**
 * O que o alerta guarda além do título (`detail`, montado em `apps/partners/services/alerts.py` do backend). O título já
 * diz o problema e o que fazer; aqui ficam as linhas que ajudam quem atende o cliente: o motivo técnico do fornecedor,
 * quantas vezes repetiu, os problemas que a Meta listou. Tipo sem linha conhecida não mostra "Ver detalhes".
 */
export interface DetailLine {
  label: string;
  value: string;
}

type Dict = Record<string, unknown>;

const text = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() ? value.trim() : undefined;

const count = (value: unknown): string | undefined =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? String(value) : undefined;

function lines(pairs: [string, string | undefined][]): DetailLine[] {
  return pairs
    .filter((p): p is [string, string] => Boolean(p[1]))
    .map(([label, value]) => ({ label, value }));
}

export function alertDetails(kind: string, detail: Dict | undefined): DetailLine[] {
  const d = detail ?? {};
  switch (kind) {
    case "account_issue":
      return lines([
        ["Ocorrências", count(d.ocorrencias)],
        ["Motivo técnico", text(d.motivo)],
      ]);
    case "meta_restricted": {
      const problemas = Array.isArray(d.problemas) ? d.problemas.map(text).filter(Boolean) : [];
      return lines([["Problemas na Meta", problemas.length ? problemas.join(" · ") : undefined]]);
    }
    case "ai_stopped":
      return lines([["O que aconteceu", text(d.explicacao)]]);
    default:
      return [];
  }
}
