import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CirclePlus,
  Loader2,
  Search,
  X,
} from "lucide-react";
import { useState, type MouseEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { partnersApi, type PortfolioCompany } from "@/api/partners";
import { usePanel } from "@/features/auth/AuthProvider";
import { formatCost, formatDateTime, formatInt } from "@/lib/format";
import { planStatus } from "@/lib/labels";
import { useDebounced } from "@/lib/useDebounced";
import { cn } from "@/lib/utils";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { EmptyState, ErrorText } from "@/ui/feedback";
import { Field } from "@/ui/field";
import { lastChangeBy } from "./lastChange";
import { PageHeader } from "@/ui/page";

const PAGE_SIZE = 50;

const clientPath = (id: string) => `/clientes/${id}`;

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const second = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + second).toUpperCase() || "?";
}

function usersText(c: PortfolioCompany) {
  const limit = c.plan.users_limit;
  return limit
    ? `${formatInt(c.usage.users_active)} de ${formatInt(limit)}`
    : formatInt(c.usage.users_active);
}

function ChannelsCell({ c }: { c: PortfolioCompany }) {
  const total = c.usage.channels + c.usage.meta_channels;
  return c.usage.meta_channels ? (
    <span>
      {formatInt(total)}{" "}
      <span className="text-xs text-muted-foreground">
        ({formatInt(c.usage.meta_channels)} Meta)
      </span>
    </span>
  ) : (
    <span>{formatInt(total)}</span>
  );
}

/** Saúde do cliente: 100 = nenhum alerta. Some quando o servidor não manda (versão anterior). */
function HealthCell({ c }: { c: PortfolioCompany }) {
  if (!c.health) return <span className="text-muted-foreground">–</span>;
  const { score, alerts, danger } = c.health;
  const tone = danger > 0 ? "danger" : alerts > 0 ? "warning" : "success";
  return (
    <Badge tone={tone} dot>
      {alerts === 0 ? "Sem alertas" : `${formatInt(alerts)} ${alerts === 1 ? "alerta" : "alertas"}`}
      <span className="sr-only"> · saúde {score} de 100</span>
    </Badge>
  );
}

/** Quando o cliente foi criado e a última modificação no workspace (auditoria), com quem fez. */
function DatesCell({ c, staff }: { c: PortfolioCompany; staff: boolean }) {
  const by = c.last_change ? lastChangeBy(c.last_change, staff) : null;
  return (
    <div className="space-y-1 whitespace-nowrap text-xs">
      <p>
        <span className="text-muted-foreground">Criado </span>
        {formatDateTime(c.created_at)}
      </p>
      <p title={by ?? undefined}>
        <span className="text-muted-foreground">Modificado </span>
        {c.last_change ? formatDateTime(c.last_change.at) : "—"}
      </p>
      {by && <p className="max-w-48 truncate text-muted-foreground">por {by}</p>}
    </div>
  );
}

/** Passos iniciais do plano feitos pelo cliente (implantação). */
function OnboardingCell({ c, align = "right" }: { c: PortfolioCompany; align?: "left" | "right" }) {
  if (!c.onboarding) return <span className="text-muted-foreground">–</span>;
  const { done, total } = c.onboarding;
  if (done >= total) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 text-xs font-medium text-success",
          align === "right" && "justify-end"
        )}
      >
        <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
        Concluída
      </span>
    );
  }
  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  return (
    <div
      className={cn("inline-flex flex-col gap-1", align === "right" ? "items-end" : "items-start")}
    >
      <span className="text-xs font-medium tabular-nums">
        {formatInt(done)} de {formatInt(total)}
      </span>
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function UsersCell({ c }: { c: PortfolioCompany }) {
  const limit = c.plan.users_limit;
  if (!limit || limit <= 0) {
    return <span>{usersText(c)}</span>;
  }
  const pct = Math.min(100, Math.round((c.usage.users_active / limit) * 100));
  const barColor = pct >= 100 ? "bg-destructive" : pct >= 90 ? "bg-warning" : "bg-primary";
  return (
    <div className="inline-flex flex-col items-end gap-1">
      <span>{usersText(c)}</span>
      <div className="h-1.5 w-14 overflow-hidden rounded-full bg-muted">
        <div className={cn("h-full rounded-full", barColor)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function StatusCell({ status }: { status?: string }) {
  const s = planStatus(status);
  return (
    <Badge tone={s.tone} dot>
      {s.label}
    </Badge>
  );
}

function PortfolioSkeleton() {
  return (
    <div className="surface overflow-hidden border border-border/60" role="status">
      <span className="sr-only">Carregando clientes</span>
      <div className="divide-y divide-border/50">
        {[1, 2, 3, 4, 5].map((n) => (
          <div key={n} className="flex items-center justify-between gap-4 px-4 py-3.5">
            <div className="flex items-center gap-3">
              <div className="size-9 animate-pulse rounded-xl bg-muted" />
              <div className="space-y-1.5">
                <div className="h-4 w-36 animate-pulse rounded bg-muted" />
                <div className="h-3 w-20 animate-pulse rounded bg-muted" />
              </div>
            </div>
            <div className="hidden gap-6 md:flex">
              <div className="h-5 w-16 animate-pulse rounded-full bg-muted" />
              <div className="h-5 w-20 animate-pulse rounded-full bg-muted" />
              <div className="h-4 w-14 animate-pulse rounded bg-muted" />
              <div className="h-4 w-14 animate-pulse rounded bg-muted" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Computador: tabela. Celular: um cartão por cliente. Os dois levam à tela do cliente. */
function CompanyList({ companies }: { companies: PortfolioCompany[] }) {
  const navigate = useNavigate();
  // custo dos provedores revela a margem da AG3: só quem vê o Financeiro (adendo ok)
  const panelInfo = usePanel();
  const costs = panelInfo.can_see_costs === true;
  const staff = panelInfo.kind === "ag3";

  const openRow = (e: MouseEvent<HTMLTableRowElement>, id: string) => {
    if ((e.target as HTMLElement).closest("a,button")) return;
    navigate(clientPath(id));
  };

  return (
    <>
      <div className="surface hidden overflow-x-auto border border-border/60 md:block">
        <table className="w-full text-sm">
          <thead className="bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr className="border-b border-border/60">
              <th className="px-4 py-3 font-medium">Cliente</th>
              <th className="px-4 py-3 font-medium">Situação</th>
              <th className="px-4 py-3 font-medium">Saúde</th>
              <th className="px-4 py-3 font-medium">Criado e modificado</th>
              <th className="px-4 py-3 text-right font-medium">Implantação</th>
              <th className="px-4 py-3 text-right font-medium">Usuários</th>
              <th className="px-4 py-3 text-right font-medium">Canais</th>
              <th className="px-4 py-3 text-right font-medium">Conversas no mês</th>
              {costs && <th className="px-4 py-3 text-right font-medium">IA e voz no mês</th>}
              <th className="w-8 px-2 py-3" aria-label="Abrir" />
            </tr>
          </thead>
          <tbody>
            {companies.map((c) => {
              const suspended = c.plan.status === "suspended";
              return (
                <tr
                  key={c.id}
                  onClick={(e) => openRow(e, c.id)}
                  className="group cursor-pointer border-b border-border/50 transition-colors last:border-0 hover:bg-muted/40"
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "flex size-9 shrink-0 items-center justify-center rounded-xl text-xs font-semibold",
                          suspended
                            ? "bg-destructive/10 text-destructive"
                            : "bg-primary/10 text-primary"
                        )}
                      >
                        {initials(c.name)}
                      </span>
                      <div className="min-w-0">
                        <Link
                          to={clientPath(c.id)}
                          className="font-semibold text-foreground hover:underline group-hover:text-primary"
                        >
                          {c.name}
                        </Link>
                        {c.plan.name && (
                          <span className="block text-xs text-muted-foreground">{c.plan.name}</span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <StatusCell status={c.plan.status} />
                  </td>
                  <td className="px-4 py-3">
                    <HealthCell c={c} />
                  </td>
                  <td className="px-4 py-3">
                    <DatesCell c={c} staff={staff} />
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    <OnboardingCell c={c} />
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    <UsersCell c={c} />
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    <ChannelsCell c={c} />
                  </td>
                  <td className="px-4 py-3 text-right font-medium tabular-nums">
                    {formatInt(c.usage.conversations)}
                  </td>
                  {costs && (
                    <td className="px-4 py-3 text-right tabular-nums">
                      {formatCost(c.usage.usage_cost)}
                    </td>
                  )}
                  <td className="px-2 py-3 text-right">
                    <ChevronRight
                      className="inline-block size-4 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                      aria-hidden="true"
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ul className="space-y-3 md:hidden">
        {companies.map((c) => {
          const suspended = c.plan.status === "suspended";
          return (
            <li key={c.id}>
              <Link
                to={clientPath(c.id)}
                className="surface block border border-border/60 p-4 transition-colors active:bg-muted"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "flex size-9 shrink-0 items-center justify-center rounded-xl text-xs font-semibold",
                        suspended
                          ? "bg-destructive/10 text-destructive"
                          : "bg-primary/10 text-primary"
                      )}
                    >
                      {initials(c.name)}
                    </span>
                    <div className="min-w-0">
                      <span className="block truncate font-semibold text-foreground">{c.name}</span>
                      {c.plan.name && (
                        <span className="block text-xs text-muted-foreground">{c.plan.name}</span>
                      )}
                    </div>
                  </div>
                  <ChevronRight
                    className="mt-1 size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </div>

                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  <StatusCell status={c.plan.status} />
                  <HealthCell c={c} />
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl bg-muted/50 px-3 py-2">
                    <dt className="text-muted-foreground">Implantação</dt>
                    <dd className="mt-0.5 font-medium tabular-nums">
                      <OnboardingCell c={c} align="left" />
                    </dd>
                  </div>
                  <div className="rounded-xl bg-muted/50 px-3 py-2">
                    <dt className="text-muted-foreground">Usuários</dt>
                    <dd className="mt-0.5 font-medium tabular-nums">{usersText(c)}</dd>
                  </div>
                  <div className="rounded-xl bg-muted/50 px-3 py-2">
                    <dt className="text-muted-foreground">Canais</dt>
                    <dd className="mt-0.5 font-medium tabular-nums">
                      <ChannelsCell c={c} />
                    </dd>
                  </div>
                  <div className="rounded-xl bg-muted/50 px-3 py-2">
                    <dt className="text-muted-foreground">Conversas no mês</dt>
                    <dd className="mt-0.5 font-medium tabular-nums">
                      {formatInt(c.usage.conversations)}
                    </dd>
                  </div>
                  <div className="col-span-2 rounded-xl bg-muted/50 px-3 py-2">
                    <dt className="text-muted-foreground">Criado e modificado</dt>
                    <dd className="mt-0.5">
                      <DatesCell c={c} staff={staff} />
                    </dd>
                  </div>
                  {costs && (
                    <div className="col-span-2 flex items-center justify-between rounded-xl bg-muted/50 px-3 py-2">
                      <dt className="text-muted-foreground">IA e voz no mês</dt>
                      <dd className="font-medium tabular-nums">{formatCost(c.usage.usage_cost)}</dd>
                    </div>
                  )}
                </dl>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function CarteiraPage() {
  const panel = usePanel();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const term = useDebounced(search.trim());

  const query = useQuery({
    queryKey: ["portfolio", term, page],
    // pior saúde primeiro: quem tem alerta grave aparece no topo
    queryFn: () =>
      partnersApi.portfolio({
        search: term,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
        sort: "health",
      }),
    placeholderData: keepPreviousData,
  });

  const count = query.data?.count ?? 0;
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const partner = panel.partner;
  const canCreate = panel.can_create_workspaces ?? panel.can_admin_workspaces;

  const capacityMax = !term && partner?.max_workspaces ? partner.max_workspaces : undefined;
  const capacityPct = capacityMax ? Math.min(100, Math.round((count / capacityMax) * 100)) : 0;
  const capacityColor =
    capacityPct >= 100 ? "bg-destructive" : capacityPct >= 85 ? "bg-warning" : "bg-primary";

  const start = count === 0 ? 0 : page * PAGE_SIZE + 1;
  const end = Math.min(count, (page + 1) * PAGE_SIZE);

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <PageHeader title="Carteira">
          {panel.kind === "ag3"
            ? "Clientes diretos da AG3, sem parceiro. Os clientes dos parceiros ficam na carteira de cada parceiro; os atrasados de todos aparecem em Mensalidades em atraso."
            : "Os seus clientes, com o uso deste mês, os com alertas primeiro. Abra um cliente para ver os alertas, o histórico, os usuários e a situação."}
        </PageHeader>
        {canCreate && (
          <Link
            to="/novo-workspace"
            className="mb-4 inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 sm:mb-0"
          >
            <CirclePlus className="size-4" aria-hidden="true" />
            Novo workspace
          </Link>
        )}
      </div>

      <div className="surface mb-4 flex flex-col gap-3 border border-border/60 p-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="w-full sm:max-w-sm">
          <Field
            label="Buscar cliente"
            type="search"
            placeholder="Nome ou CNPJ"
            leading={<Search />}
            trailing={
              search ? (
                <button
                  type="button"
                  aria-label="Limpar busca"
                  onClick={() => {
                    setSearch("");
                    setPage(0);
                  }}
                  className="mr-1.5 flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              ) : undefined
            }
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
          />
        </div>

        <div className="flex flex-col items-start gap-1.5 sm:items-end" aria-live="polite">
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            {query.isFetching && (
              <Loader2 className="size-4 animate-spin text-primary" aria-hidden="true" />
            )}
            {query.data &&
              `${formatInt(count)} ${count === 1 ? "cliente" : "clientes"}${
                !term && partner?.max_workspaces !== undefined
                  ? ` de ${formatInt(partner.max_workspaces)} do contrato`
                  : ""
              }`}
          </p>
          {query.data && capacityMax !== undefined && (
            <div className="h-1.5 w-40 overflow-hidden rounded-full bg-muted">
              <div
                className={cn("h-full rounded-full transition-all", capacityColor)}
                style={{ width: `${capacityPct}%` }}
              />
            </div>
          )}
        </div>
      </div>

      {query.isError && <ErrorText className="mb-4">{query.error.message}</ErrorText>}

      {query.isPending ? (
        <PortfolioSkeleton />
      ) : query.data && query.data.data.length === 0 ? (
        <div className="surface border border-border/60">
          <EmptyState
            icon={Building2}
            title={term ? "Nenhum cliente encontrado" : "Nenhum cliente ainda"}
          >
            {term
              ? "Confira o nome ou o CNPJ digitado."
              : panel.can_admin_workspaces
                ? "Crie o primeiro em Novo workspace."
                : "Quando houver clientes nesta carteira, eles aparecem aqui."}
          </EmptyState>
        </div>
      ) : (
        query.data && <CompanyList companies={query.data.data} />
      )}

      {pages > 1 && (
        <nav
          aria-label="Páginas"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm"
        >
          <span className="text-xs tabular-nums text-muted-foreground">
            Mostrando {formatInt(start)}–{formatInt(end)} de {formatInt(count)}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              disabled={page === 0}
              onClick={() => setPage((p) => p - 1)}
              aria-label="Página anterior"
            >
              <ChevronLeft aria-hidden="true" />
            </Button>
            <span className="tabular-nums text-muted-foreground">
              {page + 1} de {pages}
            </span>
            <Button
              variant="outline"
              disabled={page + 1 >= pages}
              onClick={() => setPage((p) => p + 1)}
              aria-label="Próxima página"
            >
              <ChevronRight aria-hidden="true" />
            </Button>
          </div>
        </nav>
      )}
    </>
  );
}
