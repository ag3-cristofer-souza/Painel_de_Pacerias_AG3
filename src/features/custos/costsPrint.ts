import type { ExchangeQuote, Report } from "./types";
import { escapeHtml } from "@/lib/escapeHtml";

export const costSourceLabels = {
  actual: "Informado no registro",
  estimated: "Estimado",
  unknown: "Origem não comprovada",
} as const;
export const brl = (value: number) =>
  value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// Provedores que o relatório lê (onda 7.0a, adendo my): os quatro de sempre e, quando houver registro no período,
// IA no Azure/Anthropic/Gemini, voz e dados.
const providerNames: Record<string, string> = {
  openai: "OpenAI",
  "z-api": "Z-API",
  meta: "Meta",
  wafly: "Wafly",
  "azure-openai": "Azure OpenAI",
  anthropic: "Anthropic",
  gemini: "Gemini",
  vapi: "VAPI",
  elevenlabs: "ElevenLabs",
  deepgram: "Deepgram",
  twilio: "Twilio",
  outscraper: "Outscraper",
};
const AI_PROVIDERS = ["openai", "azure-openai", "anthropic", "gemini"];
const VOICE_PROVIDERS = ["vapi", "elevenlabs", "deepgram", "twilio"];
const DATA_PROVIDERS = ["outscraper"];
export const providerName = (provider: string) => providerNames[provider] || provider;
export const isAiProvider = (provider: string) => AI_PROVIDERS.includes(provider);
export const isVoiceProvider = (provider: string) => VOICE_PROVIDERS.includes(provider);
export const isDataProvider = (provider: string) => DATA_PROVIDERS.includes(provider);
/** Cobrados por instância (mensalidade): a projeção é base × instâncias cadastradas. */
export const isInstanceProvider = (provider: string) =>
  provider === "z-api" || provider === "wafly";
export const providerKind = (provider: string) =>
  isAiProvider(provider)
    ? "Inteligência artificial"
    : isVoiceProvider(provider)
      ? "Voz"
      : isDataProvider(provider)
        ? "Dados"
        : "Mensageria";
/** Consumo na chave própria do cliente: aparece à parte e nunca entra no custo da AG3. */
export const clientPaidLabel = "Chave própria do cliente";
const date = (value: string) =>
  new Date(value).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });

export function clientCostsHtml(
  report: Report,
  companyId: string,
  quote?: ExchangeQuote,
  generatedAt = new Date()
) {
  if (
    companyId === "all" ||
    !report.by_company.length ||
    report.by_company.some((row) => row.company_id !== companyId)
  ) {
    throw new Error(
      "Selecione um único cliente e aguarde o relatório correspondente antes de gerar o PDF."
    );
  }
  const companyName = report.by_company[0]!.company_name || companyId;
  const conversion = quote && Number.isFinite(quote.rate) && quote.rate > 0 ? quote : undefined;
  const quantity = (value: number) => value.toLocaleString("pt-BR");
  const originalMoney = (value: number, currency: string) =>
    `${escapeHtml(currency)} ${escapeHtml(value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 6 }))}`;
  const totals = new Map<string, number>();
  for (const row of report.by_company)
    for (const amount of row.costs) {
      const value = amount.actual + amount.estimated + amount.unknown;
      if (value > 0) totals.set(amount.currency, (totals.get(amount.currency) || 0) + value);
    }
  const totalDisplay =
    [...totals]
      .map(
        ([currency, value]) =>
          `<div class="total-value">${currency === "USD" && conversion ? escapeHtml(brl(value * conversion.rate)) : originalMoney(value, currency)}</div><div class="total-original">${currency === "USD" && conversion ? originalMoney(value, currency) + " · conversão informativa" : "Moeda de origem"}</div>`
      )
      .join("") ||
    '<div class="total-value no-price">Custo indisponível</div><div class="total-original">Não há preço comprovado nos registros.</div>';
  const tokens = report.by_company
    .filter((row) => isAiProvider(row.provider))
    .reduce((sum, row) => sum + row.total_tokens, 0);
  const usageRecords = report.by_company.reduce((sum, row) => sum + row.usage_records, 0);
  const rows = report.by_company
    .map((row) => {
      const entries = row.costs.flatMap((amount) =>
        (Object.keys(costSourceLabels) as (keyof typeof costSourceLabels)[])
          .filter((source) => amount[source] > 0)
          .map((source) => ({ amount, source }))
      );
      const original = entries
        .map(
          ({ amount, source }) =>
            `<div class="money-entry"><strong>${originalMoney(amount[source], amount.currency)}</strong><span class="muted small">${costSourceLabels[source]}</span></div>`
        )
        .join("");
      const clientPaid = row.costs
        .filter((amount) => (amount.client_paid || 0) > 0)
        .map(
          (amount) =>
            `<div class="money-entry"><span class="muted">${originalMoney(amount.client_paid || 0, amount.currency)}</span><span class="muted small">${clientPaidLabel} · fora do subtotal</span></div>`
        )
        .join("");
      const converted = entries
        .map(
          ({ amount, source }) =>
            `<div class="money-entry"><strong>${amount.currency === "USD" && conversion ? escapeHtml(brl(amount[source] * conversion.rate)) : amount.currency === "BRL" ? escapeHtml(brl(amount[source])) : "—"}</strong><span class="muted small">${amount.currency === "USD" && conversion ? "Equivalente informativo" : amount.currency === "BRL" ? "Moeda de origem" : "Sem conversão"}</span></div>`
        )
        .join("");
      const projection = isInstanceProvider(row.provider) ? row.instance_projection : undefined;
      const calculation = projection
        ? `<div class="money-entry"><strong>Base: ${escapeHtml(brl(projection.unit_price))}</strong><span class="muted small">por instância · multiplicador: ${escapeHtml(quantity(projection.quantity))}</span><span class="small">${escapeHtml(brl(projection.unit_price))} × ${escapeHtml(quantity(projection.quantity))}</span></div>`
        : "";
      const projected = projection
        ? `<div class="money-entry"><strong>${escapeHtml(brl(projection.total))}</strong><span class="muted small">Projeção do cadastro atual</span></div>`
        : "";
      return `<tr><td><span class="provider-dot ${isAiProvider(row.provider) ? "blue" : "green"}"></span><strong>${escapeHtml(providerName(row.provider))}</strong><span class="muted small service-type">${providerKind(row.provider)}</span></td><td><strong>${isAiProvider(row.provider) ? escapeHtml(quantity(row.total_tokens)) + " tokens" : isInstanceProvider(row.provider) && row.registered_instances !== undefined ? `${escapeHtml(quantity(row.registered_instances))} instâncias<span class="muted small">Cadastro atual</span>` : isVoiceProvider(row.provider) || isDataProvider(row.provider) ? `${escapeHtml(quantity(row.usage_records))} usos` : `${escapeHtml(quantity(row.messages_in))} recebidas<br>${escapeHtml(quantity(row.messages_out))} de saída${row.messages_other ? `<br>${escapeHtml(quantity(row.messages_other))} outras` : ""}`}</strong><span class="muted small">${escapeHtml(quantity(row.usage_records))} registros de uso${row.unpriced_records ? `<br>${escapeHtml(quantity(row.unpriced_records))} sem preço` : ""}</span></td><td>${calculation}${original || (projection || clientPaid ? "" : '<span class="muted">Custo indisponível</span>')}${clientPaid}</td><td>${projected}${converted || (projection ? "" : '<span class="muted">—</span>')}</td></tr>`;
    })
    .join("");
  const hasProjection = report.by_company.some(
    (row) => isInstanceProvider(row.provider) && row.instance_projection
  );
  const validation = report.validation;
  const period = `${date(report.range.start)} a ${date(report.range.end)}`;
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Consumo - ${escapeHtml(companyName)}</title><style>
    @page { size: A4; margin: 15mm 16mm; } * { box-sizing:border-box; } html { -webkit-print-color-adjust:exact; print-color-adjust:exact; }
    body { margin:0; font:11px/1.55 Arial,sans-serif; color:#18273d; } .brandline { display:flex; align-items:center; justify-content:space-between; padding-bottom:12px; border-bottom:1px solid #e2e8f0; }
    .brand { font-size:23px; font-weight:800; letter-spacing:-1px; color:#2563eb; } .eyebrow { text-transform:uppercase; letter-spacing:1.6px; font-size:9px; color:#64748b; font-weight:600; }
    h1 { margin:16px 0 4px; font-size:29px; letter-spacing:-.8px; line-height:1.2; } h2 { font-size:14px; margin:0; } .subtitle { margin:0; color:#64748b; }
    .client { display:flex; justify-content:space-between; gap:20px; margin:16px 0 13px; } .client-name { font-size:17px; font-weight:700; line-height:1.4; margin-top:4px; overflow-wrap:anywhere; } .issued { text-align:right; min-width:130px; } .period { margin-top:7px; color:#64748b; font-size:10px; }
    .summary { display:flex; align-items:center; justify-content:space-between; gap:24px; background:#14243f; color:white; border-radius:12px; padding:16px 24px; break-inside:avoid; }
    .summary .eyebrow { color:#b8c9e4; } .total-value { font-size:34px; font-weight:700; letter-spacing:-.8px; line-height:1.2; margin:7px 0 3px; } .no-price { font-size:23px; } .total-original { font-size:10px; color:#b8c9e4; }
    .summary-metrics { border-left:1px solid #40516c; padding-left:24px; min-width:165px; } .metric + .metric { margin-top:12px; } .metric strong { display:block; font-size:17px; font-weight:600; } .metric span { color:#b8c9e4; font-size:10px; }
    .status { display:flex; align-items:flex-start; gap:10px; margin:10px 0 12px; padding:11px 13px; background:#fff9ed; border:1px solid #f2e4c8; border-radius:8px; color:#775315; font-size:10px; } .status-dot { width:6px; height:6px; border-radius:50%; background:#c48926; flex-shrink:0; margin-top:5px; }
    .section-title { display:flex; justify-content:space-between; align-items:center; margin:16px 0 10px; } .muted { color:#64748b; } .small { font-size:9px; display:block; margin-top:3px; font-weight:400; } .service-type { margin-left:12px; }
    table { width:100%; border-collapse:collapse; table-layout:fixed; } th { background:#f3f6fb; text-align:left; font-size:9px; font-weight:600; text-transform:uppercase; letter-spacing:.4px; color:#64748b; padding:10px; } td { padding:12px 10px; border-bottom:1px solid #e2e8f0; vertical-align:top; overflow-wrap:anywhere; } td:last-child,th:last-child { text-align:right; } tr { break-inside:avoid; } thead { display:table-header-group; } td strong { font-weight:600; } .money-entry + .money-entry { margin-top:10px; }
    .provider-dot { display:inline-block; width:5px; height:5px; margin:0 7px 2px 0; border-radius:50%; } .blue { background:#2563eb; } .green { background:#0d9488; }
    .exchange { margin-top:16px; padding:13px 15px; background:#f3f6fb; border-radius:8px; break-inside:avoid; } .exchange strong { font-size:11px; } .exchange p { margin:3px 0 0; color:#64748b; font-size:9px; }
    .method { display:grid; grid-template-columns:1fr 1fr; gap:14px 22px; margin-top:13px; color:#64748b; font-size:9px; line-height:1.6; } .method p { margin:0; } .method strong { display:block; color:#334155; margin-bottom:3px; font-size:10px; }
    .quality { margin-top:18px; display:grid; grid-template-columns:repeat(4,1fr); gap:10px; padding-top:14px; border-top:1px solid #e2e8f0; break-inside:avoid; } .quality strong { display:block; font-size:13px; } .quality span { font-size:8px; line-height:1.4; color:#64748b; display:block; margin-top:2px; }
    footer { margin-top:14px; padding-top:8px; border-top:1px solid #e2e8f0; display:flex; justify-content:space-between; gap:25px; font-size:8px; color:#64748b; } .page-note { max-width:440px; }
    </style></head><body>
    <div class="brandline"><div class="brand">AG3.AI</div><span class="eyebrow">Relatório de consumo · ${generatedAt.getFullYear()}</span></div>
    <h1>Demonstrativo de consumo</h1><p class="subtitle">Visão dos serviços utilizados e dos valores disponíveis no período.</p>
    <div class="client"><div><div class="eyebrow">Preparado para</div><div class="client-name">${escapeHtml(companyName)}</div><div class="period">Período: ${escapeHtml(period)}<br>Horários de Brasília · America/Sao_Paulo</div></div><div class="issued"><div class="eyebrow">Emitido em</div><div style="margin-top:6px">${escapeHtml(date(generatedAt.toISOString()))}</div></div></div>
    <div class="summary"><div><div class="eyebrow">Subtotal dos valores disponíveis</div>${totalDisplay}</div><div class="summary-metrics"><div class="metric"><strong>${escapeHtml(quantity(tokens))}</strong><span>tokens registrados</span></div><div class="metric"><strong>${escapeHtml(quantity(usageRecords))}</strong><span>registros de uso</span></div></div></div>
    <div class="status"><span class="status-dot"></span><div><strong>Valores não conciliados com as faturas dos provedores.</strong><br>Inclui valores estimados e informados no sistema. Custos indisponíveis${hasProjection ? " e projeções por instância" : ""} não entram no subtotal.</div></div>
    <div class="section-title"><h2>Consumo por serviço</h2><span class="eyebrow">Detalhamento</span></div>
    <table><colgroup><col style="width:22%"><col style="width:27%"><col style="width:27%"><col style="width:24%"></colgroup><thead><tr><th>Provedor</th><th>Consumo registrado</th><th>Valor de origem</th><th>Valor em reais</th></tr></thead><tbody>${rows}</tbody></table>
    ${hasProjection ? `<p class="muted" style="font-size:9px;margin:8px 0">Z-API e Wafly: base × instâncias cadastradas${report.inventory_as_of ? ` em ${escapeHtml(date(report.inventory_as_of))}` : ""}. Projeção independente do período, sem confirmação de assinaturas ativas ou ajuste por dias; desconectadas podem estar cobradas ou canceladas.</p>` : ""}
    <div class="exchange"><strong>${conversion ? `Câmbio de referência · USD 1 = BRL ${escapeHtml(conversion.rate.toLocaleString("pt-BR", { maximumFractionDigits: 6 }))}` : "Cotação indisponível · valores mantidos na moeda original"}</strong><p>${conversion ? `${escapeHtml(conversion.source)} · ${escapeHtml(date(conversion.quoted_at))}. ` : ""}Conversão informativa aplicada ao total, sem IOF, spread ou encargos. Não representa o câmbio histórico por operação ou o valor efetivamente pago.</p></div>
    <div class="section-title"><h2>Sobre este demonstrativo</h2></div><div class="method"><p><strong>Origem dos valores</strong>Estimativas OpenAI podem variar por cache, preços e modalidade do serviço. “Informado no registro” não comprova conferência com o provedor.</p><p><strong>Cobertura do consumo</strong>Ausência de preço não significa gratuidade. Mensagens incluem falhas e ecos e não equivalem a mensagens faturáveis. Registros sem provedor não são atribuídos.</p></div>
    ${
      validation
        ? `<div class="quality">${[
            [validation.messages_without_provider, "Mensagens sem provedor"],
            [validation.token_mismatch_records, "Divergências de tokens"],
            [validation.unreferenced_records, "Registros OpenAI sem rastreio"],
            [validation.zero_cost_records, "Registros zerados sem preço"],
          ]
            .map(
              ([value, label]) =>
                `<div><strong>${escapeHtml(quantity(Number(value)))}</strong><span>${escapeHtml(label)}</span></div>`
            )
            .join("")}</div>`
        : ""
    }
    <footer><span class="page-note">Documento informativo, limitado aos registros disponíveis na emissão. Não é uma fatura ou comprovante de pagamento.</span><span>AG3.AI · Consumo e custos</span></footer></body></html>`;
}

export function printClientCosts(report: Report, companyId: string, quote?: ExchangeQuote) {
  const html = clientCostsHtml(report, companyId, quote);
  const popup = window.open("", "_blank", "width=1000,height=800");
  if (!popup) throw new Error("Permita a abertura da janela de impressão para salvar o PDF.");
  popup.opener = null;
  popup.document.open();
  popup.document.write(html);
  popup.document.close();
  popup.focus();
  // Documento autocontido, sem fontes/imagens externas para carregar.
  popup.print();
}
