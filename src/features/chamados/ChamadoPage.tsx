import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Building2,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Star,
  Tag,
  User,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { supportApi } from "@/api/support";
import { usePanel } from "@/features/auth/AuthProvider";
import { formatDateTime } from "@/lib/format";
import { levelLabel, priority, slaBadge, ticketStatus } from "@/lib/support";
import { cn } from "@/lib/utils";
import { Badge } from "@/ui/badge";
import { ErrorText } from "@/ui/feedback";
import { TicketMessage, TicketRatingCard } from "./TicketMessage";
import { TicketReply } from "./TicketReply";
import { TicketSidebar } from "./TicketSidebar";

type MessageFilter = "all" | "public" | "notes";

const MESSAGE_FILTERS: { key: MessageFilter; label: string }[] = [
  { key: "all", label: "Todas" },
  { key: "public", label: "Ao cliente" },
  { key: "notes", label: "Notas" },
];

function TicketSkeleton() {
  return (
    <div className="space-y-5" role="status">
      <span className="sr-only">Carregando chamado</span>
      <div className="h-5 w-24 animate-pulse rounded-lg bg-muted" />
      <div className="surface space-y-4 p-5">
        <div className="flex gap-2">
          <div className="h-6 w-16 animate-pulse rounded-full bg-muted" />
          <div className="h-6 w-24 animate-pulse rounded-full bg-muted" />
          <div className="h-6 w-28 animate-pulse rounded-full bg-muted" />
        </div>
        <div className="h-7 w-2/3 animate-pulse rounded-lg bg-muted" />
        <div className="h-4 w-1/2 animate-pulse rounded-lg bg-muted" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="space-y-3">
          <div className="surface h-28 animate-pulse" />
          <div className="surface h-28 animate-pulse" />
          <div className="surface h-48 animate-pulse" />
        </div>
        <div className="space-y-4">
          <div className="surface h-64 animate-pulse" />
          <div className="surface h-40 animate-pulse" />
        </div>
      </div>
    </div>
  );
}

/**
 * Um chamado no Painel de Parcerias (5.1 e 5.2; passo 8a): a conversa com as notas internas destacadas, a resposta (ao
 * cliente, nota interna ou nota só da AG3) com anexos, as ações de quem atende no nível (situação, prioridade,
 * assumir, escalar; a equipe AG3 também devolve e liga a issue no N3), o acesso de suporte e o histórico.
 */
export function ChamadoPage() {
  const { id = "" } = useParams();
  const panel = usePanel();
  const staff = panel.kind === "ag3";
  const [filter, setFilter] = useState<MessageFilter>("all");
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<number | null>(null);

  useEffect(() => {
    setFilter("all");
  }, [id]);

  useEffect(() => {
    return () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    };
  }, []);

  const query = useQuery({
    queryKey: ["ticket", id],
    queryFn: () => supportApi.get(id),
    refetchInterval: 30_000,
  });

  if (query.isPending) return <TicketSkeleton />;
  if (query.isError) return <ErrorText>{query.error.message}</ErrorText>;

  const t = query.data;
  const st = ticketStatus(t.status);
  const pr = priority(t.priority);
  const sla = slaBadge(t);
  const hasNotes = t.messages.some((m) => m.visibility !== "public");
  const visibleMessages = t.messages.filter((m) => {
    if (filter === "public") return m.visibility === "public";
    if (filter === "notes") return m.visibility !== "public";
    return true;
  });

  const copyNumber = () => {
    void navigator.clipboard?.writeText(`#${t.number}`);
    setCopied(true);
    if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <>
      <Link
        to="/chamados"
        className="mb-3 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-primary hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Chamados
      </Link>

      <header className="surface mb-6 p-5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={copyNumber}
            title="Copiar número do chamado"
            className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold tabular-nums text-foreground transition-colors hover:bg-muted/80"
          >
            <span>#{t.number}</span>
            {copied ? (
              <Check className="size-3 text-success" aria-hidden="true" />
            ) : (
              <Copy className="size-3 text-muted-foreground" aria-hidden="true" />
            )}
          </button>
          <Badge tone={st.tone} dot>
            {st.label}
          </Badge>
          <Badge tone={pr.tone} dot>
            Prioridade {pr.label.toLowerCase()}
          </Badge>
          <Badge>{levelLabel(t.level)}</Badge>
          {sla && (
            <Badge tone={sla.tone} dot>
              {sla.label}
            </Badge>
          )}
        </div>

        <h1 className="mt-2.5 text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          {t.subject}
        </h1>

        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border/60 pt-3.5 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Building2 className="size-3.5 shrink-0" aria-hidden="true" />
            <Link
              to={`/clientes/${encodeURIComponent(t.company.id)}`}
              className="font-medium text-primary hover:underline"
            >
              {t.company.name}
            </Link>
            {staff && <span>{t.partner ? `· ${t.partner.name}` : "· cliente direto"}</span>}
          </span>

          <span className="inline-flex items-center gap-1.5">
            <Tag className="size-3.5 shrink-0" aria-hidden="true" />
            <span>{t.category.name}</span>
          </span>

          <span className="inline-flex items-center gap-1.5">
            <Clock className="size-3.5 shrink-0" aria-hidden="true" />
            <span>Aberto em {formatDateTime(t.created_at)}</span>
          </span>

          {t.opened_by?.name && (
            <span className="inline-flex items-center gap-1.5">
              <User className="size-3.5 shrink-0" aria-hidden="true" />
              <span>por {t.opened_by.name}</span>
            </span>
          )}

          {t.issue_url && (
            <a
              href={t.issue_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            >
              <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
              Issue vinculada
            </a>
          )}

          {t.rating && (
            <span className="inline-flex items-center gap-1 font-medium text-foreground">
              <Star className="size-3.5 fill-warning text-warning" aria-hidden="true" />
              Avaliado {t.rating.score} de 5
            </span>
          )}
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start">
        <div className="min-w-0 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-foreground">Conversa</h2>
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
                {t.messages.length}
              </span>
            </div>

            {hasNotes && (
              <div
                role="group"
                aria-label="Filtrar mensagens"
                className="inline-flex rounded-full bg-muted p-0.5"
              >
                {MESSAGE_FILTERS.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={filter === item.key}
                    onClick={() => setFilter(item.key)}
                    className={cn(
                      "min-h-8 rounded-full px-3 text-xs font-medium transition-colors",
                      filter === item.key
                        ? "bg-card text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <ul className="space-y-3" aria-label="Conversa">
            {visibleMessages.map((m) => (
              <TicketMessage key={m.id} m={m} />
            ))}
          </ul>

          {t.rating && <TicketRatingCard rating={t.rating} />}

          <TicketReply key={t.id} t={t} staff={staff} />
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6">
          <TicketSidebar key={t.id} t={t} staff={staff} userId={panel.user.id} />
        </aside>
      </div>
    </>
  );
}
