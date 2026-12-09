import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Bot,
  BotOff,
  Building2,
  CheckCheck,
  ChevronDown,
  Clock,
  CreditCard,
  Rocket,
  Send,
  ShieldAlert,
  TrendingDown,
  Unplug,
  UserX,
  Users,
  WifiOff,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { alertsApi, type Alert } from "@/api/partners";
import { usePanel } from "@/features/auth/AuthProvider";
import { formatDateTime, formatInt } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { ErrorText } from "@/ui/feedback";
import { alertDetails } from "./detail";

const GROUP_PREVIEW_LIMIT = 5;

const KIND_ICONS: Record<string, LucideIcon> = {
  channel_down: WifiOff,
  meta_restricted: ShieldAlert,
  queue_stalled: Clock,
  volume_drop: TrendingDown,
  no_access: UserX,
  onboarding_stalled: Rocket,
  plan_past_due: CreditCard,
  users_at_limit: Users,
  ai_failures: Bot,
  send_failures: Send,
  account_issue: Unplug,
  ai_stopped: BotOff,
};

function kindIcon(kind: string): LucideIcon {
  return KIND_ICONS[kind] ?? AlertTriangle;
}

/** Quem só visualiza não marca "já vi" (o servidor também recusa). */
const canAcknowledge = (panel: ReturnType<typeof usePanel>) =>
  panel.kind === "ag3" || panel.member_role !== "viewer";

function AlertItem({
  alert,
  showCompany,
  inGroup = false,
}: {
  alert: Alert;
  showCompany: boolean;
  inGroup?: boolean;
}) {
  const panel = usePanel();
  const client = useQueryClient();
  const [showDetails, setShowDetails] = useState(false);
  const details = alertDetails(alert.kind, alert.detail);
  const ack = useMutation({
    mutationFn: () => alertsApi.acknowledge(alert.id),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["alerts"] }),
        client.invalidateQueries({ queryKey: ["company", alert.company_id] }),
        client.invalidateQueries({ queryKey: ["portfolio"] }),
      ]);
    },
  });

  const resolved = alert.state === "resolved";
  const acknowledged = alert.state === "acknowledged";
  const isDanger = alert.severity === "danger";
  const KindIcon = kindIcon(alert.kind);

  const containerClass = inGroup
    ? cn(
        "px-4 py-3.5 transition-colors",
        resolved || acknowledged ? "bg-muted/20" : "bg-card hover:bg-muted/30"
      )
    : cn(
        "surface border p-4 transition-colors",
        resolved || acknowledged
          ? "border-border/60 bg-muted/20"
          : isDanger
            ? "border-border/60 border-l-4 border-l-destructive"
            : "border-border/60 border-l-4 border-l-warning"
      );

  const dotColor = resolved ? "bg-muted-foreground/50" : isDanger ? "bg-destructive" : "bg-warning";

  return (
    <li className={containerClass}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            {inGroup ? (
              <span className={cn("size-2 shrink-0 rounded-full", dotColor)} aria-hidden="true" />
            ) : (
              <Badge
                tone={resolved ? "neutral" : isDanger ? "danger" : "warning"}
                className="gap-1.5"
              >
                <KindIcon className="size-3" aria-hidden="true" />
                {alert.kind_label}
              </Badge>
            )}
            {showCompany && (
              <Link
                to={`/clientes/${alert.company_id}`}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
              >
                <Building2 className="size-3.5 shrink-0" aria-hidden="true" />
                {alert.company_name}
              </Link>
            )}
            {acknowledged && <Badge>Já visto</Badge>}
            {resolved && <Badge tone="neutral">Resolvido</Badge>}
          </div>

          <p
            className={cn(
              "text-sm font-medium",
              resolved ? "text-muted-foreground" : "text-foreground"
            )}
          >
            {alert.title}
          </p>

          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3.5 shrink-0" aria-hidden="true" />
              Desde {formatDateTime(alert.opened_at)}
            </span>
            {alert.acknowledged_at && (
              <span>
                Visto em {formatDateTime(alert.acknowledged_at)}
                {alert.acknowledged_by_name ? ` por ${alert.acknowledged_by_name}` : ""}
              </span>
            )}
            {alert.resolved_at && <span>Resolvido em {formatDateTime(alert.resolved_at)}</span>}
            {details.length > 0 && (
              <button
                type="button"
                aria-expanded={showDetails}
                onClick={() => setShowDetails((v) => !v)}
                className="font-medium text-primary hover:underline"
              >
                {showDetails ? "Ocultar detalhes" : "Ver detalhes"}
              </button>
            )}
          </p>

          {showDetails && details.length > 0 && (
            <dl className="space-y-1 rounded-lg bg-muted/40 px-3 py-2 text-xs">
              {details.map((line) => (
                <div key={line.label} className="flex flex-wrap gap-x-2">
                  <dt className="font-medium text-muted-foreground">{line.label}:</dt>
                  <dd className="break-all text-foreground">{line.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        {alert.state === "open" && canAcknowledge(panel) && (
          <div className="shrink-0 space-y-1 sm:text-right">
            <Button
              variant="outline"
              size="sm"
              loading={ack.isPending}
              onClick={() => ack.mutate()}
            >
              <CheckCheck aria-hidden="true" />
              Já vi
            </Button>
            <ErrorText>{ack.error?.message}</ErrorText>
          </div>
        )}
      </div>
    </li>
  );
}

interface AlertGroup {
  kind: string;
  label: string;
  alerts: Alert[];
  openCount: number;
  companyCount: number;
  allResolved: boolean;
}

function groupByKind(alerts: Alert[]): AlertGroup[] {
  const map = new Map<string, Alert[]>();
  for (const alert of alerts) {
    const bucket = map.get(alert.kind);
    if (bucket) {
      bucket.push(alert);
    } else {
      map.set(alert.kind, [alert]);
    }
  }

  const groups: AlertGroup[] = [];
  for (const [kind, items] of map.entries()) {
    const label = items[0]?.kind_label || kind;
    const openCount = items.filter((a) => a.state === "open").length;
    const companyCount = new Set(items.map((a) => a.company_id)).size;
    const allResolved = items.every((a) => a.state === "resolved");
    groups.push({ kind, label, alerts: items, openCount, companyCount, allResolved });
  }

  groups.sort((a, b) => {
    const aHasOpen = a.openCount > 0;
    const bHasOpen = b.openCount > 0;
    if (aHasOpen !== bHasOpen) return aHasOpen ? -1 : 1;
    return 0;
  });

  return groups;
}

type SeverityKey = "danger" | "warning";

const SEVERITY_META: Record<
  SeverityKey,
  {
    label: string;
    icon: LucideIcon;
    border: string;
    header: string;
    iconBox: string;
    countPill: string;
  }
> = {
  danger: {
    label: "Graves",
    icon: ShieldAlert,
    border: "border-destructive/30",
    header: "bg-destructive/[0.06] hover:bg-destructive/[0.1]",
    iconBox: "bg-destructive/15 text-destructive",
    countPill: "bg-destructive/15 text-destructive",
  },
  warning: {
    label: "Atenção",
    icon: AlertTriangle,
    border: "border-warning/30",
    header: "bg-warning/[0.06] hover:bg-warning/[0.1]",
    iconBox: "bg-warning/15 text-warning",
    countPill: "bg-warning/15 text-warning",
  },
};

interface SeverityBucket {
  severity: SeverityKey;
  total: number;
  openCount: number;
  allResolved: boolean;
  groups: AlertGroup[];
}

function buildSeverityBuckets(alerts: Alert[]): SeverityBucket[] {
  const dangerAlerts = alerts.filter((a) => a.severity === "danger");
  const warningAlerts = alerts.filter((a) => a.severity !== "danger");
  const buckets: SeverityBucket[] = [];

  for (const [severity, items] of [
    ["danger", dangerAlerts],
    ["warning", warningAlerts],
  ] as const) {
    if (items.length === 0) continue;
    buckets.push({
      severity,
      total: items.length,
      openCount: items.filter((a) => a.state === "open").length,
      allResolved: items.every((a) => a.state === "resolved"),
      groups: groupByKind(items),
    });
  }

  return buckets;
}

/**
 * Lista de alertas. O alerta some sozinho quando o problema acaba: "Já vi" só avisa a equipe que alguém está cuidando
 * (e ele pesa menos na saúde do cliente).
 */
export function AlertList({
  alerts,
  showCompany,
  grouped = false,
}: {
  alerts: Alert[];
  showCompany: boolean;
  grouped?: boolean;
}) {
  const [collapsedSeverities, setCollapsedSeverities] = useState<Record<string, boolean>>({});
  const [collapsedKinds, setCollapsedKinds] = useState<Record<string, boolean>>({});
  const [expandedLists, setExpandedLists] = useState<Record<string, boolean>>({});

  if (!grouped) {
    return (
      <ul className="space-y-3">
        {alerts.map((alert) => (
          <AlertItem key={alert.id} alert={alert} showCompany={showCompany} />
        ))}
      </ul>
    );
  }

  const buckets = buildSeverityBuckets(alerts);
  const totalGroups = buckets.reduce((sum, b) => sum + b.groups.length, 0);
  const showToggleAll = buckets.length >= 2 || totalGroups >= 2;

  const isAllCollapsed =
    buckets.length >= 2
      ? buckets.every((b) => Boolean(collapsedSeverities[b.severity]))
      : buckets.length === 1 &&
        (Boolean(collapsedSeverities[buckets[0]!.severity]) ||
          buckets[0]!.groups.every((g) =>
            Boolean(collapsedKinds[`${buckets[0]!.severity}:${g.kind}`])
          ));

  const toggleAll = () => {
    if (isAllCollapsed) {
      setCollapsedSeverities({});
      setCollapsedKinds({});
      return;
    }
    if (buckets.length >= 2) {
      const next: Record<string, boolean> = {};
      for (const b of buckets) next[b.severity] = true;
      setCollapsedSeverities(next);
      return;
    }
    const onlyBucket = buckets[0];
    if (!onlyBucket) return;
    const next: Record<string, boolean> = {};
    for (const g of onlyBucket.groups) next[`${onlyBucket.severity}:${g.kind}`] = true;
    setCollapsedKinds(next);
  };

  return (
    <div className="space-y-4">
      {showToggleAll && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={toggleAll}
            className="text-xs font-medium text-primary hover:underline"
          >
            {isAllCollapsed ? "Expandir tudo" : "Recolher tudo"}
          </button>
        </div>
      )}

      {buckets.map((bucket) => {
        const meta = SEVERITY_META[bucket.severity];
        const SevIcon = meta.icon;
        const isSeverityCollapsed = Boolean(collapsedSeverities[bucket.severity]);

        return (
          <div
            key={bucket.severity}
            className={cn("overflow-hidden rounded-2xl border bg-card/50", meta.border)}
          >
            <button
              type="button"
              aria-expanded={!isSeverityCollapsed}
              onClick={() =>
                setCollapsedSeverities((prev) => ({
                  ...prev,
                  [bucket.severity]: !prev[bucket.severity],
                }))
              }
              className={cn(
                "flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors",
                meta.header
              )}
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-xl",
                    meta.iconBox
                  )}
                >
                  <SevIcon className="size-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-sm font-semibold text-foreground">{meta.label}</h2>
                  <p className="text-xs text-muted-foreground">
                    {formatInt(bucket.total)} {bucket.total === 1 ? "alerta" : "alertas"} ·{" "}
                    {formatInt(bucket.groups.length)}{" "}
                    {bucket.groups.length === 1 ? "tipo" : "tipos"}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {!bucket.allResolved &&
                  (bucket.openCount > 0 ? (
                    <Badge tone={bucket.severity} dot>
                      {formatInt(bucket.openCount)}{" "}
                      {bucket.openCount === 1 ? "pendente" : "pendentes"}
                    </Badge>
                  ) : (
                    <Badge tone="neutral">Todos vistos</Badge>
                  ))}
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
                    meta.countPill
                  )}
                >
                  {formatInt(bucket.total)}
                </span>
                <ChevronDown
                  className={cn(
                    "size-4 text-muted-foreground transition-transform",
                    !isSeverityCollapsed && "rotate-180"
                  )}
                  aria-hidden="true"
                />
              </div>
            </button>

            {!isSeverityCollapsed && (
              <div className="space-y-3 bg-background/40 p-3">
                {bucket.groups.map((group) => {
                  const groupKey = `${bucket.severity}:${group.kind}`;
                  const isKindCollapsed = Boolean(collapsedKinds[groupKey]);
                  const isListExpanded = Boolean(expandedLists[groupKey]);
                  const Icon = kindIcon(group.kind);
                  const isNeutral = group.allResolved || group.openCount === 0;
                  const activeGroupTone = bucket.severity;

                  const sectionAccent = isNeutral
                    ? "border-border/60"
                    : bucket.severity === "danger"
                      ? "border-border/60 border-l-4 border-l-destructive"
                      : "border-border/60 border-l-4 border-l-warning";

                  const iconBoxClass = isNeutral
                    ? "bg-muted text-muted-foreground"
                    : bucket.severity === "danger"
                      ? "bg-destructive/10 text-destructive"
                      : "bg-warning/15 text-warning";

                  const hasOverflow = group.alerts.length > GROUP_PREVIEW_LIMIT;
                  const visibleAlerts =
                    hasOverflow && !isListExpanded
                      ? group.alerts.slice(0, GROUP_PREVIEW_LIMIT)
                      : group.alerts;
                  const remaining = group.alerts.length - GROUP_PREVIEW_LIMIT;

                  return (
                    <section
                      key={groupKey}
                      className={cn("surface overflow-hidden border", sectionAccent)}
                    >
                      <button
                        type="button"
                        aria-expanded={!isKindCollapsed}
                        onClick={() =>
                          setCollapsedKinds((prev) => ({ ...prev, [groupKey]: !prev[groupKey] }))
                        }
                        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/30"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            aria-hidden="true"
                            className={cn(
                              "flex size-9 shrink-0 items-center justify-center rounded-xl",
                              iconBoxClass
                            )}
                          >
                            <Icon className="size-4" />
                          </span>
                          <div className="min-w-0">
                            <h3 className="truncate text-sm font-semibold text-foreground">
                              {group.label}
                            </h3>
                            <p className="text-xs text-muted-foreground">
                              {formatInt(group.alerts.length)}{" "}
                              {group.alerts.length === 1 ? "alerta" : "alertas"}
                              {showCompany && group.companyCount > 0
                                ? ` · ${formatInt(group.companyCount)} ${group.companyCount === 1 ? "cliente" : "clientes"}`
                                : ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          {!group.allResolved &&
                            (group.openCount > 0 ? (
                              <Badge tone={activeGroupTone} dot>
                                {formatInt(group.openCount)}{" "}
                                {group.openCount === 1 ? "pendente" : "pendentes"}
                              </Badge>
                            ) : (
                              <Badge tone="neutral">Todos vistos</Badge>
                            ))}
                          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold tabular-nums text-muted-foreground">
                            {formatInt(group.alerts.length)}
                          </span>
                          <ChevronDown
                            className={cn(
                              "size-4 text-muted-foreground transition-transform",
                              !isKindCollapsed && "rotate-180"
                            )}
                            aria-hidden="true"
                          />
                        </div>
                      </button>

                      {!isKindCollapsed && (
                        <>
                          <ul className="divide-y divide-border/50 border-t border-border/60">
                            {visibleAlerts.map((alert) => (
                              <AlertItem
                                key={alert.id}
                                alert={alert}
                                showCompany={showCompany}
                                inGroup
                              />
                            ))}
                          </ul>

                          {hasOverflow && (
                            <div className="border-t border-border/50 bg-muted/20 px-4 py-2 text-center">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedLists((prev) => ({
                                    ...prev,
                                    [groupKey]: !prev[groupKey],
                                  }))
                                }
                                className="text-xs font-semibold text-primary hover:underline"
                              >
                                {isListExpanded
                                  ? "Mostrar menos"
                                  : `Mostrar mais ${formatInt(remaining)} ${remaining === 1 ? "alerta" : "alertas"}`}
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </section>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
