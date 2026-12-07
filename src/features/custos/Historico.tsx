import { useQuery } from "@tanstack/react-query";
import { Info, Loader2 } from "lucide-react";
import { useMemo, useState } from "react";
import { costsApi, type HistoryMonth } from "@/api/costs";
import { formatInt, formatMonth } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ErrorText } from "@/ui/feedback";
import { useCostsCompanies } from "./fetch";
import { BarList, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./kit";
import { brl, providerLabel } from "./finance";

/**
 * Financeiro → Histórico (adendo oh; Parte 2 do plano do Financeiro): receita cobrada no Asaas, custo dos provedores e
 * margem mês a mês, da AG3 inteira (com os agentes do sistema) ou de um cliente. Colunas receita × custo numa escala só
 * (reais), a tabela com os números e o custo por provedor somado no período.
 */

// paleta categórica de referência (dataviz), espaços 1 e 2: validados juntos para barras lado a lado
const SERIES = [
  { key: "revenue_billed", label: "Receita cobrada", color: "#257de0" },
  { key: "cost", label: "Custo dos provedores", color: "#f47230" },
] as const;

const compact = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  notation: "compact",
  maximumFractionDigits: 1,
});

/** Topo do eixo "redondo" (1, 2, 2,5 ou 5 × 10ⁿ) acima do maior valor. */
function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

function Chart({ months }: { months: HistoryMonth[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 720;
  const H = 240;
  const pad = { top: 12, right: 8, bottom: 28, left: 64 };
  const innerW = W - pad.left - pad.right;
  const innerH = H - pad.top - pad.bottom;
  const top = niceMax(Math.max(0, ...months.flatMap((m) => [m.revenue_billed, m.cost])));
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * top);
  const y = (v: number) => pad.top + innerH - (v / top) * innerH;
  const band = innerW / months.length;
  const barW = Math.max(3, Math.min(22, (band - 10) / 2));
  const gap = 2;
  const h = hover != null ? months[hover] : null;

  return (
    <div className="relative">
      <ul className="mb-2 flex flex-wrap gap-4 text-xs text-muted-foreground" aria-label="Legenda">
        {SERIES.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5">
            <span
              className="size-2.5 rounded-sm"
              style={{ background: s.color }}
              aria-hidden="true"
            />
            {s.label}
          </li>
        ))}
      </ul>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-label="Receita cobrada e custo dos provedores por mês"
        onMouseLeave={() => setHover(null)}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line
              x1={pad.left}
              x2={W - pad.right}
              y1={y(t)}
              y2={y(t)}
              stroke="#e7e7e7"
              strokeWidth={1}
            />
            <text
              x={pad.left - 8}
              y={y(t)}
              dy="0.32em"
              textAnchor="end"
              fontSize={11}
              fill="#666666"
            >
              {compact.format(t)}
            </text>
          </g>
        ))}
        {months.map((m, i) => {
          const cx = pad.left + band * i + band / 2;
          const values = [m.revenue_billed, m.cost];
          return (
            <g key={m.month}>
              {values.map((v, k) => {
                const x = k === 0 ? cx - barW - gap / 2 : cx + gap / 2;
                const hh = Math.max(0, y(0) - y(v));
                const r = Math.min(4, barW / 2, hh);
                // topo arredondado de 4px, base reta no eixo
                const d = `M${x},${y(0)} V${y(0) - hh + r} Q${x},${y(0) - hh} ${x + r},${y(0) - hh} H${x + barW - r} Q${x + barW},${y(0) - hh} ${x + barW},${y(0) - hh + r} V${y(0)} Z`;
                return hh > 0 ? (
                  <path
                    key={k}
                    d={d}
                    fill={SERIES[k]!.color}
                    opacity={hover == null || hover === i ? 1 : 0.45}
                  />
                ) : null;
              })}
              {(months.length <= 12 || i % 2 === 0) && (
                <text x={cx} y={H - 8} textAnchor="middle" fontSize={11} fill="#666666">
                  {formatMonth(m.month)}
                </text>
              )}
              {/* área de toque do mês inteiro, maior que as barras */}
              <rect
                x={pad.left + band * i}
                y={pad.top}
                width={band}
                height={innerH}
                fill="transparent"
                onMouseEnter={() => setHover(i)}
              >
                <title>
                  {`${formatMonth(m.month)}: receita ${brl(m.revenue_billed)}, custo ${brl(m.cost)}, margem ${brl(m.margin)}`}
                </title>
              </rect>
            </g>
          );
        })}
        <line
          x1={pad.left}
          x2={W - pad.right}
          y1={y(0)}
          y2={y(0)}
          stroke="#666666"
          strokeWidth={1}
        />
      </svg>
      {h && (
        <div
          role="status"
          className="pointer-events-none absolute right-2 top-0 rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-sm"
        >
          <p className="font-medium text-foreground">{formatMonth(h.month)}</p>
          <p>Receita {brl(h.revenue_billed)}</p>
          <p>Custo {brl(h.cost)}</p>
          <p className={cn("font-semibold", h.margin < 0 && "text-destructive")}>
            Margem {brl(h.margin)}
          </p>
        </div>
      )}
    </div>
  );
}

function status(m: HistoryMonth): string {
  if (!m.has_data) return "sem fechamento";
  const parts = [m.closed ? "fechado" : "em andamento"];
  if (m.instances_estimated) parts.push("instâncias estimadas");
  if (m.incomplete) parts.push("sem cotação em parte");
  return parts.join(" · ");
}

export function Historico() {
  const [company, setCompany] = useState("all");
  const [size, setSize] = useState(12);
  const companies = useCostsCompanies();
  const query = useQuery({
    queryKey: ["costs", "history", size, company],
    queryFn: () => costsApi.history(size, company === "all" ? undefined : company),
  });
  const months = useMemo(() => query.data?.months ?? [], [query.data]);
  const providers = useMemo(() => {
    const acc = new Map<string, number>();
    for (const m of months)
      for (const p of m.by_provider)
        acc.set(p.provider, (acc.get(p.provider) ?? 0) + (p.value ?? 0));
    return [...acc.entries()]
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([p, v]) => ({ name: providerLabel(p), value: v }));
  }, [months]);
  const withData = months.filter((m) => m.has_data);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Cliente</span>
          <select
            aria-label="Cliente do histórico"
            className="min-h-9 max-w-xs rounded-lg border border-input bg-background px-2 text-sm"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
          >
            <option value="all">AG3 inteira</option>
            {(companies.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Meses</span>
          <select
            aria-label="Quantos meses"
            className="min-h-9 rounded-lg border border-input bg-background px-2 text-sm"
            value={size}
            onChange={(e) => setSize(Number(e.target.value))}
          >
            {[6, 12, 24].map((n) => (
              <option key={n} value={n}>
                {n} meses
              </option>
            ))}
          </select>
        </label>
      </div>

      {query.isLoading ? (
        <div className="surface flex justify-center p-10" role="status">
          <Loader2 className="size-6 animate-spin text-primary" aria-hidden="true" />
          <span className="sr-only">Carregando o histórico</span>
        </div>
      ) : query.isError ? (
        <ErrorText>{(query.error as Error).message}</ErrorText>
      ) : !withData.length ? (
        <p className="surface p-6 text-sm text-muted-foreground">
          Ainda não há fechamento nesses meses. A rotina diária monta o mês corrente, o anterior e,
          na primeira vez, os 12 meses de antes.
        </p>
      ) : (
        <>
          <div className="surface p-4">
            <Chart months={months} />
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="surface p-4 lg:col-span-2">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mês</TableHead>
                    <TableHead className="text-right">Receita</TableHead>
                    <TableHead className="text-right">Pago</TableHead>
                    <TableHead className="text-right">Custo</TableHead>
                    <TableHead className="text-right">Margem</TableHead>
                    {company === "all" && (
                      <TableHead className="text-right">Clientes cobrados</TableHead>
                    )}
                    <TableHead>Situação</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[...months].reverse().map((m) => (
                    <TableRow key={m.month}>
                      <TableCell className="font-medium">{formatMonth(m.month)}</TableCell>
                      <TableCell className="text-right tabular-nums">
                        {brl(m.revenue_billed)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {brl(m.revenue_paid)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{brl(m.cost)}</TableCell>
                      <TableCell
                        className={cn(
                          "text-right font-semibold tabular-nums",
                          m.margin < 0 && "text-destructive"
                        )}
                      >
                        {m.has_data ? brl(m.margin) : "—"}
                        {m.has_data && m.margin < 0 && <span className="sr-only"> (prejuízo)</span>}
                      </TableCell>
                      {company === "all" && (
                        <TableCell className="text-right tabular-nums">
                          {formatInt(m.billed_clients)}
                        </TableCell>
                      )}
                      <TableCell className="text-xs text-muted-foreground">{status(m)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="surface space-y-3 p-4">
              <p className="text-sm font-medium">Custo por provedor no período</p>
              {providers.length ? (
                <BarList items={providers} format={brl} label="Custo por provedor no período" />
              ) : (
                <p className="text-sm text-muted-foreground">Sem custo no período.</p>
              )}
              <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
                <Info className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
                Z-API e Wafly somam o uso e as instâncias. Dólar convertido pela PTAX de cada mês.
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
