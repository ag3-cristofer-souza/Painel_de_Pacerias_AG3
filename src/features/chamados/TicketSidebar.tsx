import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRightLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  History,
  Info,
  KeyRound,
  LogIn,
  PauseCircle,
  User,
  UserCheck,
  UserMinus,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { supportApi, type TicketChange, type TicketDetail, type TicketEvent } from "@/api/support";
import { formatDateTime } from "@/lib/format";
import type { Tone } from "@/lib/labels";
import {
  LEVELS,
  OPEN_STATUSES,
  PANEL_STATUSES,
  PRIORITIES,
  SIDE_LABELS,
  eventText,
  levelLabel,
  priority,
  ticketStatus,
} from "@/lib/support";
import { cn } from "@/lib/utils";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { ErrorText } from "@/ui/feedback";

const selectClass =
  "min-h-11 w-full appearance-none rounded-xl border border-input bg-background pl-3 pr-9 text-sm outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";

const TONE_DOT: Record<Tone, string> = {
  neutral: "bg-muted-foreground/60",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-destructive",
};

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const second = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + second).toUpperCase() || "?";
}

function ReasonForm({
  label,
  onSubmit,
  onCancel,
  pending,
}: {
  label: string;
  onSubmit: (reason: string) => void;
  onCancel: () => void;
  pending: boolean;
}) {
  const [reason, setReason] = useState("");
  return (
    <form
      className="space-y-2 rounded-xl bg-muted/50 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (reason.trim()) onSubmit(reason.trim());
      }}
    >
      <label className="block text-xs font-medium text-foreground">
        Motivo
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={2}
          maxLength={2000}
          placeholder="Descreva o motivo…"
          className="mt-1.5 w-full rounded-xl border border-input bg-background p-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" loading={pending} disabled={!reason.trim()}>
          {label}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

/** Transferir o responsável (26/11): a lista vem do servidor, com quem atende o chamado no nível atual. */
function Transfer({
  t,
  pending,
  onPick,
  onCancel,
}: {
  t: TicketDetail;
  pending: boolean;
  onPick: (id: string) => void;
  onCancel: () => void;
}) {
  const options = useQuery({
    queryKey: ["ticket-assignees", t.id, t.level],
    queryFn: () => supportApi.assignees(t.id),
  });
  const choices = (options.data ?? []).filter((p) => !p.current);
  const [picked, setPicked] = useState("");
  return (
    <form
      className="mt-2.5 space-y-2.5 rounded-xl bg-muted/50 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (picked) onPick(picked);
      }}
    >
      <label className="block text-xs font-medium text-foreground">
        Transferir para
        <div className="relative mt-1">
          <select
            className={selectClass}
            value={picked}
            onChange={(e) => setPicked(e.target.value)}
            disabled={options.isPending}
          >
            <option value="">{options.isPending ? "Carregando…" : "Escolha a pessoa"}</option>
            {choices.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name || "Sem nome"}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
        </div>
      </label>
      {options.data && choices.length === 0 && (
        <p className="text-xs text-muted-foreground">
          Ninguém mais atende este chamado neste nível.
        </p>
      )}
      <ErrorText>{options.error?.message}</ErrorText>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={!picked} loading={pending}>
          Confirmar
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

function ReturnButton({
  t,
  moving,
  setMoving,
  giveBack,
}: {
  t: TicketDetail;
  moving: string;
  setMoving: (v: "" | "escalate" | "return") => void;
  giveBack: { isPending: boolean; mutate: (r: string) => void };
}) {
  const below = t.level === "n3" ? "n2" : "n1";
  if (moving === "return") {
    return (
      <ReasonForm
        label={`Devolver ao ${levelLabel(below)}`}
        pending={giveBack.isPending}
        onSubmit={(r) => giveBack.mutate(r)}
        onCancel={() => setMoving("")}
      />
    );
  }
  if (moving !== "") return null;
  return (
    <Button variant="ghost" block onClick={() => setMoving("return")}>
      <ArrowDownLeft aria-hidden="true" />
      Devolver ao {levelLabel(below)}
    </Button>
  );
}

function ActionsCard({ t, staff, userId }: { t: TicketDetail; staff: boolean; userId: string }) {
  const qc = useQueryClient();
  const [moving, setMoving] = useState<"" | "escalate" | "return">("");
  const [issue, setIssue] = useState(t.issue_url ?? "");
  const [transferring, setTransferring] = useState(false);
  const [saved, setSaved] = useState(false);
  const savedTimer = useRef<number | null>(null);

  useEffect(() => {
    setIssue(t.issue_url ?? "");
  }, [t.issue_url]);

  useEffect(() => {
    return () => {
      if (savedTimer.current !== null) window.clearTimeout(savedTimer.current);
    };
  }, []);

  const flashSaved = () => {
    setSaved(true);
    if (savedTimer.current !== null) window.clearTimeout(savedTimer.current);
    savedTimer.current = window.setTimeout(() => setSaved(false), 2500);
  };

  const done = (detail: TicketDetail) => {
    qc.setQueryData(["ticket", t.id], detail);
    void qc.invalidateQueries({ queryKey: ["tickets"] });
    setMoving("");
  };

  const update = useMutation({
    mutationFn: (c: TicketChange) => supportApi.update(t.id, c),
    onSuccess: (detail) => {
      done(detail);
      flashSaved();
    },
  });
  const escalate = useMutation({
    mutationFn: (r: string) => supportApi.escalate(t.id, r),
    onSuccess: done,
  });
  const giveBack = useMutation({
    mutationFn: (r: string) => supportApi.returnDown(t.id, r),
    onSuccess: done,
  });

  const error = [update, escalate, giveBack].find((m) => m.isError)?.error?.message;
  const closed = t.status === "closed";
  const mine = t.assignee?.id === userId;
  const st = ticketStatus(t.status);
  const pr = priority(t.priority);

  if (!t.can_attend || closed) {
    return (
      <section className="surface space-y-3 p-4">
        <h2 className="text-sm font-semibold text-foreground">Atendimento</h2>
        <div className="flex items-start gap-2.5 rounded-xl bg-muted/60 p-3 text-xs leading-relaxed text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <p>
            {closed
              ? "Chamado fechado. Se o cliente precisar, ele abre um novo."
              : `O chamado está no ${levelLabel(t.level)}: você acompanha e pode escrever nota interna, mas quem atende é esse nível.`}
          </p>
        </div>
        {staff && !closed && t.level !== "n1" && (
          <ReturnButton t={t} moving={moving} setMoving={setMoving} giveBack={giveBack} />
        )}
        <ErrorText>{error}</ErrorText>
      </section>
    );
  }

  return (
    <section className="surface space-y-4 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">Atendimento</h2>
        {saved && (
          <Badge tone="success" className="gap-1">
            <Check className="size-3" aria-hidden="true" />
            Salvo
          </Badge>
        )}
      </div>

      <div className="space-y-3">
        <label className="block text-xs font-medium text-muted-foreground">
          <span className="mb-1.5 flex items-center gap-1.5 text-foreground">
            <span className={cn("size-2 rounded-full", TONE_DOT[st.tone])} aria-hidden="true" />
            Situação
          </span>
          <div className="relative">
            <select
              value={PANEL_STATUSES.includes(t.status as never) ? t.status : ""}
              onChange={(e) => update.mutate({ status: e.target.value })}
              className={selectClass}
              disabled={update.isPending}
            >
              {!PANEL_STATUSES.includes(t.status as never) && <option value="">{st.label}</option>}
              {PANEL_STATUSES.filter((s) => s !== "waiting_fix" || t.level === "n3").map((s) => (
                <option key={s} value={s}>
                  {ticketStatus(s).label}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
          </div>
        </label>

        <label className="block text-xs font-medium text-muted-foreground">
          <span className="mb-1.5 flex items-center gap-1.5 text-foreground">
            <span className={cn("size-2 rounded-full", TONE_DOT[pr.tone])} aria-hidden="true" />
            Prioridade
          </span>
          <div className="relative">
            <select
              value={t.priority}
              onChange={(e) => update.mutate({ priority: e.target.value })}
              className={selectClass}
              disabled={update.isPending}
            >
              {PRIORITIES.map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
          </div>
        </label>
      </div>

      <div className="border-t border-border/60 pt-3.5 text-sm">
        <p className="mb-2 text-xs font-medium text-foreground">Responsável</p>
        <div className="flex items-center gap-2.5">
          {t.assignee ? (
            <span
              aria-hidden="true"
              className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary"
            >
              {initials(t.assignee.name)}
            </span>
          ) : (
            <span
              aria-hidden="true"
              className="flex size-7 shrink-0 items-center justify-center rounded-full border border-dashed border-muted-foreground/40 text-muted-foreground"
            >
              <User className="size-3.5" />
            </span>
          )}
          <span
            className={cn(
              "truncate text-sm",
              t.assignee ? "font-medium text-foreground" : "text-muted-foreground"
            )}
          >
            {t.assignee?.name || "Ninguém ainda"}
          </span>
        </div>

        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            size="sm"
            loading={
              update.isPending && update.variables?.assignee_id !== undefined && !transferring
            }
            onClick={() => update.mutate({ assignee_id: mine ? null : userId })}
          >
            {mine ? <UserMinus aria-hidden="true" /> : <UserCheck aria-hidden="true" />}
            {mine ? "Soltar" : "Assumir"}
          </Button>
          {!transferring && (
            <Button variant="outline" size="sm" onClick={() => setTransferring(true)}>
              <ArrowRightLeft aria-hidden="true" />
              Transferir
            </Button>
          )}
        </div>

        {transferring && (
          <Transfer
            t={t}
            pending={update.isPending}
            onPick={(id) =>
              update.mutate({ assignee_id: id }, { onSuccess: () => setTransferring(false) })
            }
            onCancel={() => setTransferring(false)}
          />
        )}
      </div>

      {staff && t.level === "n3" && (
        <form
          className="space-y-2 border-t border-border/60 pt-3.5 text-sm"
          onSubmit={(e) => {
            e.preventDefault();
            update.mutate({ issue_url: issue.trim() || null });
          }}
        >
          <label className="block text-xs font-medium text-foreground">
            Issue da correção
            <div className="mt-1.5 flex items-center gap-1.5">
              <input
                value={issue}
                onChange={(e) => setIssue(e.target.value)}
                placeholder="https://github.com/…"
                className="min-h-10 min-w-0 flex-1 rounded-xl border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              {t.issue_url && (
                <a
                  href={t.issue_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Abrir issue em nova aba"
                  className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-input bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <ExternalLink className="size-4" aria-hidden="true" />
                </a>
              )}
            </div>
          </label>
          <Button
            type="submit"
            size="sm"
            variant="outline"
            loading={update.isPending && update.variables?.issue_url !== undefined}
          >
            Salvar issue
          </Button>
        </form>
      )}

      <div className="space-y-2 border-t border-border/60 pt-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-foreground">Nível</span>
          <div className="flex items-center gap-1" aria-label="Nível atual">
            {LEVELS.map((lvl) => (
              <span
                key={lvl}
                className={cn(
                  "rounded-md px-2 py-0.5 text-[11px] font-semibold",
                  t.level === lvl
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                )}
              >
                {levelLabel(lvl)}
              </span>
            ))}
          </div>
        </div>

        {moving === "escalate" ? (
          <ReasonForm
            label={`Escalar para o ${levelLabel(t.level === "n1" ? "n2" : "n3")}`}
            pending={escalate.isPending}
            onSubmit={(r) => escalate.mutate(r)}
            onCancel={() => setMoving("")}
          />
        ) : (
          moving === "" &&
          t.level !== "n3" && (
            <Button variant="secondary" block onClick={() => setMoving("escalate")}>
              <ArrowUpRight aria-hidden="true" />
              Escalar
            </Button>
          )
        )}

        {staff && t.level !== "n1" && (
          <ReturnButton t={t} moving={moving} setMoving={setMoving} giveBack={giveBack} />
        )}
      </div>

      <ErrorText>{error}</ErrorText>
    </section>
  );
}

function SlaRow({
  label,
  dueAt,
  completedAt,
  breached,
  paused,
  completedVerb,
}: {
  label: string;
  dueAt: string | null;
  completedAt: string | null;
  breached: boolean;
  paused: boolean;
  completedVerb: string;
}) {
  if (!dueAt && !completedAt) return null;

  let Icon = Clock;
  let color = "text-muted-foreground";
  let text = "";

  if (completedAt) {
    Icon = CheckCircle2;
    color = breached ? "text-warning" : "text-success";
    text = `${completedVerb} em ${formatDateTime(completedAt)}`;
  } else if (breached) {
    Icon = AlertTriangle;
    color = "text-destructive";
    text = dueAt ? `Estourado (${formatDateTime(dueAt)})` : "Prazo estourado";
  } else if (paused) {
    Icon = PauseCircle;
    color = "text-muted-foreground";
    text = dueAt ? `Pausado · até ${formatDateTime(dueAt)}` : "Relógio parado";
  } else if (dueAt) {
    const late = new Date(dueAt).getTime() - Date.now() < 2 * 3600 * 1000;
    color = late ? "text-warning" : "text-muted-foreground";
    text = `Até ${formatDateTime(dueAt)}`;
  }

  return (
    <div className="flex items-start justify-between gap-2 text-xs">
      <span className="font-medium text-foreground">{label}</span>
      <span className={cn("inline-flex items-center gap-1.5 text-right tabular-nums", color)}>
        <Icon className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{text}</span>
      </span>
    </div>
  );
}

function SlaCard({ t }: { t: TicketDetail }) {
  const { sla } = t;
  if (
    !sla.first_response_due_at &&
    !sla.resolution_due_at &&
    !t.first_response_at &&
    !t.resolved_at
  ) {
    return null;
  }
  return (
    <section className="surface space-y-2.5 p-4">
      <h2 className="text-sm font-semibold text-foreground">Prazos (SLA)</h2>
      <div className="space-y-2">
        <SlaRow
          label="1ª resposta"
          dueAt={sla.first_response_due_at}
          completedAt={t.first_response_at}
          breached={sla.first_response_breached}
          paused={sla.paused}
          completedVerb="Respondido"
        />
        <SlaRow
          label="Resolução"
          dueAt={sla.resolution_due_at}
          completedAt={t.resolved_at}
          breached={sla.resolution_breached}
          paused={sla.paused}
          completedVerb="Resolvido"
        />
      </div>
    </section>
  );
}

/** Acesso de suporte ao workspace (D14; 3d): só leitura, 24 h renováveis, enquanto o chamado está aberto. */
function AccessCard({ t }: { t: TicketDetail }) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["ticket", t.id] });
  const open = useMutation({ mutationFn: () => supportApi.openAccess(t.id), onSuccess: refresh });
  const close = useMutation({ mutationFn: () => supportApi.closeAccess(t.id), onSuccess: refresh });
  const a = t.support_access;
  const canOpen = t.can_attend && OPEN_STATUSES.includes(t.status);
  if (!a && !canOpen) return null;

  return (
    <section className="surface space-y-3 p-4 text-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <KeyRound className="size-4 text-primary" aria-hidden="true" />
          Acesso ao workspace
        </h2>
        {a && (
          <Badge tone="success" dot>
            Ativo
          </Badge>
        )}
      </div>

      {a ? (
        <>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Só leitura, até {formatDateTime(a.expires_at)}
            {a.renewals > 0 ? ` (renovado ${a.renewals}x)` : ""}. O cliente vê na auditoria.
          </p>
          {a.enter_url && (
            <a
              href={a.enter_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
            >
              <LogIn className="size-4" aria-hidden="true" />
              Entrar no workspace
            </a>
          )}
          <div className="grid grid-cols-2 gap-2">
            {canOpen && (
              <Button
                variant="outline"
                size="sm"
                loading={open.isPending}
                onClick={() => open.mutate()}
              >
                Renovar por 24 h
              </Button>
            )}
            <Button
              variant="destructive"
              size="sm"
              className={canOpen ? "" : "col-span-2"}
              loading={close.isPending}
              onClick={() => close.mutate()}
            >
              Encerrar acesso
            </Button>
          </div>
        </>
      ) : (
        <>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Para ver o workspace do cliente como ele vê, só lendo, por 24 h. Fica registrado na
            auditoria do cliente.
          </p>
          <Button variant="outline" block loading={open.isPending} onClick={() => open.mutate()}>
            Abrir acesso ao workspace
          </Button>
        </>
      )}

      <ErrorText>
        {open.isError ? open.error.message : close.isError ? close.error.message : ""}
      </ErrorText>
    </section>
  );
}

function eventDotColor(e: TicketEvent): string {
  switch (e.kind) {
    case "sla_breach":
      return "bg-destructive";
    case "sla_warning":
    case "returned":
      return "bg-warning";
    case "status":
      return e.to_value === "resolved" || e.to_value === "closed"
        ? "bg-success"
        : "bg-muted-foreground/50";
    case "created":
    case "escalated":
      return "bg-primary";
    default:
      return "bg-muted-foreground/50";
  }
}

function TimelineCard({ events }: { events: TicketEvent[] }) {
  const [expanded, setExpanded] = useState(false);
  const hasMore = events.length > 6;
  const visible = hasMore && !expanded ? events.slice(-6) : events;
  const hiddenCount = events.length - visible.length;

  return (
    <section className="surface space-y-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <History className="size-4 text-muted-foreground" aria-hidden="true" />
          Histórico
        </h2>
        <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
          {events.length}
        </span>
      </div>

      {hasMore && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="text-xs font-medium text-primary hover:underline"
        >
          {expanded ? "Mostrar menos" : `Mostrar ${hiddenCount} anteriores`}
        </button>
      )}

      <ol
        aria-label="Histórico"
        className="relative space-y-3.5 before:absolute before:bottom-2 before:left-[7px] before:top-2 before:w-px before:bg-border"
      >
        {visible.map((e) => {
          const textColor =
            e.kind === "sla_breach"
              ? "text-destructive font-medium"
              : e.kind === "sla_warning"
                ? "text-warning font-medium"
                : "text-foreground";
          return (
            <li key={e.id} className="relative pl-6 text-xs">
              <span
                aria-hidden="true"
                className={cn(
                  "absolute left-[3px] top-1 size-[9px] rounded-full ring-2 ring-card",
                  eventDotColor(e)
                )}
              />
              <p className={textColor}>{eventText(e)}</p>
              {e.reason && (
                <p className="mt-1 rounded-lg bg-muted/60 px-2.5 py-1.5 text-xs text-muted-foreground">
                  Motivo: {e.reason}
                </p>
              )}
              <p className="mt-0.5 tabular-nums text-muted-foreground">
                {e.actor.name || SIDE_LABELS[e.actor.side] || "Sistema"} ·{" "}
                {formatDateTime(e.created_at)}
              </p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function TicketSidebar({
  t,
  staff,
  userId,
}: {
  t: TicketDetail;
  staff: boolean;
  userId: string;
}) {
  return (
    <>
      <ActionsCard t={t} staff={staff} userId={userId} />
      <SlaCard t={t} />
      {staff && <AccessCard t={t} />}
      <TimelineCard events={t.events} />
    </>
  );
}
