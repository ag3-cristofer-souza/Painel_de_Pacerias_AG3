import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  BellRing,
  Calendar,
  ChevronDown,
  CreditCard,
  Crown,
  DollarSign,
  History as HistoryIcon,
  Layers,
  LifeBuoy,
  LogIn,
  Mail,
  MessageSquare,
  Mic,
  PauseCircle,
  Phone,
  PlayCircle,
  Receipt,
  ScrollText,
  Settings2,
  ShieldAlert,
  UserPlus,
  Users as UsersIcon,
  Wifi,
  type LucideIcon,
} from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError } from "@/api/client";
import { partnersApi, type ClientRole, type CompanyDetail, type CompanyUser } from "@/api/partners";
import { AlertList } from "@/features/alertas/AlertList";
import { AsaasPanel } from "@/features/asaas/AsaasPanel";
import { FirstInvoiceCard } from "@/features/asaas/FirstInvoiceCard";
import { AuditList } from "@/features/auditoria/AuditList";
import { usePanel } from "@/features/auth/AuthProvider";
import { ResendInvite } from "@/features/convite/ResendInvite";
import { BillingPanel } from "@/features/mensalidade/BillingPanel";
import { VoiceNumbersPanel } from "@/features/numeros/VoiceNumbersPanel";
import { canSeeAudit } from "@/features/shell/navigation";
import {
  formatCost,
  formatDate,
  formatDateTime,
  formatInt,
  formatMinutes,
  formatMonth,
  inDays,
  localIsoDate,
} from "@/lib/format";
import {
  COMPANY_ROLE_LABELS,
  SUSPENSION_EFFECTS,
  USER_STATUS,
  label,
  planStatus,
} from "@/lib/labels";
import { canHandleTickets } from "@/lib/support";
import { cn } from "@/lib/utils";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { ErrorText } from "@/ui/feedback";
import { Field, TextArea } from "@/ui/field";
import { DeactivateUser } from "./DeactivateUser";
import { EditUserEmail } from "./EditUserEmail";
import { lastChangeBy } from "./lastChange";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const second = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + second).toUpperCase() || "?";
}

function Section({
  id,
  icon: Icon,
  title,
  badge,
  aside,
  children,
}: {
  id?: string;
  icon?: LucideIcon;
  title: string;
  badge?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="surface scroll-mt-20 border border-border/60 p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border/50 pb-3">
        <div className="flex items-center gap-2.5">
          {Icon && (
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
            >
              <Icon className="size-4" />
            </span>
          )}
          <h2 className="text-base font-semibold text-foreground">{title}</h2>
          {badge}
        </div>
        {aside && <span className="text-xs text-muted-foreground">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function Stat({
  label: name,
  value,
  hint,
  icon: Icon,
  current,
  limit,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: LucideIcon;
  current?: number;
  limit?: number;
}) {
  const pct =
    limit && limit > 0 && current !== undefined
      ? Math.min(100, Math.round((current / limit) * 100))
      : null;
  const barColor =
    pct === null ? "" : pct >= 100 ? "bg-destructive" : pct >= 85 ? "bg-warning" : "bg-primary";

  return (
    <div className="flex flex-col justify-between rounded-xl border border-border/60 bg-muted/35 p-3.5">
      <div className="flex items-start justify-between gap-2">
        <dt className="text-xs font-medium text-muted-foreground">{name}</dt>
        <span
          aria-hidden="true"
          className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-background text-primary shadow-sm"
        >
          <Icon className="size-3.5" />
        </span>
      </div>
      <dd className="mt-2 text-xl font-bold tracking-tight tabular-nums text-foreground">
        {value}
      </dd>
      {(hint || pct !== null) && (
        <dd className="mt-2 space-y-1.5">
          {pct !== null && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={cn("h-full rounded-full transition-all", barColor)}
                style={{ width: `${pct}%` }}
              />
            </div>
          )}
          {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
        </dd>
      )}
    </div>
  );
}

function ofLimit(value: number, limit?: number) {
  return limit ? `${formatInt(value)} de ${formatInt(limit)}` : formatInt(value);
}

function UsageNow({ company }: { company: CompanyDetail }) {
  const { usage, plan } = company;
  // custo dos provedores revela a margem da AG3: só quem vê o Financeiro (adendo ok)
  const costs = usePanel().can_see_costs === true;
  const minutes = Math.round(usage.usage_audio_seconds / 60);
  return (
    <Section id="uso" icon={Wifi} title="Uso deste mês" aside="Calculado agora">
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Stat
          icon={UsersIcon}
          label="Usuários ativos"
          value={ofLimit(usage.users_active, plan.users_limit)}
          hint={plan.users_limit ? "limite do plano" : undefined}
          current={usage.users_active}
          limit={plan.users_limit}
        />
        <Stat
          icon={Wifi}
          label="Canais"
          value={formatInt(usage.channels + usage.meta_channels)}
          hint={
            usage.meta_channels
              ? `${formatInt(usage.meta_channels)} da API oficial da Meta`
              : undefined
          }
        />
        <Stat icon={MessageSquare} label="Conversas novas" value={formatInt(usage.conversations)} />
        {costs && (
          <Stat icon={DollarSign} label="Custo de IA e voz" value={formatCost(usage.usage_cost)} />
        )}
        <Stat
          icon={Mic}
          label="Minutos de áudio"
          value={ofLimit(minutes, plan.minutes_limit)}
          hint={plan.minutes_limit ? "limite do plano" : undefined}
          current={minutes}
          limit={plan.minutes_limit}
        />
      </dl>
    </Section>
  );
}

function MonthlyHistory({ company }: { company: CompanyDetail }) {
  const costs = usePanel().can_see_costs === true;
  return (
    <Section
      id="historico"
      icon={HistoryIcon}
      title="Histórico mensal"
      aside="Retrato gravado todo dia; o mês corrente fecha no último dia"
    >
      {company.history.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Ainda sem retrato gravado para este cliente. O primeiro aparece no dia seguinte ao
          cadastro.
        </p>
      ) : (
        <div className="-mx-5 -mb-5 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
              <tr className="border-b border-border/60">
                <th className="px-5 py-2.5 font-medium">Mês</th>
                <th className="px-3 py-2.5 text-right font-medium">Usuários</th>
                <th className="px-3 py-2.5 text-right font-medium">Canais</th>
                <th className="px-3 py-2.5 text-right font-medium">Conversas</th>
                {costs && <th className="px-3 py-2.5 text-right font-medium">IA e voz</th>}
                <th className="px-5 py-2.5 text-right font-medium">Áudio</th>
              </tr>
            </thead>
            <tbody>
              {company.history.map((m) => (
                <tr
                  key={m.month}
                  className="border-b border-border/50 transition-colors last:border-0 hover:bg-muted/40"
                >
                  <td className="px-5 py-3 font-medium text-foreground">{formatMonth(m.month)}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{formatInt(m.users_active)}</td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {formatInt(m.channels + m.meta_channels)}
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {formatInt(m.conversations)}
                  </td>
                  {costs && (
                    <td className="px-3 py-3 text-right tabular-nums">
                      {formatCost(m.usage_cost)}
                    </td>
                  )}
                  <td className="px-5 py-3 text-right tabular-nums">
                    {formatMinutes(m.usage_audio_seconds)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

const CLIENT_ROLES: ClientRole[] = ["manager", "operator"];

/** Parceiro dono/admin; equipe AG3 N1–N3 e admin global (o servidor confere de novo). Servidor antigo: a regra de antes. */
function useCanManageUsers() {
  const panel = usePanel();
  return panel.can_manage_users ?? (panel.kind === "ag3" || panel.can_admin_workspaces);
}

function invalidateCompany(client: ReturnType<typeof useQueryClient>, companyId: string) {
  return Promise.all([
    client.invalidateQueries({ queryKey: ["company", companyId] }),
    client.invalidateQueries({ queryKey: ["portfolio"] }),
  ]);
}

/** Pessoa nova no cliente, convidada por e-mail (plano de papéis, D7): gestores só entram por aqui. */
function InviteUserForm({ company, onClose }: { company: CompanyDetail; onClose: () => void }) {
  const client = useQueryClient();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<ClientRole>("operator");
  const mutation = useMutation({
    mutationFn: () =>
      partnersApi.createCompanyUser(company.id, {
        full_name: name.trim(),
        email: email.trim(),
        role,
      }),
    onSuccess: async () => {
      await invalidateCompany(client, company.id);
      onClose();
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    mutation.mutate();
  };
  return (
    <form
      onSubmit={submit}
      className="mt-4 space-y-3 rounded-xl border border-primary/20 bg-primary/[0.02] p-4"
      aria-label="Convidar pessoa do cliente"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nome" value={name} onChange={(e) => setName(e.target.value)} required />
        <Field
          label="E-mail"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          leading={<Mail />}
          required
        />
      </div>
      <div className="space-y-1.5">
        <label htmlFor={`novo-papel-${company.id}`} className="block text-sm font-medium">
          Papel
        </label>
        <div className="relative inline-block">
          <select
            id={`novo-papel-${company.id}`}
            value={role}
            onChange={(e) => setRole(e.target.value as ClientRole)}
            className="min-h-11 appearance-none rounded-xl border border-input bg-background pl-3 pr-9 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {CLIENT_ROLES.map((r) => (
              <option key={r} value={r}>
                {label(COMPANY_ROLE_LABELS, r)}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        A pessoa recebe um e-mail para definir a senha. Pelo Painel dá para passar do limite de
        usuários do plano.
      </p>
      <ErrorText>{mutation.error?.message}</ErrorText>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={mutation.isPending} disabled={!name.trim() || !email.trim()}>
          Enviar convite
        </Button>
        <Button variant="ghost" onClick={onClose} disabled={mutation.isPending}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

function UserRow({
  company,
  user: u,
  canManage,
}: {
  company: CompanyDetail;
  user: CompanyUser;
  canManage: boolean;
}) {
  const client = useQueryClient();
  const st = u.status ? USER_STATUS[u.status] : undefined;
  const inactive = u.status === "inactive" || u.status === "suspended";
  const done = () => invalidateCompany(client, company.id);
  const update = useMutation({
    mutationFn: (change: { role?: ClientRole; status?: "active" | "inactive" }) =>
      partnersApi.updateCompanyUser(company.id, u.id, change),
    onSuccess: done,
  });
  const owner = useMutation({
    mutationFn: () => partnersApi.setCompanyOwner(company.id, u.id),
    onSuccess: done,
  });
  const [mode, setMode] = useState<"deactivate" | "email" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const busy = update.isPending || owner.isPending || mode !== null;
  const error = update.error ?? owner.error;
  const people = company.users.filter((p) => p.id !== u.id && (p.status ?? "active") === "active");
  const finish = async (mensagem: string) => {
    setMode(null);
    setNotice(mensagem || null);
    await done();
  };
  const canBeOwner =
    canManage && !u.is_owner && !inactive && (u.role === "manager" || u.role === "admin");
  const displayName = u.full_name || u.email;

  return (
    <li className="space-y-2 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
              inactive ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary"
            )}
          >
            {initials(displayName)}
          </span>
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 truncate text-sm font-medium text-foreground">
              <span>{displayName}</span>
              {u.is_owner && (
                <Badge tone="success" className="gap-1">
                  <Crown className="size-3" aria-hidden="true" /> Dono
                </Badge>
              )}
            </p>
            <p className="truncate text-xs text-muted-foreground">{u.email}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canManage && !u.is_owner ? (
            <div className="relative">
              <label className="sr-only" htmlFor={`papel-${u.id}`}>
                Papel de {displayName}
              </label>
              <select
                id={`papel-${u.id}`}
                value={u.role}
                disabled={busy}
                onChange={(e) => update.mutate({ role: e.target.value as ClientRole })}
                className="min-h-10 appearance-none rounded-xl border border-input bg-background pl-3 pr-8 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
              >
                {u.role === "admin" && (
                  <option value="admin" disabled>
                    {label(COMPANY_ROLE_LABELS, "admin")}
                  </option>
                )}
                {CLIENT_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {label(COMPANY_ROLE_LABELS, r)}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
            </div>
          ) : (
            <span className="text-xs font-medium text-muted-foreground">
              {label(COMPANY_ROLE_LABELS, u.role)}
            </span>
          )}
          {st && st.tone !== "success" && (
            <Badge tone={st.tone} dot>
              {st.label}
            </Badge>
          )}
          {u.pending_invite && (
            <Badge tone="warning" dot>
              Ainda não entrou
            </Badge>
          )}
          {canManage && (
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => {
                setNotice(null);
                setMode("email");
              }}
            >
              Corrigir e-mail
            </Button>
          )}
          {canManage && !u.is_owner && (
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => {
                setNotice(null);
                if (inactive) update.mutate({ status: "active" });
                else setMode("deactivate");
              }}
            >
              {inactive ? "Reativar" : "Inativar"}
            </Button>
          )}
          {canBeOwner && (
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => owner.mutate()}>
              Tornar dono
            </Button>
          )}
        </div>
      </div>
      {error && <ErrorText>{error.message}</ErrorText>}
      {notice && (
        <p role="status" className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
          {notice}
        </p>
      )}
      {mode === "deactivate" && (
        <DeactivateUser
          companyId={company.id}
          user={u}
          people={people}
          onDone={(resumo) => finish(`${displayName} foi inativado.${resumo ? ` ${resumo}` : ""}`)}
          onCancel={() => setMode(null)}
        />
      )}
      {mode === "email" && (
        <EditUserEmail
          companyId={company.id}
          user={u}
          onDone={finish}
          onCancel={() => setMode(null)}
        />
      )}
      {u.pending_invite && canManage && (
        <ResendInvite email={u.email} send={() => partnersApi.resendInvite(company.id, u.id)} />
      )}
    </li>
  );
}

function ClientUsers({ company }: { company: CompanyDetail }) {
  const canManage = useCanManageUsers();
  const [inviting, setInviting] = useState(false);
  return (
    <Section
      id="usuarios"
      icon={UsersIcon}
      title="Usuários do cliente"
      aside={`${formatInt(company.users.length)} no total`}
    >
      {company.users.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum usuário nesta empresa.</p>
      ) : (
        <ul className="divide-y divide-border/50">
          {company.users.map((u) => (
            <UserRow key={u.id} company={company} user={u} canManage={canManage} />
          ))}
        </ul>
      )}
      {canManage &&
        (inviting ? (
          <InviteUserForm company={company} onClose={() => setInviting(false)} />
        ) : (
          <Button variant="outline" className="mt-4" onClick={() => setInviting(true)}>
            <UserPlus aria-hidden="true" />
            Convidar pessoa
          </Button>
        ))}
      <p className="mt-4 border-t border-border/50 pt-3 text-xs leading-relaxed text-muted-foreground">
        Gestores só são criados, alterados e inativados por aqui. O dono do workspace é o gestor que
        ninguém do cliente supera: para inativá-lo, torne outro gestor dono antes. A equipe do
        parceiro não aparece aqui: ela entra nos clientes sem ocupar vaga do plano.
      </p>
    </Section>
  );
}

/**
 * O plano do cliente (D16, B.7): o dono ou administrador do parceiro troca por outro do contrato. A troca vale na hora e
 * fica no histórico da empresa.
 */
function PlanActions({ company }: { company: CompanyDetail }) {
  const panel = usePanel();
  const client = useQueryClient();
  const options = panel.allowed_plans ?? [];
  const current = company.plan.key;
  const [chosen, setChosen] = useState("");
  const mutation = useMutation({
    mutationFn: () => partnersApi.setCompanyPlan(company.id, chosen),
    onSuccess: async () => {
      setChosen("");
      await Promise.all([
        client.invalidateQueries({ queryKey: ["company", company.id] }),
        client.invalidateQueries({ queryKey: ["portfolio"] }),
      ]);
    },
  });
  const others = options.filter((option) => option.key !== current);
  const outside = !!current && !options.some((option) => option.key === current);
  const onboardingPct =
    company.onboarding && company.onboarding.total > 0
      ? Math.min(100, Math.round((company.onboarding.done / company.onboarding.total) * 100))
      : 0;

  return (
    <div className="space-y-3 text-sm">
      <div className="space-y-2">
        <p>
          Plano atual: <strong>{company.plan.name ?? "não informado"}</strong>
          {company.onboarding &&
            ` · ${formatInt(company.onboarding.done)} de ${formatInt(company.onboarding.total)} passos iniciais feitos`}
        </p>
        {company.onboarding && (
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={cn(
                "h-full rounded-full transition-all",
                onboardingPct >= 100 ? "bg-success" : "bg-primary"
              )}
              style={{ width: `${onboardingPct}%` }}
            />
          </div>
        )}
      </div>

      {!panel.can_admin_workspaces ? (
        <p className="text-muted-foreground">
          {panel.kind === "ag3"
            ? "O plano dos clientes diretos é trocado pela equipe AG3 no Django Admin."
            : "Só o dono ou um administrador do parceiro troca o plano do cliente."}
        </p>
      ) : others.length === 0 ? (
        <p className="text-muted-foreground">
          O seu contrato não tem outro plano para este cliente. Para liberar mais planos, fale com a
          AG3.
        </p>
      ) : (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            mutation.mutate();
          }}
        >
          {outside && (
            <p className="text-muted-foreground">
              O plano atual não está no seu contrato: se trocar, não dá para voltar a ele pelo
              painel.
            </p>
          )}
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Novo plano">
            {others.map((option) => (
              <label
                key={option.key}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-input bg-background px-4 transition-all hover:border-primary/40 has-[:checked]:border-primary has-[:checked]:bg-primary/5 has-[:checked]:font-semibold has-[:checked]:ring-1 has-[:checked]:ring-primary"
              >
                <input
                  type="radio"
                  name="novo-plano"
                  value={option.key}
                  checked={chosen === option.key}
                  onChange={() => {
                    mutation.reset();
                    setChosen(option.key);
                  }}
                  className="accent-primary"
                />
                {option.name}
              </label>
            ))}
          </div>
          {chosen && (
            <p className="rounded-xl bg-muted/50 p-3 text-xs leading-relaxed text-muted-foreground">
              A troca vale na hora: as telas e os limites do cliente passam a ser os do plano novo.
              Nada é apagado; o que ficar fora do plano só deixa de aparecer. Fica no histórico da
              empresa, com o seu nome.
            </p>
          )}
          <ErrorText>{mutation.error?.message}</ErrorText>
          <Button type="submit" loading={mutation.isPending} disabled={!chosen}>
            <Layers aria-hidden="true" />
            Trocar plano
          </Button>
        </form>
      )}
    </div>
  );
}

/** Suspender ou reativar à mão (= inativar o workspace, plano de papéis D10). Quem pode: dono ou administrador do
 * parceiro; na equipe AG3, o N3 e o admin global. */
function StatusActions({ company }: { company: CompanyDetail }) {
  const panel = usePanel();
  const client = useQueryClient();
  const suspended = company.plan.status === "suspended";
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState("");
  const [nonpayment, setNonpayment] = useState(false);

  const mutation = useMutation({
    mutationFn: () =>
      !suspended && nonpayment
        ? partnersApi.setCompanyStatus(company.id, "suspended", reason, true)
        : partnersApi.setCompanyStatus(company.id, suspended ? "active" : "suspended", reason),
    onSuccess: async () => {
      setConfirming(false);
      setReason("");
      setNonpayment(false);
      await Promise.all([
        client.invalidateQueries({ queryKey: ["company", company.id] }),
        client.invalidateQueries({ queryKey: ["portfolio"] }),
      ]);
    },
  });

  const error = mutation.error;
  const conflict = error instanceof ApiError && error.status === 409;

  // parceiro dono/admin; na AG3, N3, financeiro e admin global (plano de papéis, A4). Servidor antigo: a regra de antes.
  if (!(panel.can_suspend ?? panel.can_admin_workspaces)) {
    return (
      <p className="text-sm text-muted-foreground">
        {panel.kind === "ag3"
          ? "Na equipe AG3, só o N3, o financeiro e o admin global suspendem ou reativam o cliente."
          : "Só o dono ou um administrador do parceiro suspende ou reativa o cliente."}
      </p>
    );
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();
    mutation.mutate();
  };

  if (!confirming) {
    return (
      <Button
        variant={suspended ? "default" : "destructive"}
        onClick={() => {
          mutation.reset();
          setConfirming(true);
        }}
      >
        {suspended ? <PlayCircle aria-hidden="true" /> : <PauseCircle aria-hidden="true" />}
        {suspended ? "Reativar cliente" : "Suspender cliente"}
      </Button>
    );
  }

  return (
    <form
      onSubmit={submit}
      className={cn(
        "space-y-3 rounded-xl border p-4",
        suspended ? "border-border bg-muted/30" : "border-destructive/30 bg-destructive/[0.03]"
      )}
    >
      <p className="text-sm leading-relaxed">
        {suspended
          ? "Ao reativar, a empresa volta a entrar e a operar na hora. As conversas que chegaram durante a suspensão ficam na fila dos operadores; a IA não responde mensagens antigas."
          : `Ao suspender: ${SUSPENSION_EFFECTS} Vale na hora, até alguém reativar.`}
      </p>
      <TextArea
        label={suspended ? "Motivo da reativação" : "Motivo da suspensão"}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        maxLength={500}
        required
        hint="Fica no histórico da empresa, com o seu nome."
      />
      {!suspended && (
        <label className="flex items-start gap-2.5 text-sm">
          <input
            type="checkbox"
            className="mt-1 accent-primary"
            checked={nonpayment}
            onChange={(e) => setNonpayment(e.target.checked)}
          />
          <span>
            Por falta de pagamento
            <span className="block text-xs text-muted-foreground">
              O cliente recebe o aviso de que, em 5 dias, os números de voz serão liberados se ele
              continuar suspenso. Reativar antes cancela.
            </span>
          </span>
        </label>
      )}
      {error && (
        <ErrorText>
          {error.message}
          {conflict &&
            " Use as opções de mensalidade deste cliente para registrar o pagamento ou adiar a suspensão."}
        </ErrorText>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          type="submit"
          variant={suspended ? "default" : "destructive"}
          loading={mutation.isPending}
          disabled={!reason.trim()}
        >
          {suspended ? "Confirmar reativação" : "Confirmar suspensão"}
        </Button>
        <Button variant="ghost" onClick={() => setConfirming(false)} disabled={mutation.isPending}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

/** Onda 9 (adendo mw): a contagem dos 5 dias até os números de voz saírem, enquanto o cliente segue suspenso. */
function VoiceReleaseNotice({ release }: { release: NonNullable<CompanyDetail["voice_release"]> }) {
  const days = Math.round(
    (Date.parse(release.release_on) - Date.parse(localIsoDate())) / 86_400_000
  );
  const one = release.numbers.length === 1;
  return (
    <div
      role="status"
      className="mb-3 flex items-start gap-2.5 rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm"
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
      <div>
        <p className="font-semibold text-foreground">
          {one ? "Número de voz" : "Números de voz"} {one ? "será liberado" : "serão liberados"}{" "}
          {inDays(days)} ({formatDate(release.release_on)})
        </p>
        <p className="mt-1 text-muted-foreground">
          {release.numbers.join(", ")}. Suspenso por falta de pagamento: se continuar assim, o
          {one ? " número volta" : "s números voltam"} para a Twilio e{one ? " sai" : " saem"} da
          cobrança. Reativar antes cancela.
        </p>
      </div>
    </div>
  );
}

function ClientSkeleton() {
  return (
    <div className="space-y-5" role="status">
      <span className="sr-only">Carregando cliente</span>
      <div className="surface space-y-4 border border-border/60 p-5">
        <div className="flex items-center gap-3">
          <div className="size-12 animate-pulse rounded-2xl bg-muted" />
          <div className="space-y-2">
            <div className="h-6 w-48 animate-pulse rounded-lg bg-muted" />
            <div className="h-4 w-64 animate-pulse rounded bg-muted" />
          </div>
        </div>
      </div>
      <div className="surface h-12 animate-pulse" />
      <div className="surface h-48 animate-pulse" />
      <div className="surface h-48 animate-pulse" />
    </div>
  );
}

export function ClientePage() {
  const { id = "" } = useParams();
  const panel = usePanel();
  const query = useQuery({ queryKey: ["company", id], queryFn: () => partnersApi.company(id) });

  const back = (
    <Link
      to="/"
      className="mb-3 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      Carteira
    </Link>
  );

  if (query.isPending) {
    return (
      <>
        {back}
        <ClientSkeleton />
      </>
    );
  }

  if (query.isError) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return (
      <>
        {back}
        <div className="surface border border-border/60 p-6">
          <ErrorText>
            {notFound ? "Este cliente não está na sua carteira." : query.error.message}
          </ErrorText>
        </div>
      </>
    );
  }

  const company = query.data;
  const status = planStatus(company.plan.status);
  const suspended = company.plan.status === "suspended";
  const canManageUsers =
    panel.can_manage_users ?? (panel.kind === "ag3" || panel.can_admin_workspaces);
  const alertsCount = company.alerts?.length ?? 0;
  const lastBy = company.last_change
    ? lastChangeBy(company.last_change, panel.kind === "ag3")
    : null;
  const health = company.health;
  const healthTone = health
    ? health.danger > 0
      ? "danger"
      : health.alerts > 0
        ? "warning"
        : "success"
    : "neutral";

  return (
    <>
      {back}

      <header className="surface mb-5 border border-border/60 p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-3.5">
            <span
              aria-hidden="true"
              className={cn(
                "flex size-12 shrink-0 items-center justify-center rounded-2xl text-sm font-bold",
                suspended ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"
              )}
            >
              {initials(company.name)}
            </span>
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
                  {company.name}
                </h1>
                <Badge tone={status.tone} dot>
                  {status.label}
                </Badge>
                {health && (
                  <Badge tone={healthTone} dot>
                    {health.alerts === 0
                      ? "Sem alertas"
                      : `${formatInt(health.alerts)} ${health.alerts === 1 ? "alerta" : "alertas"}`}
                  </Badge>
                )}
              </div>
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Calendar className="size-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {company.plan.name ? `Plano ${company.plan.name} · ` : ""}
                  Cliente desde {formatDateTime(company.created_at)}
                  {company.last_change &&
                    ` · última modificação em ${formatDateTime(company.last_change.at)}${lastBy ? ` por ${lastBy}` : ""}`}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {company.enter_url && (
              <a
                href={company.enter_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
              >
                <LogIn className="size-4" aria-hidden="true" />
                Entrar no workspace
              </a>
            )}
            {canManageUsers && (
              <Link
                to={`/clientes/${encodeURIComponent(company.id)}/configuracao`}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-input bg-card px-4 text-sm font-semibold text-foreground shadow-sm transition-colors hover:bg-muted/60"
              >
                <Settings2 className="size-4 text-primary" aria-hidden="true" />
                Configuração do workspace
              </Link>
            )}
            {canHandleTickets(panel) && (
              <Link
                to={`/chamados?cliente=${encodeURIComponent(company.id)}`}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-input bg-card px-4 text-sm font-semibold text-foreground shadow-sm transition-colors hover:bg-muted/60"
              >
                <LifeBuoy className="size-4 text-primary" aria-hidden="true" />
                Chamados deste cliente
              </Link>
            )}
          </div>
        </div>
      </header>

      <div className="surface sticky top-3 z-10 mb-5 border border-border/70 bg-card/95 px-3 py-2 backdrop-blur">
        <nav aria-label="Seções do cliente" className="flex flex-wrap items-center gap-1.5">
          {alertsCount > 0 && (
            <a
              href="#alertas"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-muted/60 px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <BellRing className="size-3.5 text-warning" aria-hidden="true" />
              <span>Alertas</span>
              <span className="rounded-full bg-warning/15 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-warning">
                {formatInt(alertsCount)}
              </span>
            </a>
          )}
          <a
            href="#uso"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-muted/60 px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
          >
            <Wifi className="size-3.5 text-primary" aria-hidden="true" />
            <span>Uso</span>
          </a>
          <a
            href="#gestao"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-muted/60 px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
          >
            <Layers className="size-3.5 text-primary" aria-hidden="true" />
            <span>Plano e situação</span>
          </a>
          <a
            href="#financeiro"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-muted/60 px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
          >
            <Receipt className="size-3.5 text-primary" aria-hidden="true" />
            <span>Financeiro</span>
          </a>
          <a
            href="#historico"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-muted/60 px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
          >
            <HistoryIcon className="size-3.5 text-primary" aria-hidden="true" />
            <span>Histórico</span>
          </a>
          <a
            href="#usuarios"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-muted/60 px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
          >
            <UsersIcon className="size-3.5 text-primary" aria-hidden="true" />
            <span>Usuários</span>
            <span className="rounded-full bg-muted px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-muted-foreground">
              {formatInt(company.users.length)}
            </span>
          </a>
          {canSeeAudit(panel) && (
            <a
              href="#auditoria"
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-muted/60 px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
            >
              <ScrollText className="size-3.5 text-primary" aria-hidden="true" />
              <span>Auditoria</span>
            </a>
          )}
        </nav>
      </div>

      {suspended && (
        <div
          role="status"
          className="mb-4 flex items-start gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm"
        >
          <PauseCircle className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden="true" />
          <div>
            <p className="font-semibold text-destructive">Cliente suspenso</p>
            <p className="mt-1 text-foreground">{SUSPENSION_EFFECTS}</p>
          </div>
        </div>
      )}

      {company.first_invoice && (
        <div className="mb-4">
          <FirstInvoiceCard companyId={company.id} initial={company.first_invoice} />
        </div>
      )}

      <div className="space-y-5">
        {company.alerts && company.alerts.length > 0 && (
          <Section
            id="alertas"
            icon={BellRing}
            title="Alertas"
            badge={
              <Badge tone="warning" className="tabular-nums">
                {formatInt(company.alerts.length)}
              </Badge>
            }
          >
            <AlertList alerts={company.alerts} showCompany={false} grouped />
          </Section>
        )}

        <UsageNow company={company} />

        <div id="gestao" className="grid scroll-mt-20 gap-4 lg:grid-cols-2 lg:items-start">
          <Section icon={Layers} title="Plano">
            <PlanActions company={company} />
          </Section>
          <Section icon={ShieldAlert} title="Situação">
            {company.voice_release && <VoiceReleaseNotice release={company.voice_release} />}
            <StatusActions company={company} />
          </Section>
        </div>

        <div id="financeiro" className="scroll-mt-20 space-y-4">
          <Section icon={Receipt} title="Mensalidade">
            <BillingPanel companyId={company.id} />
          </Section>
          {panel.kind === "ag3" && (
            <Section icon={CreditCard} title="Cobrança no Asaas" aside="Só a equipe AG3">
              <AsaasPanel companyId={company.id} />
            </Section>
          )}
          {(panel.can_order_numbers ?? panel.can_see_costs) === true && (
            <Section
              icon={Phone}
              title="Números de voz"
              aside="Só o N3, o financeiro e o admin global"
            >
              <VoiceNumbersPanel companyId={company.id} />
            </Section>
          )}
        </div>

        <MonthlyHistory company={company} />
        <ClientUsers company={company} />

        {canSeeAudit(panel) && (
          <Section
            id="auditoria"
            icon={ScrollText}
            title="Auditoria"
            aside="O que acontece neste cliente"
          >
            <AuditList source="clients" companyId={company.id} />
          </Section>
        )}
      </div>
    </>
  );
}
