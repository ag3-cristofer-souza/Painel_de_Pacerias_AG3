import { ChevronDown, Scale } from "lucide-react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { costsApi, type CostsParams } from "@/api/costs";
import { Button } from "@/ui/button";
import { brl } from "./costsPrint";
import type { ExchangeQuote } from "./types";

/** Conciliação global com a fatura da OpenAI (adendo of; veio do app do cliente). Só consulta quando pedem. */
export function CostsReconciliation({
  params,
  quote,
}: {
  params: CostsParams;
  quote?: ExchangeQuote;
}) {
  const [requested, setRequested] = useState(false);
  const result = useQuery({
    queryKey: ["costs", "reconciliation", params],
    enabled: requested,
    retry: false,
    gcTime: 0,
    queryFn: () => costsApi.reconciliation(params),
  });
  const data = result.isError ? undefined : result.data;
  const value = (amount: number | null) =>
    amount == null
      ? "Indisponível"
      : `USD ${amount.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 6 })}${quote ? ` (≈ ${brl(amount * quote.rate)})` : ""}`;
  return (
    <section className="surface space-y-4 border border-border/60 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <span className="rounded-lg bg-blue-50 p-2 text-blue-600 dark:bg-blue-950">
            <Scale className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
              Conferência financeira
            </p>
            <h2 className="mt-0.5 font-semibold">Conciliação global com a OpenAI</h2>
          </div>
        </div>
        <Button
          variant="outline"
          disabled={result.isFetching}
          onClick={() => (requested ? void result.refetch() : setRequested(true))}
        >
          {result.isFetching ? "Consultando…" : "Comparar com o provedor"}
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        Compare a soma dos clientes e os custos sem atribuição com o total oficial do provedor.
      </p>
      {result.isError && (
        <p role="alert" className="text-sm text-destructive">
          {result.error.message}
        </p>
      )}
      <details className="group text-xs text-muted-foreground">
        <summary className="flex cursor-pointer list-none items-center gap-1.5">
          Critérios da comparação
          <ChevronDown className="h-3 w-3 transition-transform group-open:rotate-180" />
        </summary>
        <p className="mt-2 max-w-3xl leading-relaxed">
          Soma dos clientes + custos sem cliente = total interno. As duas fontes usam a mesma janela
          de dias completos UTC, que pode diferir do período local dos cartões. O dia atual é
          excluído. Não altera nem rateia os custos dos clientes.
        </p>
      </details>
      {data && (
        <>
          <p className="text-sm">
            Período UTC: {data.range.start.slice(0, 10)} até {data.range.end_exclusive.slice(0, 10)}{" "}
            (fim exclusivo)
          </p>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(
              [
                ["Soma dos clientes", data.attributed_cost],
                ["Sem cliente identificado", data.unassigned_cost],
                ["Total interno", data.internal_total],
                ["Total oficial OpenAI", data.official_total],
                ["Diferença: interno − oficial", data.difference],
              ] as const
            ).map(([label, amount]) => (
              <div
                key={label}
                className={`rounded-lg border p-4 ${label.startsWith("Diferença") ? "border-amber-200 bg-amber-50/50 dark:border-amber-900 dark:bg-amber-950/30" : "bg-muted/20"}`}
              >
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="mt-2 font-semibold tabular-nums">{value(amount)}</dd>
              </div>
            ))}
          </dl>
          <p className="text-sm">{data.message}</p>
          {data.difference_percent != null && (
            <p className="text-sm">
              Diferença:{" "}
              {data.difference_percent.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}% ·{" "}
              {data.within_one_percent
                ? "dentro da referência de 1%"
                : "acima da referência de 1%; investigar divergências"}
              .
            </p>
          )}
          <p className="text-sm text-muted-foreground">
            {data.unpriced_records} registros sem preço válido; {data.other_currency_records}{" "}
            registros em outras moedas fora da comparação
            {data.client_key_records
              ? `; ${data.client_key_records} registros na chave própria do cliente, também fora (a fatura é dele)`
              : ""}
            . Custos sem cliente, descontos de cache, outros projetos da organização, cobertura dos
            logs e atraso no faturamento podem explicar diferenças. Totais próximos não comprovam a
            atribuição por cliente.
          </p>
        </>
      )}
    </section>
  );
}
