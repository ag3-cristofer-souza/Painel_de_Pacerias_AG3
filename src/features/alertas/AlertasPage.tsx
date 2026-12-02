import { useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  BellRing,
  CheckCheck,
  Search,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { alertsApi, type Alert } from "@/api/partners";
import { usePanel } from "@/features/auth/AuthProvider";
import { formatInt } from "@/lib/format";
import type { Tone } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { EmptyState, ErrorText } from "@/ui/feedback";
import { PageHeader } from "@/ui/page";
import { AlertList } from "./AlertList";

const TABS = [
  { key: "active", label: "Ativos" },
  { key: "resolved", label: "Resolvidos" },
] as const;

type ViewFilter = "all" | "open" | "acknowledged";

const VIEW_FILTERS: { key: ViewFilter; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "open", label: "Não vistos" },
  { key: "acknowledged", label: "Já vistos" },
];

function SummaryCard({
  label,
  value,
  hint,
  tone = "neutral",
  icon: Icon,
}: {
  label: string;
  value: number;
  hint?: string;
  tone?: Tone;
  icon: typeof BellRing;
}) {
  const iconTone =
    tone === "danger"
      ? "bg-destructive/15 text-destructive"
      : tone === "warning"
        ? "bg-warning/15 text-warning"
        : tone === "success"
          ? "bg-success/10 text-success"
          : "bg-primary/10 text-primary";

  const valueColor =
    tone === "danger"
      ? "text-destructive"
      : tone === "warning"
        ? "text-warning"
        : tone === "success"
          ? "text-success"
          : "text-foreground";

  return (
    <div
      className={cn(
        "surface border p-3.5",
        tone === "danger"
          ? "border-destructive/30 bg-destructive/[0.03]"
          : tone === "warning"
            ? "border-warning/30 bg-warning/[0.03]"
            : "border-border/60"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <p className={cn("mt-1 text-2xl font-bold tracking-tight tabular-nums", valueColor)}>
            {formatInt(value)}
          </p>
        </div>
        <span
          aria-hidden="true"
          className={cn("flex size-8 shrink-0 items-center justify-center rounded-xl", iconTone)}
        >
          <Icon className="size-4" />
        </span>
      </div>
      {hint && <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function AlertsSkeleton() {
  return (
    <div className="space-y-4" role="status">
      <span className="sr-only">Carregando alertas</span>
      {[1, 2].map((group) => (
        <div key={group} className="surface overflow-hidden border border-border/60">
          <div className="flex items-center justify-between gap-3 px-4 py-3.5">
            <div className="flex items-center gap-3">
              <div className="size-9 animate-pulse rounded-xl bg-muted" />
              <div className="space-y-1.5">
                <div className="h-4 w-44 animate-pulse rounded bg-muted" />
                <div className="h-3 w-28 animate-pulse rounded bg-muted" />
              </div>
            </div>
            <div className="h-5 w-20 animate-pulse rounded-full bg-muted" />
          </div>
          <div className="divide-y divide-border/50 border-t border-border/60">
            {[1, 2].map((row) => (
              <div key={row} className="flex items-center justify-between gap-4 px-4 py-3.5">
                <div className="space-y-2">
                  <div className="h-4 w-32 animate-pulse rounded bg-muted" />
                  <div className="h-4 w-72 animate-pulse rounded bg-muted" />
                  <div className="h-3 w-48 animate-pulse rounded bg-muted" />
                </div>
                <div className="h-9 w-20 animate-pulse rounded-lg bg-muted" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function filterAlerts(
  alerts: Alert[],
  state: "active" | "resolved",
  view: ViewFilter,
  text: string
) {
  const q = text.trim().toLowerCase();
  return alerts.filter((a) => {
    if (state === "active" && view !== "all" && a.state !== view) return false;
    if (!q) return true;
    return (
      a.company_name.toLowerCase().includes(q) ||
      a.title.toLowerCase().includes(q) ||
      a.kind_label.toLowerCase().includes(q)
    );
  });
}

export function AlertasPage() {
  const panel = usePanel();
  const [state, setState] = useState<"active" | "resolved">("active");
  const [view, setView] = useState<ViewFilter>("all");
  const [search, setSearch] = useState("");
  const query = useQuery({
    queryKey: ["alerts", state],
    queryFn: () => alertsApi.list({ state }),
    refetchInterval: 60_000,
  });

  const alerts = query.data?.data ?? [];
  const groupCount = new Set(alerts.map((a) => a.kind)).size;
  const dangerCount = alerts.filter((a) => a.severity === "danger").length;
  const warningCount = alerts.filter((a) => a.severity !== "danger").length;
  const openCount = alerts.filter((a) => a.state === "open").length;
  const filteredAlerts = filterAlerts(alerts, state, view, search);
  const hasLocalFilter = (state === "active" && view !== "all") || search.trim().length > 0;

  const switchTab = (next: "active" | "resolved") => {
    setState(next);
    setView("all");
    setSearch("");
  };

  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <PageHeader title="Alertas">
          {panel.kind === "ag3"
            ? "Problemas nos clientes diretos, os mais graves primeiro. A verificação roda a cada 10 minutos e o alerta some sozinho quando o problema acaba."
            : "Problemas nos seus clientes, os mais graves primeiro: canal desconectado, fila parada, queda de uso, implantação incompleta e outros. A verificação roda a cada 10 minutos e o alerta some sozinho quando o problema acaba."}
        </PageHeader>
        <Link
          to="/alertas/configurar"
          className="mb-4 inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-input bg-card px-4 text-sm font-semibold text-foreground shadow-sm transition-colors hover:bg-muted/60 sm:mb-0"
        >
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          Configurar alertas
        </Link>
      </div>

      {!query.isPending && !query.isError && alerts.length > 0 && (
        <div
          className={cn(
            "mb-4 grid gap-3",
            state === "active" ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-2 sm:max-w-lg"
          )}
        >
          {state === "active" ? (
            <>
              <SummaryCard
                label="Ativos"
                value={alerts.length}
                hint={`${formatInt(groupCount)} ${groupCount === 1 ? "tipo" : "tipos"}`}
                icon={BellRing}
              />
              <SummaryCard
                label="Graves"
                value={dangerCount}
                tone={dangerCount > 0 ? "danger" : "neutral"}
                icon={ShieldAlert}
              />
              <SummaryCard
                label="Atenção"
                value={warningCount}
                tone={warningCount > 0 ? "warning" : "neutral"}
                icon={AlertTriangle}
              />
              <SummaryCard
                label="Pendentes"
                value={openCount}
                tone={openCount > 0 ? "warning" : "success"}
                hint={openCount === 0 ? "Todos vistos" : undefined}
                icon={CheckCheck}
              />
            </>
          ) : (
            <>
              <SummaryCard
                label="Resolvidos"
                value={alerts.length}
                tone="success"
                icon={ShieldCheck}
              />
              <SummaryCard label="Tipos de alerta" value={groupCount} icon={BellRing} />
            </>
          )}
        </div>
      )}

      <div className="surface mb-4 flex flex-col gap-3 border border-border/60 p-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div role="tablist" aria-label="Situação dos alertas" className="flex flex-wrap gap-2">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={state === tab.key}
              onClick={() => switchTab(tab.key)}
              className={cn(
                "min-h-10 rounded-full px-4 text-sm font-medium transition-colors",
                state === tab.key
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "bg-muted text-muted-foreground hover:text-foreground"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {alerts.length > 0 && (
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            {state === "active" && (
              <div
                role="group"
                aria-label="Filtrar por visualização"
                className="inline-flex rounded-full bg-muted p-0.5"
              >
                {VIEW_FILTERS.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={view === item.key}
                    onClick={() => setView(item.key)}
                    className={cn(
                      "min-h-9 rounded-full px-3 text-xs font-medium transition-colors",
                      view === item.key
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}

            <div className="relative min-w-[14rem] flex-1 sm:w-64 sm:flex-none">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Filtrar alertas"
                placeholder="Filtrar por cliente ou texto"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={cn(
                  "min-h-10 w-full rounded-xl border border-input bg-background pl-9 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring",
                  search ? "pr-9" : "pr-3"
                )}
              />
              {search && (
                <button
                  type="button"
                  aria-label="Limpar filtro"
                  onClick={() => setSearch("")}
                  className="absolute right-1.5 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {query.isPending ? (
        <AlertsSkeleton />
      ) : query.isError ? (
        <ErrorText>{query.error.message}</ErrorText>
      ) : alerts.length === 0 ? (
        <div className="surface border border-border/60">
          <EmptyState
            icon={ShieldCheck}
            title={state === "active" ? "Nenhum alerta ativo" : "Nenhum alerta resolvido"}
          >
            {state === "active"
              ? "Todos os clientes estão sem problemas conhecidos agora."
              : "Os alertas que acabarem aparecem aqui."}
          </EmptyState>
        </div>
      ) : filteredAlerts.length === 0 && hasLocalFilter ? (
        <div className="surface border border-border/60">
          <EmptyState icon={Search} title="Nenhum alerta com esse filtro">
            <p>Tente outro texto ou remova o filtro de visualização.</p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => {
                setView("all");
                setSearch("");
              }}
            >
              Limpar filtros
            </Button>
          </EmptyState>
        </div>
      ) : (
        <AlertList alerts={filteredAlerts} showCompany grouped />
      )}
    </>
  );
}
