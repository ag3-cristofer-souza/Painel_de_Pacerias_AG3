import type { AsaasCharges, FinanceHistory, Margin, ProviderInvoices } from "@/api/costs";
import { escapeHtml } from "@/lib/escapeHtml";
import { formatMonth } from "@/lib/format";
import { brl, CHARGE_STATUS_LABELS, money, providerLabel } from "./finance";

/**
 * Financeiro → Fechamento (adendo oj; Parte 4 do plano do Financeiro, F7): o fechamento gerencial do mês em CSV e PDF e o
 * demonstrativo do cliente mês a mês em PDF. Montados aqui, a partir da margem, das faturas, das cobranças e do histórico:
 * o backend não gera arquivo. Todo texto de fora (nome de cliente, parceiro) passa por `escapeHtml` / `csvCell`.
 */

// Aspas e prefixo impedem fórmulas em nomes de clientes ao abrir no Excel (como em `costsCsv`).
const csvCell = (value: unknown) =>
  `"${String(value ?? "")
    .replace(/^[=+@\-\t\r]/, "'$&")
    .replace(/"/g, '""')}"`;
const toCsv = (rows: unknown[][]) =>
  "﻿" + rows.map((row) => row.map(csvCell).join(";")).join("\r\n");
/** Número para planilha em português: vírgula decimal, sem milhar. Vazio quando não há. */
const num = (v: number | null | undefined) => (v == null ? "" : v.toFixed(2).replace(".", ","));

export type ProviderLine = {
  provider: string;
  /** Custo estimado em reais do fechamento (clientes + agentes do sistema). */
  estimated: number | null;
  /** Faturado por moeda, das faturas lançadas. */
  invoiced: Record<string, number>;
};

/** Custo por provedor do mês: o estimado em reais e o faturado por moeda. */
export function providerLines(margin: Margin, invoices?: ProviderInvoices): ProviderLine[] {
  const map = new Map<string, ProviderLine>();
  const line = (provider: string) => {
    let l = map.get(provider);
    if (!l) map.set(provider, (l = { provider, estimated: null, invoiced: {} }));
    return l;
  };
  for (const row of [...margin.rows, ...(margin.system ? [margin.system] : [])])
    for (const p of row.by_provider)
      if (p.value != null) {
        const l = line(p.provider);
        l.estimated = (l.estimated ?? 0) + p.value;
      }
  for (const inv of invoices?.rows ?? []) {
    const l = line(inv.provider);
    l.invoiced[inv.currency] = (l.invoiced[inv.currency] ?? 0) + inv.amount;
  }
  return [...map.values()].sort(
    (a, b) => (b.estimated ?? 0) - (a.estimated ?? 0) || a.provider.localeCompare(b.provider)
  );
}

export const invoicedText = (invoiced: Record<string, number>) =>
  Object.entries(invoiced)
    .map(([currency, v]) => money(v, currency))
    .join(" + ") || "—";

const partnerText = (row: { direct: boolean; partner: string }) =>
  row.direct ? "Direto" : row.partner || "Parceiro";

/** CSV do fechamento gerencial: indicadores, cobranças do Asaas, custo por provedor e a margem por cliente. */
export function gerencialCsv(margin: Margin, invoices?: ProviderInvoices, charges?: AsaasCharges) {
  const t = margin.totals;
  const rows: unknown[][] = [
    ["Fechamento gerencial", formatMonth(margin.month), margin.closed ? "fechado" : "em andamento"],
    [],
    ["Indicador", "Valor"],
    ["Receita cobrada (R$)", num(t.revenue_billed)],
    ["Receita recebida (R$)", num(t.revenue_paid)],
    ["Receita vencida (R$)", num(t.revenue_overdue)],
    ["Custo dos provedores (R$)", num(t.cost)],
    ["Margem (R$)", num(t.margin)],
    ["Clientes", t.clients],
    ["Clientes cobrados", t.billed_clients],
    ["Clientes no prejuízo", t.losing],
    ["Cotação USD/BRL", margin.usd_brl == null ? "" : String(margin.usd_brl).replace(".", ",")],
  ];
  if (t.incomplete)
    rows.push(["Aviso", "Parte do custo ficou sem cotação do dólar e está fora do total."]);
  if (charges) {
    rows.push([], ["Cobranças do Asaas", "Quantidade", "Valor (R$)"]);
    for (const s of charges.totals)
      rows.push([CHARGE_STATUS_LABELS[s.status] ?? s.status, s.count, num(s.amount)]);
  }
  rows.push(
    [],
    ["Provedor", "Custo estimado (R$)", "Faturado em reais", "Faturado em dólar"],
    ...providerLines(margin, invoices).map((l) => [
      providerLabel(l.provider),
      num(l.estimated),
      num(l.invoiced.BRL),
      num(l.invoiced.USD),
    ]),
    [],
    [
      "Cliente",
      "Parceiro",
      "Plano",
      "Receita cobrada (R$)",
      "Recebida (R$)",
      "Vencida (R$)",
      "Custo (R$)",
      "Margem (R$)",
      "Margem %",
    ],
    ...[...margin.rows, ...(margin.system ? [margin.system] : [])].map((r) => [
      r.name,
      r.company_id ? partnerText(r) : "",
      r.plan_key,
      num(r.revenue_billed),
      num(r.revenue_paid),
      num(r.revenue_overdue),
      num(r.cost),
      num(r.margin),
      r.margin_pct == null ? "" : String(r.margin_pct).replace(".", ","),
    ])
  );
  return toCsv(rows);
}

const STYLE = `
  *{box-sizing:border-box} body{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;color:#1b1b1b;margin:32px;font-size:12px}
  h1{font-size:20px;margin:0 0 4px} h2{font-size:14px;margin:24px 0 8px} .muted{color:#666}
  table{width:100%;border-collapse:collapse;margin-top:4px} th,td{padding:6px 8px;border-bottom:1px solid #e7e7e7;text-align:left;vertical-align:top}
  th{font-size:11px;color:#666;font-weight:600} td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}
  .neg{color:#b42318;font-weight:600} .tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:12px}
  .tile{border:1px solid #e7e7e7;border-radius:8px;padding:8px 10px} .tile b{display:block;font-size:16px;margin-top:2px}
  footer{margin-top:32px;font-size:10px;color:#666;display:flex;justify-content:space-between;gap:16px}
  @media print{body{margin:12mm}}`;

const signed = (v: number | null | undefined) =>
  v == null
    ? "—"
    : `<span class="${v < 0 ? "neg" : ""}">${escapeHtml(brl(v))}${v < 0 ? " (prejuízo)" : ""}</span>`;
const page = (title: string, body: string, generatedAt: Date) =>
  `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>${STYLE}</style></head><body>${body}<footer><span>Documento interno de gestão, com os registros disponíveis na emissão (${escapeHtml(generatedAt.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }))}). Custo estimado pelo uso; o valor real é o da fatura do provedor.</span><span>AG3.AI · Financeiro</span></footer></body></html>`;

/** PDF (página para imprimir) do fechamento gerencial do mês. */
export function gerencialHtml(
  margin: Margin,
  invoices?: ProviderInvoices,
  charges?: AsaasCharges,
  generatedAt = new Date()
) {
  const t = margin.totals;
  const tile = (label: string, value: string) =>
    `<div class="tile"><span class="muted">${escapeHtml(label)}</span><b>${value}</b></div>`;
  const providers = providerLines(margin, invoices)
    .map(
      (l) =>
        `<tr><td>${escapeHtml(providerLabel(l.provider))}</td><td class="n">${escapeHtml(brl(l.estimated))}</td><td class="n">${escapeHtml(invoicedText(l.invoiced))}</td></tr>`
    )
    .join("");
  const clients = [...margin.rows, ...(margin.system ? [margin.system] : [])]
    .map(
      (r) =>
        `<tr><td>${escapeHtml(r.name)}<div class="muted">${escapeHtml(r.company_id ? partnerText(r) : "custo sem cliente")}</div></td><td class="n">${escapeHtml(brl(r.revenue_billed))}</td><td class="n">${escapeHtml(brl(r.revenue_paid))}</td><td class="n">${escapeHtml(brl(r.cost))}</td><td class="n">${signed(r.margin)}</td></tr>`
    )
    .join("");
  const asaas = charges
    ? `<h2>Cobranças do Asaas no mês</h2><table><thead><tr><th>Situação</th><th class="n">Cobranças</th><th class="n">Valor</th></tr></thead><tbody>${charges.totals
        .map(
          (s) =>
            `<tr><td>${escapeHtml(CHARGE_STATUS_LABELS[s.status] ?? s.status)}</td><td class="n">${s.count}</td><td class="n">${escapeHtml(brl(s.amount))}</td></tr>`
        )
        .join("")}</tbody></table>`
    : "";
  const title = `Fechamento gerencial — ${formatMonth(margin.month)}`;
  return page(
    title,
    `<h1>${escapeHtml(title)}</h1>
    <p class="muted">${margin.closed ? "Mês fechado" : "Mês em andamento"}${margin.usd_brl ? ` · dólar a ${escapeHtml(brl(margin.usd_brl))}` : ""}${t.incomplete ? " · parte do custo sem cotação, fora do total" : ""}</p>
    <div class="tiles">${tile("Receita cobrada", escapeHtml(brl(t.revenue_billed)))}${tile("Recebida", escapeHtml(brl(t.revenue_paid)))}${tile("Custo dos provedores", escapeHtml(brl(t.cost)))}${tile("Margem", signed(t.margin))}</div>
    <p class="muted">${t.clients} clientes · ${t.billed_clients} cobrados · ${t.losing} no prejuízo · vencido ${escapeHtml(brl(t.revenue_overdue))}</p>
    ${asaas}
    <h2>Custo por provedor</h2><table><thead><tr><th>Provedor</th><th class="n">Estimado</th><th class="n">Faturado</th></tr></thead><tbody>${providers || '<tr><td colspan="3" class="muted">Sem custo no mês.</td></tr>'}</tbody></table>
    <h2>Margem por cliente</h2><table><thead><tr><th>Cliente</th><th class="n">Cobrado</th><th class="n">Recebido</th><th class="n">Custo</th><th class="n">Margem</th></tr></thead><tbody>${clients || '<tr><td colspan="5" class="muted">Sem clientes no fechamento.</td></tr>'}</tbody></table>`,
    generatedAt
  );
}

/** PDF (página para imprimir) do demonstrativo do cliente: receita, custo e margem mês a mês, e o custo por provedor. */
export function demonstrativoHtml(history: FinanceHistory, generatedAt = new Date()) {
  const months = history.months.filter((m) => m.has_data);
  if (!history.company_id || !months.length)
    throw new Error("Escolha um cliente com fechamento no período para gerar o demonstrativo.");
  const name = history.company_name || history.company_id;
  const sum = (k: "revenue_billed" | "revenue_paid" | "cost" | "margin") =>
    months.reduce((acc, m) => acc + m[k], 0);
  const byProvider = new Map<string, number>();
  for (const m of months)
    for (const p of m.by_provider)
      byProvider.set(p.provider, (byProvider.get(p.provider) ?? 0) + (p.value ?? 0));
  const rows = [...months]
    .reverse()
    .map(
      (m) =>
        `<tr><td>${escapeHtml(formatMonth(m.month))}</td><td class="n">${escapeHtml(brl(m.revenue_billed))}</td><td class="n">${escapeHtml(brl(m.revenue_paid))}</td><td class="n">${escapeHtml(brl(m.cost))}</td><td class="n">${signed(m.margin)}</td><td class="muted">${m.closed ? "fechado" : "em andamento"}${m.incomplete ? " · sem cotação em parte" : ""}</td></tr>`
    )
    .join("");
  const providers = [...byProvider]
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .map(
      ([p, v]) =>
        `<tr><td>${escapeHtml(providerLabel(p))}</td><td class="n">${escapeHtml(brl(v))}</td></tr>`
    )
    .join("");
  const first = months[0]!.month;
  const last = months[months.length - 1]!.month;
  const title = `Demonstrativo — ${name}`;
  return page(
    title,
    `<h1>${escapeHtml(title)}</h1>
    <p class="muted">${escapeHtml(formatMonth(first))} a ${escapeHtml(formatMonth(last))} · receita cobrada no Asaas, custo dos provedores e margem</p>
    <h2>Mês a mês</h2><table><thead><tr><th>Mês</th><th class="n">Cobrado</th><th class="n">Recebido</th><th class="n">Custo</th><th class="n">Margem</th><th>Situação</th></tr></thead>
    <tbody>${rows}<tr><td><b>Total</b></td><td class="n"><b>${escapeHtml(brl(sum("revenue_billed")))}</b></td><td class="n"><b>${escapeHtml(brl(sum("revenue_paid")))}</b></td><td class="n"><b>${escapeHtml(brl(sum("cost")))}</b></td><td class="n"><b>${signed(sum("margin"))}</b></td><td></td></tr></tbody></table>
    <h2>Custo por provedor no período</h2><table><thead><tr><th>Provedor</th><th class="n">Custo</th></tr></thead><tbody>${providers || '<tr><td colspan="2" class="muted">Sem custo no período.</td></tr>'}</tbody></table>`,
    generatedAt
  );
}

/** Abre a página numa janela e chama a impressão ("Salvar como PDF"). */
export function printHtml(html: string) {
  const popup = window.open("", "_blank", "width=1000,height=800");
  if (!popup) throw new Error("Permita a abertura da janela de impressão para salvar o PDF.");
  popup.opener = null;
  popup.document.open();
  popup.document.write(html);
  popup.document.close();
  popup.focus();
  popup.print();
}
