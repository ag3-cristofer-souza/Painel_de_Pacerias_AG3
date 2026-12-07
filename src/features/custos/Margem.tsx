import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ChevronDown, ChevronRight, Info, Loader2, Scale } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { costsApi, type MarginRow } from "@/api/costs";
import { formatDate, formatDateTime, formatInt, formatMonth } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { EmptyState, ErrorText } from "@/ui/feedback";
import { brl, lastMonths, providerLabel } from "./finance";
import { BarList, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./kit";

/**
 * Financeiro → Margem (adendo oh; docs/plano_financeiro_parcerias.md, Parte 2): por cliente, o que foi cobrado no Asaas
 * no mês menos o custo dos provedores (uso de IA e voz + instâncias Z-API e Wafly), em reais. Vem do fechamento mensal
 * (rotina diária): o mês corrente muda até virar; o anterior fecha uma vez e depois só a receita muda.
 */

function Tile({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "danger";
}) {
  return (
    <div className="surface space-y-1 p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={cn(
          "text-xl font-semibold tabular-nums",
          tone === "danger" && "text-destructive"
        )}
      >
        {value}
      </p>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Margem com o sinal escrito; prejuízo também leva o selo (nunca só a cor). */
function MarginValue({ value }: { value: number | null }) {
  if (value == null) return <span className="text-muted-foreground">sem cotação</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className={cn("font-semibold tabular-nums", value < 0 && "text-destructive")}>
        {brl(value)}
      </span>
      {value < 0 && (
        <Badge tone="danger">
          <AlertTriangle className="mr-1 size-3" aria-hidden="true" />
          prejuízo
        </Badge>
      )}
    </span>
  );
}

function Delta({ now, before }: { now: number | null; before: number | null }) {
  if (now == null || before == null) return <span className="text-muted-foreground">—</span>;
  const diff = now - before;
  if (Math.abs(diff) < 0.005) return <span className="text-muted-foreground">igual</span>;
  return (
    <span className="tabular-nums">
      {diff > 0 ? "▲ +" : "▼ −"}
      {brl(Math.abs(diff))}
    </span>
  );
}

function Name({ row }: { row: MarginRow }) {
  return (
    <div className="min-w-0">
      {row.direct && row.company_id ? (
        <Link
          to={`/clientes/${row.company_id}`}
          className="font-medium text-primary hover:underline"
        >
          {row.name}
        </Link>
      ) : (
        <span className="font-medium text-foreground">{row.name}</span>
      )}
      <p className="text-xs text-muted-foreground">
        {row.partner
          ? `Parceiro: ${row.partner}`
          : row.company_id
            ? "Cliente direto"
            : "Sem cliente"}
        {row.plan_key ? ` · plano ${row.plan_key}` : ""}
      </p>
    </div>
  );
}

function Detail({ row }: { row: MarginRow }) {
  const items = row.by_provider
    .filter((p) => p.value != null && p.value > 0)
    .map((p) => ({ name: providerLabel(p.provider), value: p.value ?? 0 }));
  const instances = Object.entries(row.instances).filter(([, n]) => n > 0);
  return (
    <div className="grid gap-4 p-3 md:grid-cols-2">
      <div className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground">Custo por provedor</p>
        {items.length ? (
          <BarList items={items} format={brl} label={`Custo por provedor de ${row.name}`} />
        ) : (
          <p className="text-sm text-muted-foreground">Sem custo registrado no mês.</p>
        )}
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 self-start text-sm">
        <dt className="text-muted-foreground">Cobranças no mês</dt>
        <dd className="tabular-nums">{formatInt(row.charges)}</dd>
        <dt className="text-muted-foreground">Pago</dt>
        <dd className="tabular-nums">{brl(row.revenue_paid)}</dd>
        <dt className="text-muted-foreground">Vencido</dt>
        <dd className="tabular-nums">{brl(row.revenue_overdue)}</dd>
        <dt className="text-muted-foreground">Instâncias</dt>
        <dd>
          {instances.length
            ? instances.map(([p, n]) => `${formatInt(n)} ${providerLabel(p)}`).join(" · ")
            : "nenhuma"}
          {row.instance_cost > 0 && (
            <span className="text-muted-foreground"> ({brl(row.instance_cost)})</span>
          )}
        </dd>
      </dl>
    </div>
  );
}

export function Margem() {
  const months = useMemo(() => lastMonths(), []);
  const [month, setMonth] = useState(months[0]!);
  const [onlyLoss, setOnlyLoss] = useState(false);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ["costs", "margin", month],
    queryFn: () => costsApi.margin(month),
  });
  const d = query.data;
  const rows = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("pt-BR");
    return (d?.rows ?? []).filter(
      (r) =>
        (!onlyLoss || (r.margin != null && r.margin < 0)) &&
        (!term ||
          r.name.toLocaleLowerCase("pt-BR").includes(term) ||
          r.partner.toLocaleLowerCase("pt-BR").includes(term))
    );
  }, [d, onlyLoss, search]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Mês</span>
          <select
            aria-label="Mês"
            className="min-h-9 rounded-lg border border-input bg-background px-2 text-sm"
            value={month}
            onChange={(e) => {
              setMonth(e.target.value);
              setOpen(null);
            }}
          >
            {months.map((m) => (
              <option key={m} value={m}>
                {formatMonth(m)}
              </option>
            ))}
          </select>
        </label>
        {d?.computed_at && (
          <span className="text-xs text-muted-foreground">
            {d.closed ? "Mês fechado" : "Mês em andamento"} · atualizado em{" "}
            {formatDateTime(d.computed_at)}
            {d.usd_brl != null &&
              ` · dólar a R$ ${d.usd_brl.toFixed(4).replace(".", ",")}${d.usd_brl_date ? ` (PTAX de ${formatDate(d.usd_brl_date)})` : ""}`}
          </span>
        )}
      </div>

      {query.isLoading ? (
        <div className="surface flex justify-center p-10" role="status">
          <Loader2 className="size-6 animate-spin text-primary" aria-hidden="true" />
          <span className="sr-only">Carregando a margem</span>
        </div>
      ) : query.isError ? (
        <ErrorText>{(query.error as Error).message}</ErrorText>
      ) : !d || (!d.rows.length && !d.system) ? (
        <EmptyState icon={Scale} title="Sem fechamento neste mês">
          O fechamento é montado pela rotina diária. Se o Financeiro acabou de subir, ele aparece
          depois da primeira rodada.
        </EmptyState>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Tile
              label="Receita cobrada no Asaas"
              value={brl(d.totals.revenue_billed)}
              hint={`Pago ${brl(d.totals.revenue_paid)} · vencido ${brl(d.totals.revenue_overdue)}`}
            />
            <Tile
              label="Custo dos provedores"
              value={brl(d.totals.cost)}
              hint={
                d.system?.cost
                  ? `Inclui ${brl(d.system.cost)} dos agentes do sistema (sem cliente)`
                  : "Uso de IA e voz + instâncias"
              }
            />
            <Tile
              label="Margem"
              value={brl(d.totals.margin)}
              tone={d.totals.margin < 0 ? "danger" : undefined}
              hint={
                d.totals.revenue_billed > 0
                  ? `${Math.round((d.totals.margin / d.totals.revenue_billed) * 100)}% da receita`
                  : "Sem receita no mês"
              }
            />
            <Tile
              label="Clientes em prejuízo"
              value={formatInt(d.totals.losing)}
              tone={d.totals.losing > 0 ? "danger" : undefined}
              hint={`de ${formatInt(d.totals.clients)} com custo ou receita · ${formatInt(d.totals.billed_clients)} cobrados`}
            />
          </div>

          {(d.totals.incomplete || d.instances_estimated) && (
            <p className="flex items-start gap-2 text-xs text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              <span>
                {d.totals.incomplete &&
                  "Sem a cotação do dólar, o custo em dólar de alguns clientes ficou de fora do total. "}
                {d.instances_estimated &&
                  "Mês montado depois: as instâncias são as de hoje criadas até o fim do mês (as apagadas no caminho não aparecem)."}
              </span>
            </p>
          )}

          <div className="surface space-y-3 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="search"
                aria-label="Buscar cliente ou parceiro"
                placeholder="Buscar cliente ou parceiro"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="min-h-9 w-64 max-w-full rounded-lg border border-input bg-background px-3 text-sm"
              />
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={onlyLoss}
                  onChange={(e) => setOnlyLoss(e.target.checked)}
                />
                Só prejuízo
              </label>
              <span className="text-xs text-muted-foreground">
                Receita = cobranças do Asaas com vencimento no mês, sem as estornadas. Cliente sem
                cobrança no Asaas aparece sem receita.
              </span>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Cliente</TableHead>
                  <TableHead className="text-right">Receita</TableHead>
                  <TableHead className="text-right">Custo</TableHead>
                  <TableHead>Margem</TableHead>
                  <TableHead className="text-right">% da receita</TableHead>
                  <TableHead className="text-right">Contra o mês anterior</TableHead>
                  <TableHead>
                    <span className="sr-only">Detalhe</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => {
                  const key = r.company_id ?? "sistema";
                  const isOpen = open === key;
                  return (
                    <Fragment key={key}>
                      <TableRow>
                        <TableCell>
                          <Name row={r} />
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {r.revenue_billed > 0 ? brl(r.revenue_billed) : "—"}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{brl(r.cost)}</TableCell>
                        <TableCell>
                          <MarginValue value={r.margin} />
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {r.margin_pct == null ? "—" : `${r.margin_pct.toLocaleString("pt-BR")}%`}
                        </TableCell>
                        <TableCell className="text-right">
                          <Delta now={r.margin} before={r.previous_margin} />
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="sm"
                            aria-expanded={isOpen}
                            aria-label={`${isOpen ? "Fechar" : "Ver"} o detalhe de ${r.name}`}
                            onClick={() => setOpen(isOpen ? null : key)}
                          >
                            {isOpen ? <ChevronDown /> : <ChevronRight />}
                          </Button>
                        </TableCell>
                      </TableRow>
                      {isOpen && (
                        <TableRow>
                          <TableCell colSpan={7} className="bg-muted/30">
                            <Detail row={r} />
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
            {!rows.length && (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Nenhum cliente com esse filtro.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
