import { useQuery } from "@tanstack/react-query";
import { ExternalLink, FileText } from "lucide-react";
import { useState, type ReactNode } from "react";
import { ApiError } from "@/api/client";
import { partnersApi } from "@/api/partners";
import { useAuth, usePanel } from "@/features/auth/AuthProvider";
import { BrandLogo } from "@/ui/brand";
import { Button } from "@/ui/button";
import { ErrorText, FullScreenLoader } from "@/ui/feedback";

/**
 * Termo do Painel de Parcerias (adendo mi, GES-03): com termo pendente, o painel só abre depois do aceite. O texto vem
 * do Django Admin (texto ou link da página do site). Se a rota falhar, nada é bloqueado, como no painel do cliente.
 */
export function TermsGate({ children }: { children: ReactNode }) {
  const panel = usePanel();
  const { retry, signOut } = useAuth();
  const pending = panel.pending_terms ?? [];
  const terms = useQuery({
    queryKey: ["partners", "terms", panel.user.id],
    queryFn: partnersApi.terms,
    enabled: pending.length > 0,
    retry: false,
  });
  const [read, setRead] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!pending.length || terms.isError || (terms.data && !terms.data.length))
    return <>{children}</>;
  if (terms.isLoading || !terms.data) return <FullScreenLoader label="Carregando o termo" />;
  const term = terms.data[0];
  if (!term) return <>{children}</>;

  const accept = async () => {
    setSending(true);
    setError(null);
    try {
      await partnersApi.acceptTerm(term.document_id);
      setRead(false);
      if (terms.data && terms.data.length > 1) await terms.refetch();
      else retry();
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : "Não foi possível registrar o aceite.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-background px-5 py-10">
      <section
        aria-labelledby="termo-titulo"
        className="w-full max-w-2xl rounded-2xl border bg-card p-6 shadow-sm sm:p-8"
      >
        <BrandLogo width={112} height={26} />
        <p className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
          <FileText className="size-4" aria-hidden="true" />
          {term.kind_label} · versão {term.version}
        </p>
        <h1 id="termo-titulo" className="mt-1 text-xl font-semibold">
          {term.title}
        </h1>
        {term.body ? (
          <div className="mt-4 max-h-[50dvh] overflow-y-auto whitespace-pre-wrap rounded-xl border bg-muted/40 p-4 text-sm leading-relaxed">
            {term.body}
          </div>
        ) : null}
        {term.url ? (
          <a
            href={term.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-primary underline underline-offset-2"
          >
            Ler o termo completo <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
        ) : null}
        <label className="mt-5 flex items-start gap-2.5 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-4"
            checked={read}
            onChange={(e) => setRead(e.target.checked)}
            disabled={sending}
          />
          Li e aceito o {term.kind_label.toLowerCase()}.
        </label>
        {error ? <ErrorText className="mt-3">{error}</ErrorText> : null}
        <div className="mt-6 flex flex-col gap-2 sm:flex-row-reverse">
          <Button onClick={accept} disabled={!read} loading={sending}>
            Aceitar e continuar
          </Button>
          <Button variant="ghost" onClick={signOut} disabled={sending}>
            Sair
          </Button>
        </div>
      </section>
    </div>
  );
}
