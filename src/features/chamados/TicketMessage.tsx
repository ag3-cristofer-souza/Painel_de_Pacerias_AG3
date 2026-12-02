import { Download, FileText, Image, Lock, Shield, Star } from "lucide-react";
import type { TicketDetail, TicketMessage as TicketMessageType } from "@/api/support";
import { formatDateTime } from "@/lib/format";
import { SIDE_LABELS, VISIBILITY, fileSize } from "@/lib/support";
import { cn } from "@/lib/utils";
import { Badge } from "@/ui/badge";

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const second = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + second).toUpperCase() || "?";
}

function isImageAttachment(name: string, contentType?: string): boolean {
  if (contentType?.startsWith("image/")) return true;
  return /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(name);
}

export function TicketMessage({ m }: { m: TicketMessageType }) {
  const isInternal = m.visibility === "internal";
  const isAg3Note = m.visibility === "ag3";
  const isNote = isInternal || isAg3Note;
  const isClient = m.author.side === "client";
  const authorName = m.author.name || SIDE_LABELS[m.author.side] || "Usuário";
  const roleLabel = SIDE_LABELS[m.author.side] ?? m.author.side;

  const cardClass = isInternal
    ? "border-warning/30 border-l-4 border-l-warning bg-warning/[0.06]"
    : isAg3Note
      ? "border-brand/25 border-l-4 border-l-brand bg-brand/[0.05]"
      : isClient
        ? "border-border/80 bg-card shadow-card"
        : "border-primary/20 bg-primary/[0.04]";

  const avatarClass = isInternal
    ? "bg-warning/15 text-warning"
    : isAg3Note
      ? "bg-brand text-brand-foreground"
      : isClient
        ? "bg-muted text-foreground"
        : m.author.side === "ag3"
          ? "bg-brand text-brand-foreground"
          : "bg-primary/15 text-primary";

  return (
    <li className={cn("rounded-2xl border p-4 text-sm transition-colors", cardClass)}>
      <div className="flex flex-wrap items-center gap-2.5">
        <span
          aria-hidden="true"
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
            avatarClass
          )}
        >
          {initials(authorName)}
        </span>
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold text-foreground">{authorName}</span>
          <span className="text-xs text-muted-foreground">{roleLabel}</span>
          {isInternal && (
            <Badge tone="warning" className="gap-1">
              <Lock className="size-3" aria-hidden="true" />
              {VISIBILITY.internal?.label ?? "Nota interna"}
            </Badge>
          )}
          {isAg3Note && (
            <Badge className="gap-1 bg-brand/10 text-brand">
              <Shield className="size-3" aria-hidden="true" />
              {VISIBILITY.ag3?.label ?? "Nota só da equipe AG3"}
            </Badge>
          )}
        </div>
        <time
          dateTime={m.created_at}
          className="text-xs tabular-nums text-muted-foreground sm:ml-auto"
        >
          {formatDateTime(m.created_at)}
        </time>
      </div>

      <p className="mt-2.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
        {m.body}
      </p>

      {m.attachments.length > 0 && (
        <ul
          className="mt-3 flex flex-wrap gap-2 border-t border-border/50 pt-2.5"
          aria-label="Anexos"
        >
          {m.attachments.map((a) => {
            const Icon = isImageAttachment(a.name, a.content_type) ? Image : FileText;
            const size = fileSize(a.size);
            return (
              <li key={a.key} className="text-xs">
                {a.url ? (
                  <a
                    href={a.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-9 items-center gap-2 rounded-xl border border-border/80 bg-background/80 px-3 py-1.5 font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-background"
                  >
                    <Icon className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                    <span className="max-w-[14rem] truncate">{a.name}</span>
                    {size && <span className="text-muted-foreground">{size}</span>}
                    <Download
                      className="size-3.5 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </a>
                ) : (
                  <span className="inline-flex min-h-9 items-center gap-2 rounded-xl border border-border/60 bg-muted/40 px-3 py-1.5 text-muted-foreground">
                    <Icon className="size-3.5 shrink-0" aria-hidden="true" />
                    <span>{a.name} (indisponível agora)</span>
                    {size && <span>{size}</span>}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {isNote && <span className="sr-only">Mensagem restrita</span>}
    </li>
  );
}

export function TicketRatingCard({ rating }: { rating: NonNullable<TicketDetail["rating"]> }) {
  return (
    <div className="surface border border-warning/30 bg-warning/[0.04] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-foreground">Avaliação do cliente</span>
          <div className="flex items-center gap-0.5" aria-label={`${rating.score} de 5 estrelas`}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Star
                key={n}
                className={cn(
                  "size-4",
                  n <= rating.score ? "fill-warning text-warning" : "text-muted-foreground/30"
                )}
                aria-hidden="true"
              />
            ))}
          </div>
          <span className="text-xs font-semibold tabular-nums text-foreground">
            {rating.score} de 5
          </span>
        </div>
        <time dateTime={rating.rated_at} className="text-xs tabular-nums text-muted-foreground">
          {formatDateTime(rating.rated_at)}
        </time>
      </div>
      {rating.comment && (
        <p className="mt-2 whitespace-pre-wrap break-words text-sm text-foreground">
          {rating.comment}
        </p>
      )}
    </div>
  );
}
