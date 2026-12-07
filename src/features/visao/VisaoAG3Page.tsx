import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Building2,
  CheckCircle2,
  ChevronDown,
  Clock,
  CreditCard,
  DollarSign,
  Loader2,
  MessageSquare,
  Radio,
  RefreshCw,
  Rocket,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  UserCheck,
  Users,
  Wifi,
  WifiOff,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  staffApi,
  type CostKind,
  type DashboardCosts,
  type DashboardHealth,
  type DashboardMarketing,
  type DashboardOnboarding,
  type DashboardOverview,
  type DashboardPartners,
  type StaffDashboard,
} from "@/api/staff";
import { formatCost, formatDate, formatDateTime, formatInt, formatMonth } from "@/lib/format";
import type { Tone } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { ErrorText } from "@/ui/feedback";
import { PageHeader } from "@/ui/page";

const KEY = ["staff-dashboard"];

const DOT: Record<string, string> = {
  ok: "bg-success",
  warn: "bg-warning",
  fail: "bg-destructive",
  off: "bg-muted-foreground",
};

function Dot({ status }: { status: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("inline-block size-2.5 shrink-0 rounded-full", DOT[status] ?? DOT.off)}
    />
  );
}

function Section({
  id,
  icon: Icon,
  title,
  hint,
  children,
}: {
  id: string;
  icon: LucideIcon;
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-20 space-y-4">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
        >
          <Icon className="size-4" />
        </span>
        <div className="min-w-0">
          <h2 className="text-lg font-semibold leading-tight text-foreground">{title}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>
        </div>
      </div>
      {children}
    </section>
  );
}

const KPI_ICON_TONE: Record<Tone, string> = {
  neutral: "bg-primary/10 text-primary",
  success: "bg-success/10 text-success",
  warning: "bg-warning/15 text-warning",
  danger: "bg-destructive/15 text-destructive",
};

function Kpi({
  value,
  label,
  extra,
  tone,
  icon: Icon,
}: {
  value: ReactNode;
  label: string;
  extra?: ReactNode;
  tone?: Tone;
  icon?: LucideIcon;
}) {
  const iconTone = KPI_ICON_TONE[tone ?? "neutral"];
  return (
    <div
      className={cn(
        "surface flex flex-col justify-between border p-4 transition-colors",
        tone === "danger"
          ? "border-destructive/30 bg-destructive/[0.03]"
          : tone === "warning"
            ? "border-warning/30 bg-warning/[0.03]"
            : "border-border/60"
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <p
            className={cn(
              "mt-1.5 text-2xl font-bold tracking-tight tabular-nums",
              tone === "danger"
                ? "text-destructive"
                : tone === "warning"
                  ? "text-warning"
                  : "text-foreground"
            )}
          >
            {value}
          </p>
        </div>
        {Icon && (
          <span
            aria-hidden="true"
            className={cn("flex size-8 shrink-0 items-center justify-center rounded-xl", iconTone)}
          >
            <Icon className="size-4" />
          </span>
        )}
      </div>
      {extra && (
        <p className="mt-2.5 border-t border-border/50 pt-2 text-xs text-muted-foreground">
          {extra}
        </p>
      )}
    </div>
  );
}

function Box({
  title,
  count,
  countTone = "neutral",
  children,
}: {
  title: string;
  count?: number;
  countTone?: Tone;
  children: ReactNode;
}) {
  return (
    <div className="surface min-w-0 overflow-hidden border border-border/60">
      <div className="flex items-center justify-between gap-2 border-b border-border/60 px-4 py-3">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        {count !== undefined && (
          <Badge tone={countTone} className="tabular-nums">
            {formatInt(count)}
          </Badge>
        )}
      </div>
      <div className="p-4">{children}</div>
    </div>
  );
}

function Table({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="-mx-4 -my-4 overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
          <tr className="border-b border-border/60">
            {head.map((h) => (
              <th
                key={h}
                className="whitespace-nowrap px-3 py-2.5 font-medium first:pl-4 last:pr-4"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&_td]:px-3 [&_td]:py-2.5 [&_td]:align-top [&_td:first-child]:pl-4 [&_td:last-child]:pr-4 [&_tr]:border-b [&_tr]:border-border/50 [&_tr]:transition-colors hover:[&_tr]:bg-muted/40 [&_tr:last-child]:border-0">
          {children}
        </tbody>
      </table>
    </div>
  );
}

const Muted = ({ children }: { children: ReactNode }) => (
  <p className="text-sm text-muted-foreground">{children}</p>
);

const MutedOk = ({ children }: { children: ReactNode }) => (
  <p className="flex items-center gap-2 text-sm text-muted-foreground">
    <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden="true" />
    <span>{children}</span>
  </p>
);

/** Cliente direto abre a tela do cliente; o de parceiro não (a carteira da equipe AG3 é só a dos diretos). */
function Company({ id, name, direct }: { id: string; name: string; direct: boolean }) {
  return direct ? (
    <Link to={`/clientes/${id}`} className="font-medium text-primary hover:underline">
      {name}
    </Link>
  ) : (
    <span className="font-medium text-foreground">{name}</span>
  );
}

function Unavailable({ what, error }: { what: string; error: string }) {
  return (
    <div className="flex items-start gap-2.5 rounded-2xl border border-dashed border-destructive/50 bg-destructive/[0.03] p-4 text-sm text-muted-foreground">
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
      <p>
        {what} indisponível: {error}
      </p>
    </div>
  );
}

function Health({ h }: { h: DashboardHealth }) {
  const ok = h.counts.ok ?? 0;
  const fail = h.counts.fail ?? 0;
  const warn = h.counts.warn ?? 0;
  const banner =
    h.overall === "ok"
      ? "Tudo no ar: nenhuma verificação com problema."
      : h.overall === "warn"
        ? `No ar, com ${warn} ponto(s) de atenção${fail ? ` e ${fail} falha(s)` : ""}.`
        : `${fail} falha(s)${warn ? ` e ${warn} ponto(s) de atenção` : ""}: veja os cartões em vermelho.`;
  const StatusIcon =
    h.overall === "ok" ? CheckCircle2 : h.overall === "warn" ? AlertTriangle : XCircle;
  const queueIssues = h.queues.filter((q) => q.status !== "ok").length;

  return (
    <Section
      id="saude"
      icon={Activity}
      title="Saúde do sistema"
      hint="Medido a partir do servidor do painel. Pods, logs e a borda ficam no 13_verificar.sh e no Kubernetes."
    >
      <div
        role="status"
        className={cn(
          "flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm",
          h.overall === "ok" && "border-success/40 bg-success/10",
          h.overall === "warn" && "border-warning/40 bg-warning/10",
          h.overall === "fail" && "border-destructive/40 bg-destructive/10"
        )}
      >
        <p className="flex items-center gap-2 font-semibold text-foreground">
          <StatusIcon
            className={cn(
              "size-4 shrink-0",
              h.overall === "ok" && "text-success",
              h.overall === "warn" && "text-warning",
              h.overall === "fail" && "text-destructive"
            )}
            aria-hidden="true"
          />
          <span>{banner}</span>
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          {ok > 0 && <Badge tone="success">{formatInt(ok)} ok</Badge>}
          {warn > 0 && <Badge tone="warning">{formatInt(warn)} atenção</Badge>}
          {fail > 0 && <Badge tone="danger">{formatInt(fail)} falha</Badge>}
          {h.version && <Badge>{h.version}</Badge>}
        </div>
      </div>

      {h.groups.map((g) => (
        <div key={g.group} className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {g.group}
          </p>
          <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
            {g.checks.map((c) => (
              <div
                key={c.name}
                className={cn(
                  "surface border p-3.5",
                  c.status === "fail"
                    ? "border-destructive/40 bg-destructive/[0.04]"
                    : c.status === "warn"
                      ? "border-warning/40 bg-warning/[0.04]"
                      : "border-border/60"
                )}
              >
                <div className="flex items-center justify-between gap-2 text-sm font-semibold">
                  <span className="flex items-center gap-2 text-foreground">
                    <Dot status={c.status} />
                    {c.name}
                  </span>
                  <span className="whitespace-nowrap rounded-lg bg-muted/70 px-2 py-0.5 text-xs font-semibold tabular-nums text-foreground">
                    {c.value}
                  </span>
                </div>
                {c.detail && (
                  <p className="mt-1.5 break-words text-xs text-muted-foreground">{c.detail}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      ))}

      {h.queues.length > 0 && (
        <details className="surface group border border-border/60">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 p-4 text-sm font-semibold text-foreground">
            <span className="flex items-center gap-2">
              <ChevronDown
                className="size-4 text-muted-foreground transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
              Filas do RabbitMQ
              <Badge className="tabular-nums">{formatInt(h.queues.length)}</Badge>
            </span>
            {queueIssues > 0 && (
              <Badge tone="warning" dot>
                {formatInt(queueIssues)} com atenção
              </Badge>
            )}
          </summary>
          <div className="border-t border-border/60 p-4">
            <Table head={["Fila", "Mensagens", "Consumidores", "Na DLQ", "Situação"]}>
              {h.queues.map((q) => (
                <tr key={q.name}>
                  <td>
                    <code className="text-xs">{q.name}</code>
                  </td>
                  <td className="tabular-nums">{formatInt(q.messages)}</td>
                  <td className="tabular-nums">{formatInt(q.consumers)}</td>
                  <td className="tabular-nums">{q.dead ? formatInt(q.dead) : "—"}</td>
                  <td>
                    <span className="flex items-center gap-2">
                      <Dot status={q.status} />
                      {!q.exists
                        ? "não existe"
                        : !q.consumers
                          ? "sem consumidor"
                          : q.messages >= 100
                            ? "acumulando"
                            : q.dead
                              ? "mensagens na DLQ"
                              : "ok"}
                    </span>
                  </td>
                </tr>
              ))}
            </Table>
          </div>
        </details>
      )}
    </Section>
  );
}

function Overview({ o, children }: { o: DashboardOverview; children?: ReactNode }) {
  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          icon={Building2}
          value={formatInt(o.companies.total)}
          label="empresas"
          extra={`+${o.companies.new_month} no mês · +${o.companies.new_week} em 7 dias`}
        />
        <Kpi
          icon={ShieldAlert}
          value={formatInt(o.companies.suspended)}
          label="empresas suspensas"
          tone={o.companies.suspended ? "warning" : undefined}
        />
        <Kpi
          icon={Radio}
          value={formatInt(o.users.online)}
          label="online agora"
          tone={o.users.online ? "success" : undefined}
          extra={
            o.users.online_by_system.map((s) => `${s.system}: ${s.count}`).join(" · ") ||
            "ninguém nos últimos 2 min"
          }
        />
        <Kpi
          icon={UserCheck}
          value={formatInt(o.users.active_24h)}
          label="usaram nas últimas 24 h"
          extra={`de ${formatInt(o.users.active)} usuários ativos`}
        />
        <Kpi icon={MessageSquare} value={o.traffic.inbound} label="mensagens recebidas (24 h)" />
        <Kpi
          icon={MessageSquare}
          value={o.traffic.outbound}
          label="mensagens enviadas (24 h)"
          extra={`${o.traffic.failed} com falha`}
        />
        <Kpi
          icon={o.instances.disconnected ? WifiOff : Wifi}
          value={`${o.instances.connected}/${o.instances.total}`}
          label="canais conectados"
          tone={o.instances.disconnected ? "warning" : undefined}
          extra={o.by_provider
            .map((p) => `${p.provider || "?"}: ${p.connected}/${p.total}`)
            .join(" · ")}
        />
        <Kpi
          icon={Smartphone}
          value={formatInt(o.meta.total)}
          label="números Meta"
          tone={
            o.meta.blocked || o.meta.red
              ? "danger"
              : o.meta.limited || o.meta.token_expiring
                ? "warning"
                : undefined
          }
          extra={`${o.meta.blocked} bloqueado(s) · ${o.meta.limited} limitado(s) · ${o.meta.red} qualidade vermelha · ${o.meta.token_expiring} token vencendo`}
        />
      </div>
      {children}
      <div className="grid gap-4 lg:grid-cols-2">
        <Box
          title={`Canais desconectados (${o.instances.disconnected})`}
          count={o.instances.disconnected}
          countTone={o.instances.disconnected ? "warning" : "success"}
        >
          {o.down.length ? (
            <Table head={["Empresa", "Canal", "Provedor", "Situação"]}>
              {o.down.map((i, n) => (
                <tr key={`${i.company_id}-${n}`}>
                  <td>
                    <Company id={i.company_id} name={i.company} direct={i.direct} />
                  </td>
                  <td>
                    {i.name}
                    <p className="text-xs text-muted-foreground">{i.number}</p>
                  </td>
                  <td>{i.provider}</td>
                  <td>
                    <Badge tone="warning">{i.status}</Badge>
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <MutedOk>Todos os canais estão conectados.</MutedOk>
          )}
        </Box>
        <Box
          title="Números Meta com problema"
          count={o.meta_problems.length}
          countTone={o.meta_problems.length ? "danger" : "success"}
        >
          {o.meta_problems.length ? (
            <Table head={["Empresa", "Número", "Situação", "Qualidade", "Token"]}>
              {o.meta_problems.map((m, n) => (
                <tr key={`${m.company_id}-${n}`}>
                  <td>
                    <Company id={m.company_id} name={m.company} direct={m.direct} />
                  </td>
                  <td className="tabular-nums">{m.number}</td>
                  <td>{m.situacao}</td>
                  <td>{m.quality}</td>
                  <td className="tabular-nums">{m.token ? formatDate(m.token) : "—"}</td>
                </tr>
              ))}
            </Table>
          ) : (
            <MutedOk>
              Nenhum número bloqueado, limitado, com qualidade vermelha ou token vencendo em 7 dias.
            </MutedOk>
          )}
        </Box>
      </div>
    </>
  );
}

function Partners({ p }: { p: DashboardPartners }) {
  const AutoIcon = p.auto_suspend ? ShieldAlert : ShieldCheck;
  return (
    <>
      <p
        className={cn(
          "flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm",
          p.auto_suspend ? "border-warning/40 bg-warning/10" : "border-success/40 bg-success/10"
        )}
      >
        <AutoIcon
          className={cn("size-4 shrink-0", p.auto_suspend ? "text-warning" : "text-success")}
          aria-hidden="true"
        />
        <span>
          {p.auto_suspend ? (
            <>
              <strong>Suspensão automática ligada:</strong> cliente com a mensalidade {p.grace_days}{" "}
              dias em atraso é suspenso pela rotina.
            </>
          ) : (
            <>
              <strong>Suspensão automática desligada:</strong> a rotina só manda os avisos.
            </>
          )}
        </span>
      </p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        <Kpi
          icon={Users}
          value={formatInt(p.partners_active)}
          label="parceiros ativos"
          extra={`${p.partners.length} cadastrados`}
        />
        <Kpi
          icon={Building2}
          value={formatInt(p.clients_partner)}
          label="clientes de parceiros"
          extra={`${formatInt(p.clients_direct)} clientes diretos da AG3`}
        />
        <Kpi
          icon={UserCheck}
          value={p.staff.map((s) => s.count).join("/")}
          label="equipe AG3 (N1/N2/N3)"
        />
        <Kpi
          icon={CreditCard}
          value={formatInt(p.billing.enrolled)}
          label="mensalidades cadastradas"
          extra={`${p.billing.partner_clients_without} cliente(s) de parceiro sem vencimento`}
        />
        <Kpi
          icon={Clock}
          value={formatInt(p.billing.due_soon)}
          label="vencem em até 3 dias"
          tone={p.billing.due_soon ? "warning" : undefined}
        />
        <Kpi
          icon={AlertTriangle}
          value={formatInt(p.billing.overdue)}
          label="em atraso"
          tone={p.billing.overdue ? "danger" : undefined}
          extra={`${p.billing.postponed} com suspensão adiada`}
        />
        <Kpi
          icon={ShieldAlert}
          value={formatInt(p.billing.suspended)}
          label="suspensas pela mensalidade"
          tone={p.billing.suspended ? "danger" : undefined}
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Box title="Parceiros" count={p.partners.length}>
          {p.partners.length ? (
            <Table head={["Parceiro", "Clientes", "Equipe", "Em atraso", "Último acesso"]}>
              {p.partners.map((x) => {
                const ratio = x.max ? Math.min(100, Math.round((x.clients / x.max) * 100)) : 0;
                return (
                  <tr key={x.id}>
                    <td>
                      <span className="font-medium text-foreground">{x.name}</span>{" "}
                      {x.status !== "active" && (
                        <Badge tone="warning" dot>
                          {x.status}
                        </Badge>
                      )}
                    </td>
                    <td className="tabular-nums">
                      <div>
                        {x.clients}
                        {x.max !== null && `/${x.max}`}{" "}
                        {x.full && (
                          <Badge tone="warning" dot>
                            cheio
                          </Badge>
                        )}
                      </div>
                      {x.max !== null && x.max > 0 && (
                        <div className="mt-1 h-1.5 w-16 overflow-hidden rounded-full bg-muted">
                          <div
                            className={cn(
                              "h-full rounded-full",
                              x.full ? "bg-warning" : "bg-primary"
                            )}
                            style={{ width: `${ratio}%` }}
                          />
                        </div>
                      )}
                    </td>
                    <td className="tabular-nums">{x.members}</td>
                    <td>
                      {x.late ? (
                        <Badge tone="danger" dot>
                          {x.late}
                        </Badge>
                      ) : (
                        "0"
                      )}
                    </td>
                    <td className="text-muted-foreground">{x.last_access_ago}</td>
                  </tr>
                );
              })}
            </Table>
          ) : (
            <Muted>Nenhum parceiro cadastrado (o cadastro é no Django Admin).</Muted>
          )}
        </Box>
        <Box
          title="Mensalidades em atraso"
          count={p.late.length}
          countTone={p.late.length ? "danger" : "success"}
        >
          {p.late.length ? (
            <Table head={["Cliente", "Vencimento", "Dias", "Suspensão"]}>
              {p.late.map((r) => (
                <tr key={r.company_id}>
                  <td>
                    {r.direct ? (
                      <Link
                        to={`/mensalidade/${r.company_id}`}
                        className="font-medium text-primary hover:underline"
                      >
                        {r.company}
                      </Link>
                    ) : (
                      <span className="font-medium text-foreground">{r.company}</span>
                    )}
                    <p className="text-xs text-muted-foreground">{r.partner || "cliente direto"}</p>
                  </td>
                  <td className="tabular-nums">{formatDate(r.due_date)}</td>
                  <td className="tabular-nums">{r.days_late}</td>
                  <td>
                    {r.suspended ? (
                      <Badge tone="danger" dot>
                        suspensa
                      </Badge>
                    ) : !p.auto_suspend ? (
                      <span className="text-muted-foreground">desligada</span>
                    ) : (
                      <>
                        {formatDate(r.suspend_on)}{" "}
                        {r.postponed && (
                          <Badge tone="warning" dot>
                            adiada
                          </Badge>
                        )}{" "}
                        {r.days_to_suspension >= 0 && r.days_to_suspension <= 3 && (
                          <Badge tone="danger" dot>
                            em {r.days_to_suspension} d
                          </Badge>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <MutedOk>Nenhuma mensalidade em atraso.</MutedOk>
          )}
        </Box>
      </div>
    </>
  );
}

function Onboarding({ b }: { b: DashboardOnboarding }) {
  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Kpi
          icon={Rocket}
          value={formatInt(b.rows.length)}
          label="empresas novas"
          extra={`${b.complete} com os ${b.steps_total} passos feitos`}
        />
        <Kpi
          icon={Clock}
          value={formatInt(b.stuck)}
          label="paradas há 7 dias ou mais"
          tone={b.stuck ? "warning" : undefined}
          extra="com algum passo pendente"
        />
        <Kpi
          icon={MessageSquare}
          value={formatInt(b.stalled.length)}
          label="clientes sem conversa no mês"
          tone={b.stalled.length ? "warning" : undefined}
          extra="com mais de 30 dias de casa"
        />
      </div>
      <Box title={`Empresas criadas nos últimos ${b.days} dias`} count={b.rows.length}>
        {b.rows.length ? (
          <>
            <Table head={["Empresa", "Criada", "Usuários", "Canais", "IA", "Conversas", "Passos"]}>
              {b.rows.map((r) => {
                const doneCount = r.steps.filter((s) => s.done).length;
                const pct = r.steps.length ? Math.round((doneCount / r.steps.length) * 100) : 0;
                return (
                  <tr key={r.id}>
                    <td>
                      <Company id={r.id} name={r.name} direct={r.direct} />{" "}
                      {r.suspended && (
                        <Badge tone="danger" dot>
                          suspensa
                        </Badge>
                      )}
                      <p className="text-xs text-muted-foreground">
                        {r.partner || "cliente direto"}
                      </p>
                    </td>
                    <td className="whitespace-nowrap tabular-nums">
                      {formatDate(r.created_at)}
                      <p className="text-xs text-muted-foreground">{r.age_days} d</p>
                    </td>
                    <td className="tabular-nums">
                      {r.logged}/{r.users}
                      <p className="text-xs text-muted-foreground">entraram</p>
                    </td>
                    <td className="tabular-nums">
                      {r.connected}/{r.channels}
                      {r.meta > 0 && <p className="text-xs text-muted-foreground">{r.meta} Meta</p>}
                    </td>
                    <td className="tabular-nums">{r.assistants}</td>
                    <td className="tabular-nums">{r.conversations}</td>
                    <td>
                      <div className="mb-1.5 flex items-center gap-2">
                        <div className="h-1.5 w-20 overflow-hidden rounded-full bg-muted">
                          <div
                            className={cn(
                              "h-full rounded-full transition-all",
                              pct === 100 ? "bg-success" : "bg-primary"
                            )}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-medium tabular-nums text-muted-foreground">
                          {doneCount}/{r.steps.length}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {r.steps.map((s) => (
                          <Badge key={s.label} tone={s.done ? "success" : "neutral"}>
                            {s.done ? "✓" : "○"} {s.label}
                          </Badge>
                        ))}
                      </div>
                      {r.next ? (
                        <p
                          className={cn(
                            "mt-1 text-xs",
                            r.age_days >= 7 ? "text-warning" : "text-muted-foreground"
                          )}
                        >
                          Próximo: {r.next}
                        </p>
                      ) : (
                        <p className="mt-1 text-xs font-medium text-success">Implantada</p>
                      )}
                    </td>
                  </tr>
                );
              })}
            </Table>
            <p className="mt-4 border-t border-border/50 pt-3 text-xs text-muted-foreground">
              "Entraram" = usuários que já abriram uma sessão no painel ou no app. Canal conectado
              vale Z-API, Wafly ou número Meta.
            </p>
          </>
        ) : (
          <Muted>Nenhuma empresa criada nos últimos {b.days} dias.</Muted>
        )}
      </Box>
      <Box
        title={`Clientes sem conversa no mês (${b.stalled.length})`}
        count={b.has_snapshot ? b.stalled.length : undefined}
        countTone={b.stalled.length ? "warning" : "success"}
      >
        {!b.has_snapshot ? (
          <Muted>Aguardando o primeiro retrato de consumo do mês (rotina diária).</Muted>
        ) : b.stalled.length ? (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {b.stalled.map((s) => (
              <li
                key={s.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-border/60 bg-muted/30 px-3 py-2.5 text-sm"
              >
                <Company id={s.id} name={s.name} direct={s.direct} />
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                  desde {formatDate(s.created_at)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <MutedOk>Todos os clientes com mais de 30 dias tiveram conversa neste mês.</MutedOk>
        )}
      </Box>
    </>
  );
}

const SAUDE_CONTA: Record<string, { label: string; tone: Tone }> = {
  ok: { label: "conta ok", tone: "success" },
  atencao: { label: "conta pede atenção", tone: "warning" },
  bloqueada: { label: "conta bloqueada", tone: "danger" },
};

/** Marketing dos clientes (adendo nu): para o suporte achar pixel parado, token vencido ou conta bloqueada. */
export function Marketing({ m }: { m: DashboardMarketing }) {
  return (
    <Box
      title="Marketing dos clientes"
      count={m.problems}
      countTone={m.problems ? "warning" : "success"}
    >
      <p className="mb-4 text-sm text-muted-foreground">
        {m.ads_connected} com Meta Ads conectado, {m.conversions_active} com conversões ligadas,{" "}
        {m.problems} com algo a olhar. Envios à Meta dos últimos {m.window_days} dias.
      </p>
      {m.rows.length ? (
        <>
          <Table
            head={[
              "Empresa",
              "Meta Ads",
              "Último sync",
              "Conversões",
              "Enviadas",
              "Recusadas",
              "Na fila",
              "O que olhar",
            ]}
          >
            {m.rows.map((r) => {
              const saude = SAUDE_CONTA[r.ads_health];
              return (
                <tr key={r.id}>
                  <td>
                    <Company id={r.id} name={r.name} direct={r.direct} />{" "}
                    {r.suspended && (
                      <Badge tone="danger" dot>
                        suspensa
                      </Badge>
                    )}
                    <p className="text-xs text-muted-foreground">{r.partner || "cliente direto"}</p>
                  </td>
                  <td>
                    {r.ads_connected ? (
                      <>
                        <span className="text-foreground">{r.ads_account || "conectado"}</span>
                        {saude && saude.tone !== "success" && (
                          <p>
                            <Badge tone={saude.tone}>{saude.label}</Badge>
                          </p>
                        )}
                      </>
                    ) : (
                      <span className="text-muted-foreground">não conectado</span>
                    )}
                  </td>
                  <td className="whitespace-nowrap tabular-nums">
                    {r.ads_last_sync_at ? formatDateTime(r.ads_last_sync_at) : "—"}
                    {r.ads_status && r.ads_status !== "ok" && (
                      <p className="text-xs text-muted-foreground">{r.ads_status}</p>
                    )}
                  </td>
                  <td>
                    {r.conv_active ? (
                      <>
                        ligadas
                        {!r.conv_dataset && (
                          <p>
                            <Badge tone="warning">sem dataset</Badge>
                          </p>
                        )}
                        {r.conv_last_sent_at && (
                          <p className="text-xs text-muted-foreground">
                            último envio {formatDateTime(r.conv_last_sent_at)}
                          </p>
                        )}
                      </>
                    ) : (
                      <span className="text-muted-foreground">desligadas</span>
                    )}
                  </td>
                  <td className="tabular-nums">{formatInt(r.conv_sent)}</td>
                  <td className="tabular-nums">{formatInt(r.conv_refused)}</td>
                  <td className="tabular-nums">{formatInt(r.conv_stuck)}</td>
                  <td>
                    {r.problems.length ? (
                      <div className="flex flex-wrap gap-1">
                        {r.problems.map((p) => (
                          <Badge key={p} tone="warning">
                            {p}
                          </Badge>
                        ))}
                      </div>
                    ) : (
                      <Badge tone="success">ok</Badge>
                    )}
                  </td>
                </tr>
              );
            })}
          </Table>
          <p className="mt-4 border-t border-border/50 pt-3 text-xs text-muted-foreground">
            "Na fila" = conversões esperando envio há mais de 30 minutos: o worker de conversões
            está parado ou sem réplica. "Recusadas" inclui as que esgotaram as tentativas.
          </p>
        </>
      ) : (
        <Muted>Nenhum cliente com Meta Ads conectado ou conversões ligadas.</Muted>
      )}
    </Box>
  );
}

/** Cores da divisão do custo (mesma paleta validada dos gráficos do painel; o texto ao lado leva o valor). */
const CUSTO_TIPO: Record<CostKind, { label: string; color: string }> = {
  ia: { label: "IA", color: "#3b82f6" },
  voz: { label: "Voz", color: "#d97706" },
  outros: { label: "Outros", color: "#0d9488" },
};
const TIPOS: CostKind[] = ["ia", "voz", "outros"];
const money = (value: number, currency: string) => formatCost({ [currency]: value });

type CostsBlock = NonNullable<StaffDashboard["costs"]>;
const TOPO = 5;

const pct = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0);

/** Barra horizontal dividida por tipo; `escala` = valor que ocupa a largura toda. */
function BarraTipos({
  parts,
  escala,
  className,
}: {
  parts: Partial<Record<CostKind, number>>;
  escala: number;
  className?: string;
}) {
  if (escala <= 0) return null;
  return (
    <div className={cn("flex w-full gap-0.5", className)} aria-hidden="true">
      {TIPOS.filter((k) => (parts[k] ?? 0) > 0).map((k) => (
        <span
          key={k}
          className="h-full rounded-[3px]"
          style={{
            width: `${((parts[k] ?? 0) / escala) * 100}%`,
            backgroundColor: CUSTO_TIPO[k].color,
          }}
        />
      ))}
    </div>
  );
}

function Nome({ r }: { r: DashboardCosts["rows"][number] }) {
  return (
    <span className="min-w-0 truncate">
      {r.id ? (
        <Company id={r.id} name={r.name} direct={r.direct} />
      ) : (
        <span className="font-medium text-foreground">{r.name}</span>
      )}
      <span className="ml-1.5 text-xs text-muted-foreground">
        {r.id ? r.partner || "cliente direto" : "agentes do sistema"}
      </span>
      {r.suspended && (
        <Badge tone="danger" dot className="ml-1.5">
          suspensa
        </Badge>
      )}
    </span>
  );
}

function TabelaCustos({ rows }: { rows: DashboardCosts["rows"] }) {
  return (
    <Table head={["Empresa", "Total", "IA", "Voz", "Outros", "Áudio", "De onde veio"]}>
      {rows.map((r) => (
        <tr key={r.id ?? `sistema-${r.currency}`}>
          <td>
            <Nome r={r} />
          </td>
          <td className="whitespace-nowrap font-semibold tabular-nums text-foreground">
            {money(r.total, r.currency)}
          </td>
          <td className="whitespace-nowrap tabular-nums">{money(r.ia, r.currency)}</td>
          <td className="whitespace-nowrap tabular-nums">{money(r.voz, r.currency)}</td>
          <td className="whitespace-nowrap tabular-nums">{money(r.outros, r.currency)}</td>
          <td className="whitespace-nowrap tabular-nums">
            {r.audio_minutes ? `${formatInt(r.audio_minutes)} min` : "—"}
          </td>
          <td className="text-xs text-muted-foreground">
            {r.features.map((f) => `${f.label} ${money(f.value, r.currency)}`).join(" · ")}
          </td>
        </tr>
      ))}
    </Table>
  );
}

/**
 * Custo de IA e voz no mês (adendo oe): o total, em quê (IA × voz × outros e por recurso) e de quais clientes, à vista
 * no topo da Visão geral. Só para o admin global e o financeiro (adendo of): para os outros o backend não manda `costs`
 * e o quadro não aparece. O detalhe completo fica no Financeiro (`/custos`).
 */
export function PainelCusto({
  costs,
  retrato,
}: {
  costs: CostsBlock;
  retrato?: DashboardOverview;
}) {
  const [todos, setTodos] = useState(false);
  const c = costs?.ok ? costs.data : undefined;
  const t = c?.totals.find((x) => x.currency === "USD") ?? c?.totals[0];
  const cur = t?.currency ?? "USD";
  const total = t
    ? money(t.total, cur)
    : retrato
      ? formatCost(Object.fromEntries(retrato.cost.map((x) => [x.currency, x.value])))
      : "—";
  const clientes = c ? c.rows.filter((r) => r.currency === cur && r.total > 0) : [];
  const maior = clientes[0]?.total ?? 0;
  const recursos = c ? c.by_feature.filter((f) => f.currency === cur).slice(0, 6) : [];
  const maiorRecurso = recursos[0]?.value ?? 0;
  const audio = c ? c.rows.reduce((n, r) => n + r.audio_minutes, 0) : (retrato?.audio_minutes ?? 0);

  return (
    <section
      id="custos"
      aria-label="Custo de IA e voz no mês"
      className="surface min-w-0 overflow-hidden border border-border/60"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border/60 p-4">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
          >
            <DollarSign className="size-4" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-foreground">Custo de IA e voz no mês</h3>
            <p className="mt-1 text-3xl font-bold tracking-tight tabular-nums text-foreground">
              {total}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {c ? `${formatMonth(c.month)} · ao vivo` : "retrato diário"}
              {` · ${formatInt(audio)} min de áudio`}
              {c && ` · ${c.clients} cliente${c.clients === 1 ? "" : "s"} com custo`}
            </p>
          </div>
        </div>
        {t && t.total > 0 && (
          <div className="w-full max-w-xl space-y-2">
            <BarraTipos parts={t} escala={t.total} className="h-3" />
            <ul className="flex flex-wrap gap-x-5 gap-y-1 text-xs" aria-label="Divisão do custo">
              {TIPOS.filter((k) => t[k] > 0).map((k) => (
                <li key={k} className="flex items-center gap-1.5 text-muted-foreground">
                  <span
                    aria-hidden="true"
                    className="size-2.5 rounded-full"
                    style={{ backgroundColor: CUSTO_TIPO[k].color }}
                  />
                  {CUSTO_TIPO[k].label}
                  <span className="font-semibold tabular-nums text-foreground">
                    {money(t[k], cur)}
                  </span>
                  <span className="tabular-nums">({pct(t[k], t.total)}%)</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {c?.alerts_open ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-warning/10 px-4 py-2.5 text-sm">
          <span className="flex items-center gap-2 text-foreground">
            <AlertTriangle className="size-4 shrink-0 text-warning" aria-hidden="true" />
            {c.alerts_open === 1
              ? "1 alerta de consumo não visto neste mês"
              : `${formatInt(c.alerts_open)} alertas de consumo não vistos neste mês`}
          </span>
          <Link
            to="/custos?aba=alertas"
            className="text-sm font-medium text-primary hover:underline"
          >
            Ver os alertas
          </Link>
        </div>
      ) : null}

      {!costs.ok ? (
        <div className="p-4">
          <Unavailable what="Custo por cliente" error={costs.error} />
        </div>
      ) : !clientes.length && !recursos.length ? (
        <div className="p-4">
          <Muted>Nenhum custo registrado neste mês.</Muted>
        </div>
      ) : (
        <>
          <div className="grid gap-6 p-4 lg:grid-cols-2">
            <div className="min-w-0">
              <h4 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                De quais clientes
              </h4>
              <ol className="space-y-3" aria-label="Clientes com mais custo">
                {clientes.slice(0, TOPO).map((r) => (
                  <li key={r.id ?? "sistema"} className="space-y-1">
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <Nome r={r} />
                      <span className="shrink-0 font-semibold tabular-nums text-foreground">
                        {money(r.total, cur)}
                        <span className="ml-1 text-xs font-normal text-muted-foreground">
                          {pct(r.total, t?.total ?? 0)}%
                        </span>
                      </span>
                    </div>
                    <BarraTipos parts={r} escala={maior} className="h-2" />
                    <p className="text-xs text-muted-foreground">
                      {r.features
                        .slice(0, 3)
                        .map((f) => `${f.label} ${money(f.value, cur)}`)
                        .join(" · ")}
                    </p>
                  </li>
                ))}
              </ol>
            </div>
            <div className="min-w-0">
              <h4 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Em quê
              </h4>
              <ul className="space-y-3" aria-label="Custo por recurso">
                {recursos.map((f) => (
                  <li key={`${f.label}-${f.kind}`} className="space-y-1">
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="min-w-0 truncate text-foreground">
                        {f.label}
                        <span className="ml-1.5 text-xs text-muted-foreground">
                          {CUSTO_TIPO[f.kind].label}
                        </span>
                      </span>
                      <span className="shrink-0 font-semibold tabular-nums text-foreground">
                        {money(f.value, cur)}
                      </span>
                    </div>
                    <BarraTipos
                      parts={{ [f.kind]: f.value }}
                      escala={maiorRecurso}
                      className="h-2"
                    />
                  </li>
                ))}
              </ul>
            </div>
          </div>
          {c && c.rows.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-t border-border/60 px-4 py-3">
              <Button variant="outline" size="sm" onClick={() => setTodos((v) => !v)}>
                {todos ? "Esconder a tabela" : `Ver todos os clientes (${c.rows.length})`}
              </Button>
              <Link
                to="/custos"
                className="text-sm font-medium text-primary underline-offset-2 hover:underline"
              >
                Abrir o Financeiro
              </Link>
            </div>
          )}
          {todos && c && (
            <div className="border-t border-border/60 p-4">
              <TabelaCustos rows={c.rows} />
            </div>
          )}
          <p className="border-t border-border/50 px-4 py-3 text-xs text-muted-foreground">
            Voz = ligações do agente de voz, números de telefone e áudio sintetizado. Outros =
            prospecção no Google Maps. O resto é IA (atendimento, transcrição, imagens, resumos,
            base de conhecimento). Conta ao vivo das chamadas registradas; o detalhe linha a linha
            está em Registros de uso, no Django Admin.
          </p>
        </>
      )}
    </section>
  );
}

function Body({ d }: { d: StaffDashboard }) {
  return (
    <div className="space-y-10">
      {d.health && <Health h={d.health} />}
      <Section
        id="visao"
        icon={BarChart3}
        title="Visão geral"
        hint="Quem usa, quanto trafega, quais canais precisam de atenção e de qual cliente vem o custo de IA e voz."
      >
        {d.overview.ok ? (
          <Overview o={d.overview.data}>
            {d.costs && <PainelCusto costs={d.costs} retrato={d.overview.data} />}
          </Overview>
        ) : (
          <>
            <Unavailable what="Visão geral" error={d.overview.error} />
            {d.costs && <PainelCusto costs={d.costs} />}
          </>
        )}
      </Section>
      <Section
        id="parceiros"
        icon={CreditCard}
        title="Parceiros e mensalidades"
        hint="Contratos, equipe, uso do Painel de Parcerias e quem está em atraso."
      >
        {d.partners.ok ? (
          <Partners p={d.partners.data} />
        ) : (
          <Unavailable what="Parceiros" error={d.partners.error} />
        )}
      </Section>
      <Section
        id="implantacao"
        icon={Rocket}
        title="Implantação"
        hint="Empresas novas, o que já fizeram e o próximo passo; clientes antigos sem conversa no mês; e o marketing (Meta Ads e conversões) de cada cliente."
      >
        {d.onboarding.ok ? (
          <Onboarding b={d.onboarding.data} />
        ) : (
          <Unavailable what="Implantação" error={d.onboarding.error} />
        )}
        {d.marketing &&
          (d.marketing.ok ? (
            <Marketing m={d.marketing.data} />
          ) : (
            <Unavailable what="Marketing dos clientes" error={d.marketing.error} />
          ))}
      </Section>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" role="status">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin text-primary" aria-hidden="true" />
        <span>Montando a visão…</span>
      </div>
      <div className="surface h-14 animate-pulse" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <div key={n} className="surface h-28 animate-pulse" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="surface h-52 animate-pulse" />
        <div className="surface h-52 animate-pulse" />
      </div>
    </div>
  );
}

/** Visão AG3 (adendo lz): o dashboard do Django Admin no painel, só para a equipe AG3. */
export function VisaoAG3Page() {
  const client = useQueryClient();
  const query = useQuery({ queryKey: KEY, queryFn: () => staffApi.dashboard() });
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try {
      client.setQueryData(KEY, await staffApi.dashboard(true));
    } catch {
      await query.refetch();
    } finally {
      setRefreshing(false);
    }
  };
  const d = query.data;
  const overdueCount = d?.partners.ok ? d.partners.data.billing.overdue : 0;
  const stuckCount = d?.onboarding.ok ? d.onboarding.data.stuck : 0;

  return (
    <>
      <PageHeader title="Visão AG3">
        Saúde do sistema, uso, parceiros e implantação de todas as empresas. Clientes de parceiros
        aparecem aqui, mas o detalhe deles continua com o parceiro.
      </PageHeader>
      {d && (
        <div className="surface sticky top-3 z-10 mb-6 flex flex-wrap items-center justify-between gap-3 border border-border/70 bg-card/95 px-3.5 py-2.5 backdrop-blur">
          <nav aria-label="Seções" className="flex flex-wrap items-center gap-1.5 text-sm">
            {d.health && (
              <a
                href="#saude"
                className="inline-flex min-h-9 items-center gap-2 rounded-full bg-muted/60 px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
              >
                <Activity className="size-3.5 text-primary" aria-hidden="true" />
                <span>Saúde</span>
                <Dot status={d.health.overall} />
              </a>
            )}
            <a
              href="#visao"
              className="inline-flex min-h-9 items-center gap-2 rounded-full bg-muted/60 px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <BarChart3 className="size-3.5 text-primary" aria-hidden="true" />
              <span>Visão geral</span>
            </a>
            <a
              href="#parceiros"
              className="inline-flex min-h-9 items-center gap-2 rounded-full bg-muted/60 px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <CreditCard className="size-3.5 text-primary" aria-hidden="true" />
              <span>Parceiros</span>
              {overdueCount > 0 && (
                <span className="rounded-full bg-destructive/15 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-destructive">
                  {formatInt(overdueCount)}
                </span>
              )}
            </a>
            <a
              href="#implantacao"
              className="inline-flex min-h-9 items-center gap-2 rounded-full bg-muted/60 px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <Rocket className="size-3.5 text-primary" aria-hidden="true" />
              <span>Implantação</span>
              {stuckCount > 0 && (
                <span className="rounded-full bg-warning/15 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-warning">
                  {formatInt(stuckCount)}
                </span>
              )}
            </a>
          </nav>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs tabular-nums text-muted-foreground">
              <Clock className="size-3.5" aria-hidden="true" />
              Atualizado {formatDateTime(d.generated_at)} · {formatInt(d.ms)} ms
            </span>
            <Button size="sm" variant="outline" loading={refreshing} onClick={() => void refresh()}>
              <RefreshCw aria-hidden="true" />
              Atualizar
            </Button>
          </div>
        </div>
      )}
      {query.isPending ? (
        <DashboardSkeleton />
      ) : query.isError ? (
        <ErrorText>{query.error.message}</ErrorText>
      ) : d ? (
        <Body d={d} />
      ) : null}
    </>
  );
}
