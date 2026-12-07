import { isInstanceProvider, providerName } from "./costsPrint";
import type { ExchangeQuote, Report } from "./types";

/** CSV do relatório por cliente e provedor (adendo of; veio do app do cliente). */
// Aspas e prefixo impedem fórmulas em nomes de clientes ao abrir no Excel.
const csvCell = (value: unknown) =>
  `"${String(value ?? "")
    .replace(/^[=+@\-\t\r]/, "'$&")
    .replace(/"/g, '""')}"`;
export function costsCsv(report: Report, quote?: ExchangeQuote) {
  const rows: unknown[][] = [
    [
      "Início",
      "Fim",
      "Cliente ID",
      "Cliente",
      "Provedor",
      "Moeda",
      "Informado no registro (não conciliado)",
      "Estimado",
      "Sem confirmação",
      "Chave própria do cliente (fora do custo da AG3)",
      "Registros sem preço",
      "Registros na chave do cliente",
      "Tokens",
      "Mensagens recebidas registradas",
      "Mensagens de saída registradas",
      "Outras mensagens registradas",
      "Cotação USD/BRL",
      "Fonte câmbio",
      "Data câmbio",
      "Informado convertido BRL",
      "Estimado convertido BRL",
      "Origem não comprovada convertido BRL",
      "Base por instância BRL (Z-API/Wafly)",
      "Multiplicador: instâncias cadastradas",
      "Projeção por instância BRL (fora dos custos históricos)",
      "Cadastro consultado em",
      "Instâncias sem ID externo",
    ],
  ];
  for (const row of report.by_company) {
    for (const [index, amount] of (row.costs.length ? row.costs : [null]).entries()) {
      rows.push([
        report.range.start,
        report.range.end,
        row.company_id,
        row.company_name,
        providerName(row.provider),
        amount?.currency,
        amount?.actual,
        amount?.estimated,
        amount?.unknown,
        amount?.client_paid,
        row.unpriced_records,
        row.client_key_records,
        row.total_tokens,
        row.messages_in,
        row.messages_out,
        row.messages_other,
        amount?.currency === "USD" ? quote?.rate : undefined,
        amount?.currency === "USD" ? quote?.source : undefined,
        amount?.currency === "USD" ? quote?.quoted_at : undefined,
        ...(["actual", "estimated", "unknown"] as const).map((source) =>
          amount?.currency === "USD" && quote ? amount[source] * quote.rate : undefined
        ),
        index === 0 ? row.instance_projection?.unit_price : undefined,
        index === 0 && isInstanceProvider(row.provider) ? row.registered_instances : undefined,
        index === 0 ? row.instance_projection?.total : undefined,
        index === 0 && isInstanceProvider(row.provider) ? report.inventory_as_of : undefined,
        index === 0 && isInstanceProvider(row.provider)
          ? row.instances_without_external_id
          : undefined,
      ]);
    }
  }
  return "\uFEFF" + rows.map((row) => row.map(csvCell).join(";")).join("\r\n");
}
