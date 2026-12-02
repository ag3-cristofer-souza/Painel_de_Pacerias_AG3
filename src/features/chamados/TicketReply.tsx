import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  FileText,
  Image,
  Lock,
  MessageSquare,
  Paperclip,
  Send,
  Shield,
  Upload,
  X,
} from "lucide-react";
import {
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { supportApi, type TicketDetail, type Visibility } from "@/api/support";
import { VISIBILITY, fileSize } from "@/lib/support";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { ErrorText } from "@/ui/feedback";

const MAX_FILES = 5;
const MAX_BYTES = 10 * 1024 * 1024;

const VISIBILITY_META: Record<
  Visibility,
  {
    icon: typeof MessageSquare;
    tabActive: string;
    container: string;
    banner: string;
  }
> = {
  public: {
    icon: MessageSquare,
    tabActive: "bg-primary text-primary-foreground shadow-sm",
    container: "border-border/70",
    banner: "bg-muted/60 text-muted-foreground",
  },
  internal: {
    icon: Lock,
    tabActive: "bg-warning text-warning-foreground shadow-sm",
    container: "border-warning/40 bg-warning/[0.03]",
    banner: "bg-warning/10 text-warning",
  },
  ag3: {
    icon: Shield,
    tabActive: "bg-brand text-brand-foreground shadow-sm",
    container: "border-brand/30 bg-brand/[0.03]",
    banner: "bg-brand/10 text-brand",
  },
};

export function TicketReply({ t, staff }: { t: TicketDetail; staff: boolean }) {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const options: Visibility[] = [
    ...(t.can_attend && t.status !== "closed" ? (["public"] as const) : []),
    "internal",
    ...(staff ? (["ag3"] as const) : []),
  ];
  const [visibility, setVisibility] = useState<Visibility>(options[0] ?? "internal");
  const activeVisibility: Visibility = options.includes(visibility)
    ? visibility
    : (options[0] ?? "internal");
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState("");
  const [dragging, setDragging] = useState(false);

  const send = useMutation({
    mutationFn: () =>
      supportApi.reply(t.id, { body: body.trim(), visibility: activeVisibility, files }),
    onSuccess: () => {
      setBody("");
      setFiles([]);
      setFileError("");
      void qc.invalidateQueries({ queryKey: ["ticket", t.id] });
      void qc.invalidateQueries({ queryKey: ["tickets"] });
    },
  });

  const add = (list: FileList | null) => {
    const picked = Array.from(list ?? []);
    if (picked.length === 0) return;
    const big = picked.filter((f) => f.size > MAX_BYTES);
    const valid = picked.filter((f) => f.size <= MAX_BYTES);
    const next = [...files, ...valid].slice(0, MAX_FILES);
    setFiles(next);
    setFileError(
      big.length
        ? `${big.map((f) => f.name).join(", ")}: maior que 10 MB.`
        : files.length + valid.length > MAX_FILES
          ? `Até ${MAX_FILES} arquivos por mensagem.`
          : ""
    );
    if (input.current) input.current.value = "";
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (body.trim() && !send.isPending) send.mutate();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && body.trim() && !send.isPending) {
      e.preventDefault();
      send.mutate();
    }
  };

  const handlePaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    if (e.clipboardData?.files && e.clipboardData.files.length > 0) {
      add(e.clipboardData.files);
    }
  };

  const handleDragOver = (e: DragEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!dragging) setDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLFormElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLFormElement>) => {
    e.preventDefault();
    setDragging(false);
    add(e.dataTransfer.files);
  };

  const meta = VISIBILITY_META[activeVisibility];
  const HintIcon = meta.icon;

  return (
    <form
      onSubmit={submit}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={cn(
        "surface space-y-3 border p-4 transition-colors",
        meta.container,
        dragging && "ring-2 ring-primary ring-dashed"
      )}
      aria-label="Responder"
    >
      <fieldset className="flex flex-wrap gap-2">
        <legend className="sr-only">Para quem</legend>
        {options.map((v) => {
          const TabIcon = VISIBILITY_META[v].icon;
          const selected = activeVisibility === v;
          return (
            <label
              key={v}
              className={cn(
                "inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors",
                selected
                  ? VISIBILITY_META[v].tabActive
                  : "bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground"
              )}
            >
              <input
                type="radio"
                name="visibility"
                value={v}
                checked={selected}
                onChange={() => setVisibility(v)}
                className="sr-only"
              />
              <TabIcon className="size-3.5 shrink-0" aria-hidden="true" />
              {VISIBILITY[v]?.label ?? v}
            </label>
          );
        })}
      </fieldset>

      <div
        className={cn(
          "flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium",
          meta.banner
        )}
      >
        <HintIcon className="size-3.5 shrink-0" aria-hidden="true" />
        <span>{VISIBILITY[activeVisibility]?.hint}</span>
      </div>

      <div className="relative">
        <label className="block">
          <span className="sr-only">Mensagem</span>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            onKeyDown={handleKeyDown}
            onPaste={handlePaste}
            rows={4}
            maxLength={20000}
            placeholder={
              activeVisibility === "public" ? "Escreva a resposta ao cliente" : "Escreva a nota"
            }
            className="w-full rounded-xl border border-input bg-background p-3 text-sm leading-relaxed outline-none transition-shadow placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>
        {dragging && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl bg-primary/10 text-xs font-semibold text-primary">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-background/95 px-3 py-1.5 shadow-sm">
              <Upload className="size-3.5" aria-hidden="true" />
              Solte os arquivos para anexar
            </span>
          </div>
        )}
      </div>

      <input
        ref={input}
        type="file"
        multiple
        className="hidden"
        aria-label="Anexar arquivos"
        onChange={(e) => add(e.target.files)}
      />

      {files.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Arquivos anexados">
          {files.map((f, i) => {
            const FileIcon = f.type.startsWith("image/") ? Image : FileText;
            return (
              <li
                key={`${f.name}-${i}`}
                className="flex items-center gap-1.5 rounded-xl border border-border/80 bg-background px-2.5 py-1.5 text-xs"
              >
                <FileIcon className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                <span className="max-w-[12rem] truncate font-medium">{f.name}</span>
                <span className="text-muted-foreground">{fileSize(f.size)}</span>
                <button
                  type="button"
                  aria-label={`Remover ${f.name}`}
                  onClick={() => setFiles(files.filter((_, j) => j !== i))}
                  className="ml-0.5 rounded-md p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <ErrorText>{fileError}</ErrorText>
      <ErrorText>{send.isError ? send.error.message : ""}</ErrorText>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <Button
          variant="outline"
          onClick={() => input.current?.click()}
          disabled={files.length >= MAX_FILES || send.isPending}
        >
          <Paperclip aria-hidden="true" />
          Anexar{files.length > 0 ? ` (${files.length}/${MAX_FILES})` : ""}
        </Button>
        <div className="flex items-center gap-3">
          <span className="hidden text-xs text-muted-foreground sm:inline">
            Ctrl + Enter para enviar
          </span>
          <Button type="submit" loading={send.isPending} disabled={!body.trim()}>
            <Send aria-hidden="true" />
            Enviar
          </Button>
        </div>
      </div>
    </form>
  );
}
