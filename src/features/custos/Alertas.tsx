import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, BellRing, Check, Loader2, Mail, Trash2 } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { costsApi, type CostLimits, type FinanceAlert } from "@/api/costs";
import { formatDateTime, formatMonth, parseMoneyCents } from "@/lib/format";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { EmptyState, ErrorText } from "@/ui/feedback";
import { Field } from "@/ui/field";
import { useCostsCompanies } from "./fetch";
import { brl, lastMonths } from "./finance";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./kit";

/**
 * Financeiro → Alertas (adendo oi; Parte 3 do plano do Financeiro, F6): os alertas de consumo do mês — passou do teto ou
 * cresceu acima do limite sobre o mês anterior —, abertos pela rotina diária e avisados por e-mail uma vez ao admin
 * global e ao financeiro; e os tetos (o padrão e os por cliente), que valem na hora.
 */

const select = "min-h-9 rounded-lg border border-input bg-background px-2 text-sm";

/** Texto de reais (`"1.500,00"`) → número; vazio → `null`; inválido → `undefined`. */
function reais(text: string): number | null | undefined {
  const cents = parseMoneyCents(text);
  return cents == null ? cents : cents / 100;
}

/** Texto de porcentagem inteira → número; vazio → `null`; fora de 1–1000 → `undefined`. */
function pct(text: string): number | null | undefined {
  const t = text.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isInteger(n) && n >= 1 && n <= 1000 ? n : undefined;
}

const toInput = (v: number | null) => (v == null ? "" : v.toFixed(2).replace(".", ","));

function Referencia({ a }: { a: FinanceAlert }) {
  if (a.kind === "limit") return <span>teto {brl(a.limit)}</span>;
  return (
    <span>
      mês anterior {brl(a.previous_cost)} · +{a.growth_pct?.toLocaleString("pt-BR")}% (limite{" "}
      {a.threshold_pct}%)
    </span>
  );
}

function Lista() {
  const months = useMemo(() => lastMonths(), []);
  const [month, setMonth] = useState(months[0]!);
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ["costs", "alerts", month],
    queryFn: () => costsApi.alerts(month),
  });
  const ack = useMutation({
    mutationFn: costsApi.ackAlert,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["costs", "alerts"] });
      void qc.invalidateQueries({ queryKey: ["staff-dashboard"] });
    },
  });
  const d = query.data;

  return (
    <section className="surface space-y-3 p-4" aria-label="Alertas de consumo">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">Alertas do mês</h3>
          <p className="text-xs text-muted-foreground">
            Um por cliente e motivo, avisado por e-mail uma vez. Continua na lista depois de visto.
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Mês</span>
          <select
            aria-label="Mês dos alertas"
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
      </div>
      {query.isLoading ? (
        <div className="flex justify-center p-6" role="status">
          <Loader2 className="size-5 animate-spin text-primary" aria-hidden="true" />
          <span className="sr-only">Carregando os alertas</span>
        </div>
      ) : query.isError ? (
        <ErrorText>{(query.error as Error).message}</ErrorText>
      ) : !d?.rows.length ? (
        <EmptyState icon={BellRing} title="Nenhum alerta neste mês">
          Os alertas aparecem quando um cliente passa do teto ou cresce acima do limite sobre o mês
          anterior.
        </EmptyState>
      ) : (
        <>
          {ack.isError && <ErrorText>{(ack.error as Error).message}</ErrorText>}
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cliente</TableHead>
                <TableHead>Motivo</TableHead>
                <TableHead className="text-right">Custo no mês</TableHead>
                <TableHead>Referência</TableHead>
                <TableHead>Aberto em</TableHead>
                <TableHead>Situação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {d.rows.map((a) => (
                <TableRow key={a.id}>
                  <TableCell>
                    {a.direct ? (
                      <Link
                        to={`/clientes/${a.company_id}`}
                        className="font-medium text-primary hover:underline"
                      >
                        {a.name}
                      </Link>
                    ) : (
                      <span className="font-medium">{a.name}</span>
                    )}
                    {a.partner && (
                      <p className="text-xs text-muted-foreground">Parceiro: {a.partner}</p>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge tone={a.kind === "limit" ? "danger" : "warning"}>
                      <AlertTriangle className="mr-1 size-3" aria-hidden="true" />
                      {a.kind_label}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">
                    {brl(a.cost)}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    <Referencia a={a} />
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {formatDateTime(a.created_at)}
                    {a.notified_at && (
                      <span className="mt-0.5 flex items-center gap-1">
                        <Mail className="size-3" aria-hidden="true" />
                        e-mail enviado
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    {a.acknowledged_at ? (
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Check className="size-3.5" aria-hidden="true" />
                        Visto{a.acknowledged_by_name ? ` por ${a.acknowledged_by_name}` : ""}
                      </span>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={ack.isPending}
                        onClick={() => ack.mutate(a.id)}
                        aria-label={`Marcar como visto o alerta de ${a.name}`}
                      >
                        Marcar como visto
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}
    </section>
  );
}

function TetoPadrao({ data }: { data: CostLimits }) {
  const qc = useQueryClient();
  const [limit, setLimit] = useState(toInput(data.default.limit));
  const [growth, setGrowth] = useState(data.default.growth_pct?.toString() ?? "");
  const [min, setMin] = useState(toInput(data.default.min_cost));
  const [erro, setErro] = useState("");
  const save = useMutation({
    mutationFn: costsApi.setDefaultLimit,
    onSuccess: (next) => {
      qc.setQueryData(["costs", "limits"], next);
      void qc.invalidateQueries({ queryKey: ["costs", "alerts"] });
    },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    const l = reais(limit);
    const g = pct(growth);
    const m = reais(min);
    if (l === undefined || l === 0)
      return setErro("Teto inválido: use um valor em reais, ou deixe vazio.");
    if (g === undefined)
      return setErro("Crescimento inválido: use uma porcentagem de 1 a 1000, ou deixe vazio.");
    if (m === undefined) return setErro("Mínimo inválido: use um valor em reais.");
    setErro("");
    save.mutate({ limit: l, growth_pct: g, min_cost: m });
  }

  return (
    <form onSubmit={submit} className="space-y-3" aria-label="Teto padrão">
      <h4 className="text-sm font-semibold">Padrão (todos os clientes)</h4>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field
          label="Teto do mês (R$)"
          inputMode="decimal"
          placeholder="sem teto"
          value={limit}
          onChange={(e) => setLimit(e.target.value)}
        />
        <Field
          label="Crescimento sobre o mês anterior (%)"
          inputMode="numeric"
          placeholder="desligado"
          value={growth}
          onChange={(e) => setGrowth(e.target.value)}
        />
        <Field
          label="Mês anterior a partir de (R$)"
          inputMode="decimal"
          value={min}
          onChange={(e) => setMin(e.target.value)}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        O crescimento só avisa quando o mês anterior custou pelo menos o valor acima, para cliente
        novo ou quase parado não virar alerta. Vazio desliga o teto ou o crescimento.
      </p>
      {erro && <ErrorText>{erro}</ErrorText>}
      {save.isError && <ErrorText>{(save.error as Error).message}</ErrorText>}
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={save.isPending}>
          Salvar o padrão
        </Button>
        {save.isSuccess && (
          <span className="text-xs text-success">Salvo. Já vale para este mês.</span>
        )}
      </div>
    </form>
  );
}

function TetosPorCliente({ data }: { data: CostLimits }) {
  const qc = useQueryClient();
  const companies = useCostsCompanies();
  const [company, setCompany] = useState("");
  const [limit, setLimit] = useState("");
  const [growth, setGrowth] = useState("");
  const [erro, setErro] = useState("");
  const done = (next: CostLimits) => {
    qc.setQueryData(["costs", "limits"], next);
    void qc.invalidateQueries({ queryKey: ["costs", "alerts"] });
  };
  const save = useMutation({
    mutationFn: (v: { id: string; limit: number | null; growth_pct: number | null }) =>
      costsApi.setCompanyLimit(v.id, { limit: v.limit, growth_pct: v.growth_pct }),
    onSuccess: (next) => {
      done(next);
      setCompany("");
      setLimit("");
      setGrowth("");
    },
  });
  const remove = useMutation({ mutationFn: costsApi.clearCompanyLimit, onSuccess: done });

  function submit(e: FormEvent) {
    e.preventDefault();
    const l = reais(limit);
    const g = pct(growth);
    if (!company) return setErro("Escolha o cliente.");
    if (l === undefined || l === 0)
      return setErro("Teto inválido: use um valor em reais, ou deixe vazio.");
    if (g === undefined)
      return setErro("Crescimento inválido: use uma porcentagem de 1 a 1000, ou deixe vazio.");
    if (l === null && g === null) return setErro("Preencha o teto, o crescimento ou os dois.");
    setErro("");
    save.mutate({ id: company, limit: l, growth_pct: g });
  }

  return (
    <div className="space-y-3">
      <h4 className="text-sm font-semibold">Por cliente</h4>
      {data.companies.length ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Cliente</TableHead>
              <TableHead className="text-right">Teto</TableHead>
              <TableHead className="text-right">Crescimento</TableHead>
              <TableHead>
                <span className="sr-only">Remover</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.companies.map((c) => (
              <TableRow key={c.company_id}>
                <TableCell className="font-medium">{c.name}</TableCell>
                <TableCell className="text-right tabular-nums">
                  {c.limit == null ? "padrão" : brl(c.limit)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {c.growth_pct == null ? "padrão" : `${c.growth_pct}%`}
                </TableCell>
                <TableCell>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Voltar ${c.name} ao padrão`}
                    disabled={remove.isPending}
                    onClick={() => remove.mutate(c.company_id)}
                  >
                    <Trash2 />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <p className="text-sm text-muted-foreground">Todos os clientes usam o padrão.</p>
      )}
      <form
        onSubmit={submit}
        className="grid items-end gap-3 sm:grid-cols-[1fr_10rem_10rem_auto]"
        aria-label="Teto de um cliente"
      >
        <label className="space-y-1.5 text-sm font-medium">
          <span className="block">Cliente</span>
          <select
            aria-label="Cliente do teto"
            className="min-h-12 w-full rounded-xl border border-input bg-background px-3 text-base"
            value={company}
            onChange={(e) => setCompany(e.target.value)}
          >
            <option value="">Escolha</option>
            {(companies.data ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <Field
          label="Teto (R$)"
          inputMode="decimal"
          placeholder="padrão"
          value={limit}
          onChange={(e) => setLimit(e.target.value)}
        />
        <Field
          label="Crescimento (%)"
          inputMode="numeric"
          placeholder="padrão"
          value={growth}
          onChange={(e) => setGrowth(e.target.value)}
        />
        <Button type="submit" disabled={save.isPending}>
          Salvar
        </Button>
      </form>
      {erro && <ErrorText>{erro}</ErrorText>}
      {(save.isError || remove.isError) && (
        <ErrorText>{((save.error ?? remove.error) as Error).message}</ErrorText>
      )}
    </div>
  );
}

function Tetos() {
  const query = useQuery({ queryKey: ["costs", "limits"], queryFn: costsApi.limits });
  return (
    <section className="surface space-y-5 p-4" aria-label="Tetos de custo">
      <div>
        <h3 className="font-semibold">Tetos</h3>
        <p className="text-xs text-muted-foreground">
          Custo do mês em reais (uso de IA e voz + instâncias), do fechamento diário. O teto do
          cliente vence o padrão.
        </p>
      </div>
      {query.isLoading ? (
        <Loader2 className="size-5 animate-spin text-primary" aria-label="Carregando os tetos" />
      ) : query.isError ? (
        <ErrorText>{(query.error as Error).message}</ErrorText>
      ) : query.data ? (
        <>
          <TetoPadrao data={query.data} />
          <TetosPorCliente data={query.data} />
        </>
      ) : null}
    </section>
  );
}

export function Alertas() {
  return (
    <div className="space-y-4">
      <Lista />
      <Tetos />
    </div>
  );
}
