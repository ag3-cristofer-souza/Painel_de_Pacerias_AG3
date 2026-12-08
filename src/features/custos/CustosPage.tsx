import { useQuery } from "@tanstack/react-query";
import { Info, Loader2, Receipt } from "lucide-react";
import { useState } from "react";
import { COST_PERIODS, costsApi, type CostPeriod } from "@/api/costs";
import { formatDateTime, formatInt } from "@/lib/format";
import { EmptyState, ErrorText } from "@/ui/feedback";
import { PageHeader } from "@/ui/page";
import { useSearchParams } from "react-router-dom";
import { Alertas } from "./Alertas";
import { Detalhes } from "./Detalhes";
import { Faturas } from "./Faturas";
import { Fechamento } from "./Fechamento";
import { Historico } from "./Historico";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./kit";
import { Margem } from "./Margem";
import { PorCliente } from "./PorCliente";

/**
 * Financeiro (adendo of; antes "Custos", onda 7, adendo mu) — custos de todos os clientes (plano de papéis D19 e A3): o que a AG3 gasta com os provedores (IA,
 * voz, WhatsApp oficial, dados), por categoria e por cliente. Em dólar, a moeda dos provedores, e em reais pelo câmbio
 * do dia. É estimativa: o valor real é o da cobrança.
 */

const select = "min-h-11 rounded-xl border border-input bg-background px-3 text-sm";

const CATEGORIES: { key: string; label: string }[] = [
  { key: "ai_llm", label: "IA" },
  { key: "voice", label: "Voz" },
  { key: "whatsapp", label: "WhatsApp" },
  { key: "data_enrichment", label: "Enriquecimento de dados" },
  { key: "other", label: "Outros" },
];

const usdFmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "USD" });
const brlFmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

const usd = (v: number) => usdFmt.format(v);
/** Reais pelo câmbio do dia; sem câmbio, `—`. */
const brl = (v: number, rate: number | null | undefined) => (rate ? brlFmt.format(v * rate) : "—");

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="surface space-y-1 p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Loading({ label }: { label: string }) {
  return (
    <div className="surface flex justify-center p-10" role="status">
      <Loader2 className="size-6 animate-spin text-primary" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

/** Aba Resumo: total por categoria e por cliente (onda 7, adendo mu). */
function Resumo() {
  const [period, setPeriod] = useState<CostPeriod>("30d");
  const summary = useQuery({
    queryKey: ["costs", "summary", period],
    queryFn: () => costsApi.summary(period),
  });
  const companies = useQuery({
    queryKey: ["costs", "by-company", period],
    queryFn: () => costsApi.byCompany(period),
  });
  const exchange = useQuery({
    queryKey: ["costs", "exchange-rate"],
    queryFn: () => costsApi.exchangeRate(),
  });
  const rate = exchange.data?.rate ?? null;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="space-y-1 text-sm">
          <span className="block text-muted-foreground">Período</span>
          <select
            className={select}
            value={period}
            onChange={(e) => setPeriod(e.target.value as CostPeriod)}
            aria-label="Período"
          >
            {COST_PERIODS.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p
        className="surface mb-6 flex items-start gap-2 p-4 text-sm text-muted-foreground"
        role="note"
      >
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>
          Valores estimados. O valor real será informado na cobrança.{" "}
          {rate
            ? `Em reais pelo câmbio de US$ 1 = ${brlFmt.format(rate)}${
                exchange.data?.quoted_at ? ` (${formatDateTime(exchange.data.quoted_at)})` : ""
              }.`
            : exchange.isPending
              ? ""
              : "Câmbio indisponível agora: os valores aparecem só em dólar."}
        </span>
      </p>

      {summary.isPending ? (
        <Loading label="Carregando custos" />
      ) : summary.isError ? (
        <ErrorText>{summary.error.message}</ErrorText>
      ) : (
        <section aria-label="Resumo" className="mb-8 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Tile
              label="Total"
              value={usd(summary.data.total_cost)}
              hint={rate ? brl(summary.data.total_cost, rate) : undefined}
            />
            <Tile label="Tokens de IA" value={formatInt(summary.data.total_tokens)} />
            <Tile label="Mensagens" value={formatInt(summary.data.total_messages)} />
            <Tile
              label="Ligações"
              value={formatInt(summary.data.total_calls)}
              hint={`${formatInt(Math.round(summary.data.total_minutes))} min`}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {CATEGORIES.map((c) => {
              const v = summary.data.by_category[c.key] ?? 0;
              return (
                <Tile
                  key={c.key}
                  label={c.label}
                  value={usd(v)}
                  hint={rate ? brl(v, rate) : undefined}
                />
              );
            })}
          </div>
          {(summary.data.client_paid_cost ?? 0) > 0 && (
            <p className="text-xs text-muted-foreground">
              Consumo na chave própria dos clientes: {usd(summary.data.client_paid_cost ?? 0)}
              {rate ? ` (${brl(summary.data.client_paid_cost ?? 0, rate)})` : ""} — fora do total:
              quem paga é o cliente.
            </p>
          )}
          {summary.data.unpriced_records > 0 && (
            <p className="text-xs text-muted-foreground">
              {formatInt(summary.data.unpriced_records)} registros sem preço ficaram fora do total.
            </p>
          )}
        </section>
      )}

      <h2 className="mb-3 text-lg font-semibold">Por cliente</h2>
      {companies.isPending ? (
        <Loading label="Carregando custos por cliente" />
      ) : companies.isError ? (
        <ErrorText>{companies.error.message}</ErrorText>
      ) : companies.data.length === 0 ? (
        <div className="surface">
          <EmptyState icon={Receipt} title="Nenhum custo no período">
            Os custos aparecem aqui conforme os clientes usam IA, voz e WhatsApp oficial.
          </EmptyState>
        </div>
      ) : (
        <div className="surface overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th className="p-3 font-medium">Cliente</th>
                <th className="p-3 text-right font-medium">Em dólar</th>
                <th className="p-3 text-right font-medium">Em reais (estimado)</th>
              </tr>
            </thead>
            <tbody>
              {companies.data.map((c) => (
                <tr key={c.company_id} className="border-t border-border">
                  <td className="p-3">
                    {c.company_id === "unknown" ? "Sem cliente" : (c.company_name ?? c.company_id)}
                  </td>
                  <td className="p-3 text-right tabular-nums">{usd(c.total_cost)}</td>
                  <td className="p-3 text-right tabular-nums">{brl(c.total_cost, rate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

const ABAS = [
  "resumo",
  "margem",
  "historico",
  "alertas",
  "faturas",
  "fechamento",
  "clientes",
  "detalhes",
];

export function CustosPage() {
  const [params] = useSearchParams();
  const aba = params.get("aba") ?? "";
  return (
    <>
      <PageHeader title="Financeiro">
        O que a AG3 gasta com os provedores (IA, voz, WhatsApp e dados), por cliente — diretos e dos
        parceiros —, a margem sobre o que foi cobrado no Asaas, o histórico mês a mês, os alertas de
        consumo, as faturas dos provedores, o fechamento do mês com as cobranças do Asaas, o
        demonstrativo de cada cliente e a conferência com a fatura da OpenAI. Só o admin global e o
        financeiro da AG3.
      </PageHeader>
      <Tabs defaultValue={ABAS.includes(aba) ? aba : "resumo"}>
        <TabsList>
          <TabsTrigger value="resumo">Resumo</TabsTrigger>
          <TabsTrigger value="margem">Margem</TabsTrigger>
          <TabsTrigger value="historico">Histórico</TabsTrigger>
          <TabsTrigger value="alertas">Alertas</TabsTrigger>
          <TabsTrigger value="faturas">Faturas</TabsTrigger>
          <TabsTrigger value="fechamento">Fechamento</TabsTrigger>
          <TabsTrigger value="clientes">Por cliente e provedor</TabsTrigger>
          <TabsTrigger value="detalhes">Fatura OpenAI e registros</TabsTrigger>
        </TabsList>
        <TabsContent value="resumo">
          <Resumo />
        </TabsContent>
        <TabsContent value="margem">
          <Margem />
        </TabsContent>
        <TabsContent value="historico">
          <Historico />
        </TabsContent>
        <TabsContent value="alertas">
          <Alertas />
        </TabsContent>
        <TabsContent value="faturas">
          <Faturas />
        </TabsContent>
        <TabsContent value="fechamento">
          <Fechamento />
        </TabsContent>
        <TabsContent value="clientes">
          <PorCliente />
        </TabsContent>
        <TabsContent value="detalhes">
          <Detalhes />
        </TabsContent>
      </Tabs>
    </>
  );
}
