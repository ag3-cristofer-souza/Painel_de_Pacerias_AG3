import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, ExternalLink, FileText, Loader2, Printer } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { costsApi, type AsaasCharges, type Margin } from "@/api/costs";
import { formatDate, formatMonth } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { EmptyState, ErrorText } from "@/ui/feedback";
import {
  gerencialCsv,
  gerencialHtml,
  demonstrativoHtml,
  invoicedText,
  printHtml,
  providerLines,
} from "./gerencial";
import { useCostsCompanies } from "./fetch";
import { brl, CHARGE_STATUS_LABELS, lastMonths, providerLabel } from "./finance";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./kit";

/**
 * Financeiro → Fechamento (adendo oj; Parte 4 do plano do Financeiro, F7): o fechamento gerencial do mês (receita, custo
 * por provedor com o faturado ao lado, margem), em CSV e PDF; as cobranças emitidas no Asaas no mês, ao lado do custo; e
 * o demonstrativo de um cliente mês a mês, em PDF.
 */

const select = "min-h-9 rounded-lg border border-input bg-background px-2 text-sm";
const TONE = {
  paid: "success",
  pending: "neutral",
  overdue: "danger",
  refunded: "warning",
  chargeback: "danger",
} as const;

function Tile({
  label,
  value,
  hint,
  danger,
}: {
  label: string;
  value: string;
  hint?: string;
  danger?: boolean;
}) {
  return (
    <div className="surface space-y-1 p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("text-xl font-semibold tabular-nums", danger && "text-destructive")}>
        {value}
      </p>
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

function Gerencial({ margin, month }: { margin: Margin; month: string }) {
  const invoices = useQuery({
    queryKey: ["costs", "invoices", month],
    queryFn: () => costsApi.invoices(month),
  });
  const charges = useQuery({
    queryKey: ["costs", "charges", month],
    queryFn: () => costsApi.charges(month),
  });
  const [erro, setErro] = useState("");
  const [csvUrl, setCsvUrl] = useState<string>();
  const ready = !invoices.isLoading && !charges.isLoading;
  useEffect(() => {
    if (!ready) return;
    const url = URL.createObjectURL(
      new Blob([gerencialCsv(margin, invoices.data, charges.data)], {
        type: "text/csv;charset=utf-8;",
      })
    );
    setCsvUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [ready, margin, invoices.data, charges.data]);
  const t = margin.totals;
  const lines = providerLines(margin, invoices.data);

  function pdf() {
    try {
      setErro("");
      printHtml(gerencialHtml(margin, invoices.data, charges.data));
    } catch (e) {
      setErro((e as Error).message);
    }
  }

  return (
    <section aria-label="Fechamento gerencial" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-base font-semibold">
          Fechamento gerencial de {formatMonth(margin.month)}
          <span className="ml-2 text-xs font-normal text-muted-foreground">
            {margin.closed ? "fechado" : "em andamento"}
          </span>
        </h3>
        <div className="flex gap-2">
          {csvUrl ? (
            <a
              href={csvUrl}
              download={`fechamento-${month.slice(0, 7)}.csv`}
              className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-input bg-card px-3 text-xs font-semibold hover:bg-muted/60"
            >
              <Download className="size-4" aria-hidden="true" />
              Baixar CSV
            </a>
          ) : (
            <Button size="sm" variant="outline" disabled>
              <Download aria-hidden="true" />
              Baixar CSV
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={pdf} disabled={!ready}>
            <Printer aria-hidden="true" />
            Gerar PDF
          </Button>
        </div>
      </div>
      {erro && <ErrorText>{erro}</ErrorText>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile
          label="Receita cobrada"
          value={brl(t.revenue_billed)}
          hint={`recebida ${brl(t.revenue_paid)}`}
        />
        <Tile label="Vencida" value={brl(t.revenue_overdue)} />
        <Tile
          label="Custo dos provedores"
          value={brl(t.cost)}
          hint={t.incomplete ? "parte sem cotação, fora do total" : undefined}
        />
        <Tile
          label="Margem"
          value={brl(t.margin)}
          hint={`${t.billed_clients} clientes cobrados · ${t.losing} no prejuízo`}
          danger={t.margin < 0}
        />
      </div>
      <div className="surface p-4">
        <p className="mb-2 text-sm font-medium">Custo por provedor</p>
        {lines.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Provedor</TableHead>
                <TableHead className="text-right">Estimado (R$)</TableHead>
                <TableHead className="text-right">Faturado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lines.map((l) => (
                <TableRow key={l.provider}>
                  <TableCell className="font-medium">{providerLabel(l.provider)}</TableCell>
                  <TableCell className="text-right tabular-nums">{brl(l.estimated)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {invoicedText(l.invoiced)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <p className="text-sm text-muted-foreground">Sem custo no mês.</p>
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          As faturas se lançam na aba Faturas. A margem por cliente está na aba Margem e vai no CSV
          e no PDF.
        </p>
      </div>
    </section>
  );
}

function Cobrancas({ data }: { data: AsaasCharges }) {
  const totals = new Map(data.totals.map((t) => [t.status, t]));
  return (
    <section aria-label="Cobranças do Asaas" className="space-y-3">
      <h3 className="text-base font-semibold">Cobranças do Asaas no mês</h3>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(["paid", "pending", "overdue"] as const).map((s) => (
          <Tile
            key={s}
            label={CHARGE_STATUS_LABELS[s]!}
            value={brl(totals.get(s)?.amount ?? 0)}
            hint={`${totals.get(s)?.count ?? 0} cobrança(s)`}
            danger={s === "overdue" && (totals.get(s)?.amount ?? 0) > 0}
          />
        ))}
        <Tile
          label="Custo do mês"
          value={brl(data.cost)}
          hint={
            data.cost_incomplete ? "parte sem cotação, fora do total" : "dos provedores, estimado"
          }
        />
      </div>
      {(["refunded", "chargeback"] as const).some((s) => (totals.get(s)?.count ?? 0) > 0) && (
        <p className="text-xs text-muted-foreground">
          {(["refunded", "chargeback"] as const)
            .filter((s) => (totals.get(s)?.count ?? 0) > 0)
            .map(
              (s) =>
                `${CHARGE_STATUS_LABELS[s]}: ${brl(totals.get(s)!.amount)} (${totals.get(s)!.count})`
            )
            .join(" · ")}
        </p>
      )}
      {data.rows.length ? (
        <div className="surface p-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Vencimento</TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead>Descrição</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead className="text-right">Valor</TableHead>
                <TableHead className="w-0" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="tabular-nums">
                    {r.due_date ? formatDate(r.due_date) : "—"}
                  </TableCell>
                  <TableCell>
                    <span className="font-medium">{r.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {r.direct ? "Direto" : r.partner}
                    </span>
                  </TableCell>
                  <TableCell className="text-sm">{r.description}</TableCell>
                  <TableCell>
                    <Badge tone={TONE[r.status]}>{CHARGE_STATUS_LABELS[r.status]}</Badge>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{brl(r.amount)}</TableCell>
                  <TableCell>
                    {r.invoice_url && (
                      <a
                        href={r.invoice_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Abrir a cobrança de ${r.name} no Asaas`}
                        className="text-primary"
                      >
                        <ExternalLink className="size-4" aria-hidden="true" />
                      </a>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <div className="surface">
          <EmptyState icon={FileText} title="Nenhuma cobrança do Asaas neste mês">
            Aparecem aqui as cobranças com vencimento no mês, em qualquer situação.
          </EmptyState>
        </div>
      )}
    </section>
  );
}

function Demonstrativo() {
  const qc = useQueryClient();
  const companies = useCostsCompanies();
  const [company, setCompany] = useState("");
  const [size, setSize] = useState(12);
  const [busy, setBusy] = useState(false);
  const [erro, setErro] = useState("");

  async function gerar() {
    if (!company) return setErro("Escolha o cliente.");
    setErro("");
    setBusy(true);
    try {
      const history = await qc.fetchQuery({
        queryKey: ["costs", "history", size, company],
        queryFn: () => costsApi.history(size, company),
      });
      printHtml(demonstrativoHtml(history));
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Demonstrativo por cliente" className="surface space-y-3 p-4">
      <h3 className="text-base font-semibold">Demonstrativo por cliente</h3>
      <p className="text-sm text-muted-foreground">
        Receita cobrada, recebida, custo e margem mês a mês, com o custo por provedor no período. O
        consumo detalhado de um período (por provedor e registro) continua no PDF da aba "Por
        cliente e provedor".
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <select
          aria-label="Cliente do demonstrativo"
          className={cn(select, "max-w-xs")}
          value={company}
          onChange={(e) => setCompany(e.target.value)}
        >
          <option value="">Escolha o cliente…</option>
          {(companies.data ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Meses do demonstrativo"
          className={select}
          value={size}
          onChange={(e) => setSize(Number(e.target.value))}
        >
          {[6, 12, 24].map((n) => (
            <option key={n} value={n}>
              {n} meses
            </option>
          ))}
        </select>
        <Button size="sm" variant="outline" onClick={() => void gerar()} disabled={busy}>
          <Printer aria-hidden="true" />
          Gerar demonstrativo (PDF)
        </Button>
      </div>
      {erro && <ErrorText>{erro}</ErrorText>}
    </section>
  );
}

export function Fechamento() {
  const months = useMemo(() => lastMonths(), []);
  const [month, setMonth] = useState(months[1] ?? months[0]!); // o mês fechado primeiro
  const margin = useQuery({
    queryKey: ["costs", "margin", month],
    queryFn: () => costsApi.margin(month),
  });
  const charges = useQuery({
    queryKey: ["costs", "charges", month],
    queryFn: () => costsApi.charges(month),
  });

  return (
    <div className="space-y-6">
      <label className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">Mês</span>
        <select
          aria-label="Mês do fechamento"
          className={select}
          value={month}
          onChange={(e) => setMonth(e.target.value)}
        >
          {months.map((m) => (
            <option key={m} value={m}>
              {formatMonth(m)}
            </option>
          ))}
        </select>
      </label>
      {margin.isLoading ? (
        <Loading label="Carregando o fechamento" />
      ) : margin.isError ? (
        <ErrorText>{(margin.error as Error).message}</ErrorText>
      ) : margin.data && (margin.data.rows.length || margin.data.system) ? (
        <Gerencial margin={margin.data} month={month} />
      ) : (
        <p className="surface p-6 text-sm text-muted-foreground">
          Ainda não há fechamento de {formatMonth(month)}. A rotina diária monta o mês corrente e o
          anterior.
        </p>
      )}
      {charges.isLoading ? (
        <Loading label="Carregando as cobranças" />
      ) : charges.isError ? (
        <ErrorText>{(charges.error as Error).message}</ErrorText>
      ) : charges.data ? (
        <Cobrancas data={charges.data} />
      ) : null}
      <Demonstrativo />
    </div>
  );
}
