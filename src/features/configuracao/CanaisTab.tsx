import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, RefreshCw, Webhook } from "lucide-react";
import { useState, type FormEvent } from "react";
import { workspaceConfigApi, type Channel } from "@/api/workspaceConfig";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { ErrorText } from "@/ui/feedback";
import { Field } from "@/ui/field";
import { ForcedRemovalPanel } from "./ForcedRemovalPanel";

const STATUS: Record<string, { label: string; tone: "success" | "warning" | "neutral" }> = {
  connected: { label: "Conectado", tone: "success" },
  disconnected: { label: "Desconectado", tone: "warning" },
  created: { label: "Criado", tone: "neutral" },
};

const statusOf = (status: string | null) =>
  STATUS[status ?? ""] ?? { label: status || "sem status", tone: "neutral" as const };

const hintText = (hint: string | null | undefined, fallback: string) =>
  hint ? `Configurado ${hint} — preencha só para trocar` : fallback;

/** Trocar a credencial do canal não oficial: só-escrita, campo vazio mantém o atual. */
function CredentialsForm({ companyId, channel }: { companyId: string; channel: Channel }) {
  const client = useQueryClient();
  const [instanceToken, setInstanceToken] = useState("");
  const [clientToken, setClientToken] = useState("");
  const mutation = useMutation({
    mutationFn: () =>
      workspaceConfigApi.setCredentials(companyId, channel.id, {
        ...(instanceToken.trim() ? { instance_token: instanceToken.trim() } : {}),
        ...(clientToken.trim() ? { client_token: clientToken.trim() } : {}),
      }),
    onSuccess: async () => {
      setInstanceToken("");
      setClientToken("");
      await client.invalidateQueries({ queryKey: ["channels", companyId] });
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    mutation.mutate();
  };
  const empty = !instanceToken.trim() && !clientToken.trim();
  return (
    <form
      onSubmit={submit}
      className="space-y-3"
      aria-label={`Credencial: ${channel.display_name}`}
    >
      <h3 className="text-sm font-semibold">Credencial</h3>
      <Field
        label="Token da instância"
        value={instanceToken}
        maxLength={500}
        autoComplete="off"
        placeholder={hintText(channel.credentials?.instance_token, "Token da instância")}
        onChange={(e) => setInstanceToken(e.target.value)}
      />
      <Field
        label="Client-Token (token de segurança da conta)"
        value={clientToken}
        maxLength={500}
        autoComplete="off"
        placeholder={hintText(channel.credentials?.client_token, "Token de segurança da conta")}
        onChange={(e) => setClientToken(e.target.value)}
      />
      <ErrorText>{mutation.error?.message}</ErrorText>
      {mutation.isSuccess && (
        <p className="text-sm text-muted-foreground">
          Credencial salva. Os webhooks foram reapontados.
        </p>
      )}
      <Button type="submit" loading={mutation.isPending} disabled={empty}>
        Salvar credencial
      </Button>
    </form>
  );
}

/** Conferir para onde os webhooks apontam e reconfigurar (o "Reconfigurar webhooks" da tela de canais). */
function WebhooksBlock({ companyId, channel }: { companyId: string; channel: Channel }) {
  const [open, setOpen] = useState(false);
  const query = useQuery({
    queryKey: ["channel-webhooks", companyId, channel.id],
    queryFn: () => workspaceConfigApi.webhooks(companyId, channel.id),
    enabled: open,
  });
  const reconfigure = useMutation({
    mutationFn: () => workspaceConfigApi.reconfigureWebhooks(companyId, channel.id),
    onSettled: () => {
      setOpen(true);
      void query.refetch();
    },
  });
  const conf = query.data;
  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold">Webhooks</h3>
      <div className="flex flex-wrap gap-2">
        {!open && (
          <Button variant="outline" onClick={() => setOpen(true)}>
            Conferir webhooks
          </Button>
        )}
        <Button
          variant="outline"
          loading={reconfigure.isPending}
          onClick={() => reconfigure.mutate()}
        >
          <RefreshCw className="size-4" aria-hidden="true" /> Reconfigurar webhooks
        </Button>
      </div>
      <ErrorText>{reconfigure.error?.message}</ErrorText>
      {reconfigure.isSuccess && (
        <p className="text-sm text-muted-foreground">Webhooks configurados e conferidos.</p>
      )}
      {open && query.isPending && <p className="text-sm text-muted-foreground">Consultando…</p>}
      {open && query.isError && <ErrorText>{query.error.message}</ErrorText>}
      {conf && (
        <div className="space-y-2 text-sm">
          <p className="break-all text-muted-foreground">Destino: {conf.destino}</p>
          {conf.verificavel ? (
            <>
              <Badge tone={conf.ok ? "success" : "warning"}>
                {conf.ok ? "Todos apontam para cá" : `Pendentes: ${conf.pendentes.join(", ")}`}
              </Badge>
              <ul className="space-y-1">
                {Object.entries(conf.campos).map(([campo, estado]) => (
                  <li key={campo} className="flex flex-wrap justify-between gap-2">
                    <span>{campo}</span>
                    <span className="text-muted-foreground">{estado}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-muted-foreground">
              O provedor não devolve as URLs para conferir.
              {conf.aplicado_em
                ? ` Aplicados em ${new Date(conf.aplicado_em).toLocaleString("pt-BR")}.`
                : " Use Reconfigurar para aplicar de novo."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** "Webhook & Segurança" da Meta: a URL única de ingestão e se a conta está assinada. */
function MetaWebhook({ channel }: { channel: Channel }) {
  const [copied, setCopied] = useState(false);
  const meta = channel.meta;
  if (!meta) return <p className="text-sm text-muted-foreground">Cadastro da Meta incompleto.</p>;
  return (
    <div className="space-y-3 text-sm">
      <h3 className="flex items-center gap-2 font-semibold">
        <Webhook className="size-4" aria-hidden="true" /> Webhook & Segurança
        <Badge tone={meta.webhook_subscribed ? "success" : "warning"}>
          {meta.webhook_subscribed ? "Assinado" : "Não assinado"}
        </Badge>
      </h3>
      <div className="flex items-center justify-between gap-2 rounded-xl border bg-muted/40 p-3 font-mono text-xs">
        <span className="break-all">{meta.webhook_url}</span>
        <Button
          variant="ghost"
          aria-label="Copiar URL do webhook"
          onClick={() => {
            void navigator.clipboard?.writeText(meta.webhook_url);
            setCopied(true);
          }}
        >
          <Copy className="size-4" aria-hidden="true" />
        </Button>
      </div>
      {copied && <p className="text-muted-foreground">URL copiada.</p>}
      <p className="text-muted-foreground">
        WABA {meta.waba_id} · número {meta.display_phone_number ?? meta.phone_number_id}
        {meta.webhook_subscribed_at
          ? ` · assinado em ${new Date(meta.webhook_subscribed_at).toLocaleString("pt-BR")}`
          : ""}
      </p>
    </div>
  );
}

/** Canais do cliente pelo Painel (plano de papéis, onda 3b, D12). */
export function ChannelsTab({ companyId }: { companyId: string }) {
  const [forcando, setForcando] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ["channels", companyId],
    queryFn: () => workspaceConfigApi.channels(companyId),
  });
  if (query.isPending) return <p className="text-sm text-muted-foreground">Carregando…</p>;
  if (query.isError) return <ErrorText>{query.error.message}</ErrorText>;
  if (!query.data.length)
    return <p className="text-sm text-muted-foreground">Este cliente ainda não tem canais.</p>;
  return (
    <div className="space-y-4">
      {query.data.map((ch) => {
        const st = statusOf(ch.status);
        return (
          <section
            key={ch.id}
            className="surface space-y-4 p-5"
            aria-label={ch.display_name ?? ch.id}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-semibold">{ch.display_name ?? ch.id}</h2>
                <p className="text-xs text-muted-foreground">
                  {ch.official ? "Canal oficial (Meta)" : "Canal não oficial"}
                  {ch.number ? ` · ${ch.number}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {ch.recusa && <Badge tone="danger">O fornecedor recusou a exclusão</Badge>}
                <Badge tone={st.tone}>{st.label}</Badge>
              </div>
            </div>
            {ch.recusa?.pode_forcar &&
              (forcando === ch.id ? (
                <ForcedRemovalPanel
                  companyId={companyId}
                  channel={ch}
                  onClose={() => setForcando(null)}
                />
              ) : (
                <Button variant="destructive" onClick={() => setForcando(ch.id)}>
                  Excluir canal (equipe AG3)
                </Button>
              ))}
            {ch.official ? (
              <MetaWebhook channel={ch} />
            ) : (
              <div className="grid gap-6 lg:grid-cols-2">
                <CredentialsForm companyId={companyId} channel={ch} />
                <WebhooksBlock companyId={companyId} channel={ch} />
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
