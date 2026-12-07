import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Building2,
  ChevronDown,
  Database,
  Download,
  FileText,
  Info,
  MessageSquare,
  Phone,
  RefreshCw,
  SearchX,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { costsApi } from "@/api/costs";
import { Button } from "@/ui/button";
import { CostsReconciliation } from "./CostsReconciliation";
import {
  brl,
  clientPaidLabel,
  costSourceLabels,
  isAiProvider,
  isDataProvider,
  isInstanceProvider,
  isVoiceProvider,
  printClientCosts,
  providerKind,
  providerName,
} from "./costsPrint";
import { costsParams, useCostsCompanies } from "./fetch";
import { PeriodPicker, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./kit";
import { costsCsv } from "./costsCsv";
import type { CostRow, CostsRange, ExchangeQuote } from "./types";

/**
 * Financeiro → "Por cliente e provedor" (adendo of): a tela "Custos e consumo" que ficava no app do cliente
 * (`SistemaAG3.ai-Frontend/src/components/admin/InternalCostsReport.tsx`), agora só no Painel. Cards por provedor,
 * projeção por instância (Z-API/Wafly), câmbio ajustável, detalhamento, CSV, demonstrativo em PDF e a conciliação com a
 * OpenAI. Só o admin global e o financeiro da AG3 (o servidor confere).
 */

const labels = costSourceLabels;
const number = (value: number) => value.toLocaleString("pt-BR");
const money = (value: number, currency: string) =>
  `${currency} ${value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 6 })}`;

function Amounts({
  row,
  quote,
  prominent = false,
}: {
  row: CostRow;
  quote?: ExchangeQuote;
  prominent?: boolean;
}) {
  const hasPrice = row.costs.some(
    (amount) => amount.actual > 0 || amount.estimated > 0 || amount.unknown > 0
  );
  const projection = isInstanceProvider(row.provider) ? row.instance_projection : undefined;
  const clientPaid = row.costs.filter((amount) => (amount.client_paid || 0) > 0);
  const clientPaidNote = clientPaid.map((amount) => (
    <p key={`client-${amount.currency}`} className="text-xs text-muted-foreground">
      {clientPaidLabel}:{" "}
      {amount.currency === "USD" && quote
        ? `${brl((amount.client_paid || 0) * quote.rate)} (${money(amount.client_paid || 0, amount.currency)})`
        : money(amount.client_paid || 0, amount.currency)}{" "}
      · fora do custo da AG3
    </p>
  ));
  if (!hasPrice && !projection)
    return (
      <div
        className={
          prominent ? "py-2 text-lg font-medium text-slate-400" : "text-sm text-muted-foreground"
        }
      >
        {clientPaid.length ? "Sem custo para a AG3" : "Custo indisponível"}
        {clientPaidNote}
      </div>
    );
  return (
    <div className="space-y-3">
      {projection && (
        <div>
          <div
            className={`${prominent ? "text-3xl tracking-tight" : "text-base"} font-semibold tabular-nums text-slate-900 dark:text-slate-100`}
          >
            {brl(projection.total)}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Projeção do cadastro atual</p>
          <div className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-xs leading-relaxed text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100">
            <span className="block">Base: {brl(projection.unit_price)} por instância</span>
            <span className="block">
              Multiplicador: {number(projection.quantity)}{" "}
              {projection.quantity === 1 ? "instância" : "instâncias"}
            </span>
            <strong className="mt-1 block tabular-nums">
              {brl(projection.unit_price)} × {number(projection.quantity)} = {brl(projection.total)}
            </strong>
          </div>
        </div>
      )}
      {projection && hasPrice && (
        <p className="text-xs text-muted-foreground">Valores históricos registrados no período:</p>
      )}
      {row.costs.flatMap((amount) =>
        (Object.keys(labels) as (keyof typeof labels)[])
          .filter((source) => amount[source] > 0)
          .map((source) => {
            const converted = amount.currency === "USD" && quote;
            return (
              <div key={`${amount.currency}-${source}`}>
                <div
                  className={`${prominent ? "text-3xl tracking-tight" : "text-base"} font-semibold tabular-nums text-slate-900 dark:text-slate-100`}
                >
                  {converted
                    ? brl(amount[source] * quote.rate)
                    : money(amount[source], amount.currency)}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  {converted && <span>{money(amount[source], amount.currency)}</span>}
                  <span className="rounded-md bg-slate-100 px-1.5 py-0.5 dark:bg-slate-800">
                    {labels[source]}
                  </span>
                </div>
              </div>
            );
          })
      )}
      {clientPaidNote}
    </div>
  );
}

export function PorCliente() {
  const [manualRate, setManualRate] = useState("");
  const [pdfError, setPdfError] = useState("");
  const [range, setRange] = useState<CostsRange>({ period: "30d" });
  const [company, setCompany] = useState("all");
  const params = costsParams(range, company);
  const reportQuery = useQuery({
    queryKey: ["costs", "internal", params],
    queryFn: () => costsApi.internal(params),
    retry: false,
    gcTime: 0,
  });
  const companiesQuery = useCostsCompanies();
  const exchangeQuery = useQuery({
    queryKey: ["costs", "exchange-rate"],
    queryFn: () => costsApi.exchangeRate(),
    retry: false,
    staleTime: 3600000,
  });
  const quote = useMemo<ExchangeQuote | undefined>(() => {
    if (manualRate) {
      const rate = Number(manualRate.replace(",", "."));
      return Number.isFinite(rate) && rate > 0
        ? {
            rate,
            source: "Cotação informada pelo administrador",
            quoted_at: new Date().toISOString(),
          }
        : undefined;
    }
    const value = exchangeQuery.data;
    return value?.status === "available" &&
      value.rate &&
      Number.isFinite(value.rate) &&
      value.rate > 0
      ? {
          rate: value.rate,
          source: value.source,
          quoted_at: value.quoted_at ?? new Date().toISOString(),
        }
      : undefined;
  }, [manualRate, exchangeQuery.data]);
  const report = reportQuery.isError ? undefined : reportQuery.data;
  const companies = companiesQuery.data ?? [];
  const canPrint =
    !!report &&
    company !== "all" &&
    !reportQuery.isFetching &&
    report.by_company.length > 0 &&
    report.by_company.every((row) => row.company_id === company);
  const [downloadUrl, setDownloadUrl] = useState<string>();
  useEffect(() => {
    if (!report) {
      setDownloadUrl(undefined);
      return;
    }
    const url = URL.createObjectURL(
      new Blob([costsCsv(report, quote)], { type: "text/csv;charset=utf-8;" })
    );
    setDownloadUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [report, quote]);

  const hasRows = !!report?.by_company.length;
  const selectedName =
    company === "all"
      ? "Todos os clientes"
      : companies.find((item) => item.id === company)?.name || "Cliente selecionado";
  const unknownMessages = report?.validation?.messages_without_provider || 0;
  const providerIcon = (provider: string) =>
    isAiProvider(provider) ? (
      <Sparkles className="h-5 w-5" />
    ) : isVoiceProvider(provider) ? (
      <Phone className="h-5 w-5" />
    ) : isDataProvider(provider) ? (
      <Database className="h-5 w-5" />
    ) : (
      <MessageSquare className="h-5 w-5" />
    );
  const usage = (row: CostRow) =>
    isAiProvider(row.provider)
      ? `${number(row.total_tokens)} tokens registrados`
      : isInstanceProvider(row.provider) && row.registered_instances !== undefined
        ? `${number(row.registered_instances)} instâncias cadastradas`
        : isVoiceProvider(row.provider) || isDataProvider(row.provider)
          ? `${number(row.usage_records)} registros de uso`
          : `${number(row.messages_in + row.messages_out + row.messages_other)} mensagens registradas`;

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
        <p className="text-sm text-muted-foreground">
          O que cada provedor custou no período, por cliente, com o demonstrativo em PDF para
          enviar.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {report && downloadUrl && (
            <a
              href={downloadUrl}
              download="custos-por-cliente.csv"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-input bg-card px-4 text-sm font-semibold hover:bg-muted/60"
            >
              <Download className="size-4" aria-hidden="true" />
              Exportar CSV
            </a>
          )}
          <Button
            disabled={!canPrint}
            title={
              company === "all"
                ? "Selecione um cliente para gerar o PDF"
                : !hasRows
                  ? "Não há registros para gerar o demonstrativo"
                  : "Salvar demonstrativo do cliente em PDF"
            }
            onClick={() => {
              setPdfError("");
              try {
                if (report) printClientCosts(report, company, quote);
              } catch (error) {
                setPdfError(
                  error instanceof Error ? error.message : "Não foi possível gerar o PDF."
                );
              }
            }}
          >
            <FileText aria-hidden="true" />
            Gerar PDF
          </Button>
        </div>
      </header>

      <section
        aria-label="Filtros do relatório"
        className="flex flex-col justify-between gap-4 rounded-xl border bg-card p-4 shadow-sm lg:flex-row lg:items-center"
      >
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <div className="rounded-lg bg-blue-50 p-2.5 text-blue-600 dark:bg-blue-950">
            <Building2 className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <label
              htmlFor="costs-client"
              className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
            >
              Cliente
            </label>
            <select
              id="costs-client"
              aria-label="Cliente"
              className="max-w-full min-w-[200px] rounded-md bg-transparent pr-8 text-sm font-medium focus:outline-blue-500"
              value={company}
              onChange={(event) => {
                setCompany(event.target.value);
                setPdfError("");
              }}
            >
              <option value="all">Todos os clientes</option>
              {companies.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <PeriodPicker value={range} onChange={setRange} />
          <Button
            variant="ghost"
            size="sm"
            aria-label="Atualizar relatório"
            disabled={reportQuery.isFetching}
            onClick={() => void reportQuery.refetch()}
          >
            <RefreshCw className={`h-4 w-4 ${reportQuery.isFetching ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1.5 font-medium text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
          Valores ainda não conciliados
        </span>
        <details className="group relative max-w-full">
          <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-muted">
            <ArrowLeftRight className="h-3.5 w-3.5" />
            {quote
              ? `USD 1 = BRL ${quote.rate.toLocaleString("pt-BR", { maximumFractionDigits: 6 })}`
              : exchangeQuery.isPending
                ? "Consultando PTAX…"
                : "Câmbio indisponível"}
            <span className="text-muted-foreground">
              {quote &&
                new Date(quote.quoted_at).toLocaleDateString("pt-BR", {
                  timeZone: "America/Sao_Paulo",
                })}
            </span>
            <SlidersHorizontal className="ml-1 h-3.5 w-3.5" />
            <span>Ajustar câmbio</span>
          </summary>
          <div className="relative z-20 mt-2 w-[min(340px,80vw)] rounded-xl border bg-popover p-4 shadow-lg sm:absolute sm:right-0">
            <p className="mb-3 font-medium text-foreground">
              {quote?.source || "Informe uma cotação para converter"}
            </p>
            <label className="space-y-1.5">
              <span className="block">Cotação manual USD/BRL (opcional)</span>
              <input
                aria-label="Cotação manual USD/BRL"
                inputMode="decimal"
                placeholder="Ex.: 5,20"
                value={manualRate}
                onChange={(event) => setManualRate(event.target.value)}
                className="w-full rounded-lg border bg-background p-2 text-sm"
              />
            </label>
            {manualRate && !quote && (
              <p role="alert" className="mt-2 text-destructive">
                Informe uma cotação positiva válida.
              </p>
            )}
            <p className="mt-3 leading-relaxed">
              Conversão informativa, sem IOF, spread ou encargos. Apague o valor manual para usar a
              PTAX disponível.
            </p>
          </div>
        </details>
      </div>
      {pdfError && (
        <p role="alert" className="rounded-lg bg-destructive/5 p-3 text-sm text-destructive">
          {pdfError}
        </p>
      )}
      {companiesQuery.isError && (
        <p role="alert" className="text-sm text-destructive">
          Não foi possível carregar o filtro de clientes.{" "}
          <button className="underline" onClick={() => void companiesQuery.refetch()}>
            Tentar novamente
          </button>
        </p>
      )}
      {reportQuery.isPending && (
        <div role="status" className="grid gap-4 md:grid-cols-3">
          <span className="sr-only">Carregando relatório…</span>
          {[1, 2, 3].map((key) => (
            <div key={key} className="h-48 animate-pulse rounded-xl border bg-muted/50" />
          ))}
        </div>
      )}
      {reportQuery.isError && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/20 bg-destructive/5 p-6 text-sm text-destructive"
        >
          {reportQuery.error.message}
        </div>
      )}
      {report && (
        <>
          {hasRows ? (
            <>
              <div className="grid gap-4 md:grid-cols-3">
                {report.providers.map((row) => (
                  <article
                    key={row.provider}
                    className={`flex flex-col rounded-xl border bg-card p-6 shadow-sm ${row.provider === "openai" ? "border-blue-200 dark:border-blue-900" : ""}`}
                  >
                    <div className="mb-6 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span
                          className={`rounded-lg p-2 ${row.provider === "openai" ? "bg-blue-50 text-blue-600 dark:bg-blue-950" : "bg-slate-100 text-slate-500 dark:bg-slate-800"}`}
                        >
                          {providerIcon(row.provider)}
                        </span>
                        <h2 className="font-semibold">{providerName(row.provider)}</h2>
                      </div>
                      <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
                        {providerKind(row.provider)}
                      </span>
                    </div>
                    <div className="flex-1">
                      <Amounts row={row} quote={quote} prominent />
                    </div>
                    <div className="mt-6 border-t pt-4">
                      <p className="text-sm text-muted-foreground">{usage(row)}</p>
                      {isInstanceProvider(row.provider) &&
                        row.registered_instances !== undefined && (
                          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                            Cadastro atual, sem confirmação de assinaturas ativas. O período
                            selecionado não altera esta projeção.
                            {!!row.instances_without_external_id &&
                              ` ${number(row.instances_without_external_id)} cadastros sem ID externo não entram no cálculo.`}
                          </p>
                        )}
                      {!!row.unpriced_records && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {number(row.unpriced_records)} registros de uso sem preço válido
                        </p>
                      )}
                    </div>
                  </article>
                ))}
              </div>
              <section className="overflow-hidden rounded-xl border bg-card shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b px-6 py-5">
                  <div>
                    <h2 className="font-semibold">Detalhamento do consumo</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {selectedName} · valores na moeda de origem e equivalentes em reais
                    </p>
                  </div>
                  <span className="rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">
                    {report.by_company.length}{" "}
                    {report.by_company.length === 1 ? "registro agrupado" : "registros agrupados"}
                  </span>
                </div>
                <Table>
                  <TableHeader className="bg-muted/30">
                    <TableRow>
                      <TableHead className="pl-6">Cliente</TableHead>
                      <TableHead>Provedor</TableHead>
                      <TableHead>Valores e memória de cálculo</TableHead>
                      <TableHead>Consumo</TableHead>
                      <TableHead className="pr-6 text-right">Uso sem preço</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {report.by_company.map((row) => (
                      <TableRow
                        key={`${row.company_id}-${row.provider}`}
                        className="hover:bg-muted/20"
                      >
                        <TableCell className="py-5 pl-6 font-medium">{row.company_name}</TableCell>
                        <TableCell>
                          <span className="inline-flex items-center gap-2 text-sm">
                            <span
                              className={`h-2 w-2 rounded-full ${row.provider === "openai" ? "bg-blue-500" : row.provider === "meta" ? "bg-indigo-400" : "bg-emerald-500"}`}
                            />
                            {providerName(row.provider)}
                          </span>
                        </TableCell>
                        <TableCell className="py-5">
                          <Amounts row={row} quote={quote} />
                        </TableCell>
                        <TableCell>
                          {isAiProvider(row.provider) ? (
                            <>
                              <span className="font-medium tabular-nums">
                                {number(row.total_tokens)}
                              </span>
                              <span className="ml-1 text-xs text-muted-foreground">tokens</span>
                            </>
                          ) : isVoiceProvider(row.provider) || isDataProvider(row.provider) ? (
                            <span className="text-sm">{number(row.usage_records)} registros</span>
                          ) : isInstanceProvider(row.provider) &&
                            row.registered_instances !== undefined ? (
                            <div className="text-sm">
                              <span className="font-medium tabular-nums">
                                {number(row.registered_instances)} instâncias
                              </span>
                              <span className="mt-1 block text-xs text-muted-foreground">
                                Cadastro atual ·{" "}
                                {number(row.messages_in + row.messages_out + row.messages_other)}{" "}
                                mensagens no período
                              </span>
                            </div>
                          ) : (
                            <div className="space-y-1 text-sm">
                              <span className="flex items-center gap-1.5">
                                <ArrowDownLeft className="h-3.5 w-3.5 text-muted-foreground" />
                                {number(row.messages_in)} recebidas
                              </span>
                              <span className="flex items-center gap-1.5">
                                <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground" />
                                {number(row.messages_out)} de saída
                              </span>
                              {!!row.messages_other && (
                                <span className="text-xs text-muted-foreground">
                                  {number(row.messages_other)} sem direção
                                </span>
                              )}
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="pr-6 text-right">
                          <span
                            className={`text-sm tabular-nums ${row.unpriced_records ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground"}`}
                          >
                            {number(row.unpriced_records)} / {number(row.usage_records)}
                          </span>
                          <span className="block text-[11px] text-muted-foreground">
                            registros de uso
                          </span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </section>
            </>
          ) : (
            <section className="flex flex-col items-center rounded-2xl border bg-card px-6 py-14 text-center shadow-sm">
              <span className="mb-5 rounded-2xl bg-blue-50 p-4 text-blue-500 dark:bg-blue-950">
                <SearchX className="h-8 w-8" />
              </span>
              <h2 className="text-xl font-semibold tracking-tight">
                Nenhum custo identificado neste período
              </h2>
              <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted-foreground">
                {unknownMessages
                  ? `Existem ${number(unknownMessages)} mensagens sem provedor identificado. Não há dados suficientes para atribuir custos aos serviços deste cliente.`
                  : "Ainda não há registros de consumo para os filtros selecionados. Consulte outro período ou selecione um cliente com atividade."}
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                <Button variant="outline" onClick={() => setRange({ period: "90d" })}>
                  Consultar últimos 90 dias
                </Button>
                {company !== "all" && (
                  <Button variant="ghost" onClick={() => setCompany("all")}>
                    Ver todos os clientes
                  </Button>
                )}
              </div>
              <p className="mt-5 text-xs text-muted-foreground">
                O PDF fica disponível quando há consumo identificado para um cliente.
              </p>
            </section>
          )}

          <details className="group rounded-xl border bg-card">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4">
              <span className="flex items-center gap-3">
                <Info className="h-4 w-4 text-muted-foreground" />
                <span>
                  <span className="block text-sm font-medium">Origem e qualidade dos dados</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    Entenda estimativas, valores ausentes e critérios do relatório.
                  </span>
                </span>
              </span>
              <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" />
            </summary>
            <div className="space-y-5 border-t px-5 py-5 text-sm">
              {report.validation && (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    [report.validation.messages_without_provider, "Mensagens sem provedor"],
                    [report.validation.zero_cost_records, "Registros zerados"],
                    [report.validation.token_mismatch_records, "Divergências de tokens"],
                    [report.validation.unreferenced_records, "Registros OpenAI sem ID"],
                  ].map(([value, label]) => (
                    <div key={String(label)} className="rounded-lg bg-muted/40 p-4">
                      <span className="block text-xl font-semibold tabular-nums">
                        {number(Number(value))}
                      </span>
                      <span className="text-xs text-muted-foreground">{label}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="grid gap-5 leading-relaxed text-muted-foreground md:grid-cols-2">
                <p>
                  <strong className="font-medium text-foreground">OpenAI.</strong> Estimativas e
                  valores registrados no sistema. “Informado no registro” não comprova cobrança
                  conferida. A fatura oficial está disponível em “Detalhes e faturamento”.
                </p>
                <p>
                  <strong className="font-medium text-foreground">Z-API e Wafly.</strong> Valor base
                  por instância × quantidade de IDs distintos cadastrados por cliente. Projeção
                  separada dos custos históricos, sem ajuste por dias ou confirmação de assinaturas
                  ativas. Instâncias desconectadas podem continuar cobradas ou estar canceladas.
                  {report.inventory_as_of &&
                    ` Cadastro consultado em ${new Date(report.inventory_as_of).toLocaleString("pt-BR")}.`}{" "}
                  <strong className="font-medium text-foreground">Meta.</strong> Custos somente
                  quando registrados; ausência de preço não significa gratuidade.
                </p>
                <p>
                  <strong className="font-medium text-foreground">Chave própria.</strong> O consumo
                  de quem usa a própria chave de IA aparece à parte e não entra no custo da AG3.{" "}
                  <strong className="font-medium text-foreground">Cobertura.</strong> Mensagens
                  incluem falhas e ecos; não equivalem a mensagens faturáveis. Registros antigos sem
                  provedor não são atribuídos. A soma dos registros não comprova cobertura integral.
                </p>
                <p>
                  <strong className="font-medium text-foreground">Demonstrativo.</strong> Selecione
                  um cliente, gere o PDF e escolha “Salvar como PDF” na impressão. Valores em moedas
                  diferentes permanecem separados. A conversão usa a cotação exibida, sem encargos.
                </p>
              </div>
            </div>
          </details>
        </>
      )}
      {company === "all" && <CostsReconciliation params={costsParams(range)} quote={quote} />}
      <p className="pb-2 text-center text-xs text-muted-foreground">
        Uso interno da AG3 · Estimativas não representam uma fatura ou comprovante de pagamento.
      </p>
    </div>
  );
}
