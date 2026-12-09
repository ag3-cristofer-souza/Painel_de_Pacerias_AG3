import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, Copy, RefreshCw, Smartphone, Webhook } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { workspaceConfigApi, type Channel } from "@/api/workspaceConfig";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { ErrorText } from "@/ui/feedback";
import { Field } from "@/ui/field";
import { formatDateTime } from "@/lib/format";
import type { Tone } from "@/lib/labels";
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
        <Webhook className="size-4" aria-hidden="true" /> Webhook da Meta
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
      {meta.webhook_subscribed_at && (
        <p className="text-muted-foreground">
          Assinado em {formatDateTime(meta.webhook_subscribed_at)}
        </p>
      )}
    </div>
  );
}

/** `558588896105` → `+55 (85) 8889-6105`; o que não for número do Brasil fica como veio. */
function formatPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const d = raw.replace(/\D/g, "");
  const m = /^55(\d{2})(\d{4,5})(\d{4})$/.exec(d);
  return m ? `+55 (${m[1]}) ${m[2]}-${m[3]}` : raw;
}

const QUALITY: Record<string, { label: string; tone: Tone }> = {
  GREEN: { label: "Alta", tone: "success" },
  YELLOW: { label: "Média", tone: "warning" },
  RED: { label: "Baixa", tone: "danger" },
};

const LIMIT: Record<string, string> = {
  TIER_50: "50",
  TIER_250: "250",
  TIER_1K: "1 mil",
  TIER_2K: "2 mil",
  TIER_10K: "10 mil",
  TIER_100K: "100 mil",
};

const limitText = (tier: string) =>
  tier === "TIER_UNLIMITED"
    ? "Sem limite"
    : LIMIT[tier]
      ? `Até ${LIMIT[tier]} conversas iniciadas por dia`
      : tier;

const MODE: Record<string, string> = {
  api_only: "Só API",
  coexistence: "Coexistência (app do WhatsApp + API)",
};

const HEALTH_TONE: Record<string, Tone> = {
  disponivel: "success",
  limitada: "warning",
  bloqueada: "danger",
};

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 break-words text-sm">{children}</dd>
    </div>
  );
}

function Mono({ value }: { value: string | null | undefined }) {
  return value ? <span className="font-mono text-xs">{value}</span> : <>—</>;
}

/** Dados do canal: comuns, os da conta do fornecedor (só equipe AG3) e os da Meta. */
function ChannelFacts({ channel: ch }: { channel: Channel }) {
  const d = ch.detalhes;
  const meta = ch.meta;
  const numero = formatPhone(meta?.display_phone_number ?? ch.number ?? d?.telefone_conectado);
  const quality = meta?.quality_rating ? QUALITY[meta.quality_rating.toUpperCase()] : undefined;
  return (
    <dl className="grid gap-x-6 gap-y-3 rounded-xl bg-muted/40 p-4 sm:grid-cols-2 lg:grid-cols-4">
      <Info label="Número">{numero ?? "—"}</Info>
      {meta ? (
        <Info label="Nome verificado na Meta">{meta.verified_name ?? "—"}</Info>
      ) : (
        <Info label="Perfil no WhatsApp">{d?.perfil ?? "—"}</Info>
      )}
      <Info label="Criado em">{d?.criado_em ? formatDateTime(d.criado_em) : "—"}</Info>
      {d && (
        <Info label="Assistente de IA">
          {d.assistente
            ? `${d.assistente.nome}${d.ia_em_novas_conversas ? " · atende as conversas novas" : ""}`
            : "Nenhum"}
        </Info>
      )}
      {d && (
        <Info label="Operadores">
          {d.compartilhado
            ? "Todos (canal compartilhado)"
            : d.operadores.length
              ? d.operadores.join(", ")
              : "Nenhum vinculado"}
        </Info>
      )}
      {d?.equipe && <Info label="Equipe">{d.equipe}</Info>}
      {ch.fornecedor && (
        <>
          <Info label="Fornecedor">{ch.fornecedor.nome}</Info>
          <Info label="ID no fornecedor">
            <Mono value={ch.fornecedor.id} />
          </Info>
          <Info label="Nome no fornecedor">
            <Mono value={ch.fornecedor.nome_interno} />
          </Info>
        </>
      )}
      {meta && (
        <>
          <Info label="Situação da conta">
            {meta.saude?.rotulo ? (
              <>
                <Badge tone={HEALTH_TONE[meta.saude.situacao ?? ""] ?? "neutral"}>
                  {meta.saude.rotulo}
                </Badge>
                {meta.saude_em && (
                  <span className="mt-1 block text-xs text-muted-foreground">
                    verificado em {formatDateTime(meta.saude_em)}
                  </span>
                )}
              </>
            ) : (
              "Não verificada"
            )}
          </Info>
          <Info label="Qualidade do número">
            {quality ? <Badge tone={quality.tone}>{quality.label}</Badge> : "—"}
          </Info>
          <Info label="Limite de envio">
            {meta.messaging_limit ? limitText(meta.messaging_limit) : "—"}
          </Info>
          <Info label="Modo">{meta.mode ? (MODE[meta.mode] ?? meta.mode) : "—"}</Info>
          <Info label="WABA">
            <Mono value={meta.waba_id} />
          </Info>
          <Info label="ID do número">
            <Mono value={meta.phone_number_id} />
          </Info>
          {meta.business_portfolio_id && (
            <Info label="Portfólio empresarial">
              <Mono value={meta.business_portfolio_id} />
            </Info>
          )}
          {meta.onboarding_status && meta.onboarding_status !== "active" && (
            <Info label="Cadastro na Meta">
              {meta.onboarding_status}
              {meta.onboarding_error ? ` — ${meta.onboarding_error}` : ""}
            </Info>
          )}
        </>
      )}
    </dl>
  );
}

/** Avisos de conta abertos do canal e os problemas que a Meta apontou na última verificação. */
function ChannelWarnings({ channel: ch }: { channel: Channel }) {
  const avisos = ch.detalhes?.avisos ?? [];
  const problemas = ch.meta?.saude?.problemas ?? [];
  const syncError = ch.detalhes?.erro_sincronizacao;
  const travado = ch.detalhes?.travado_cobranca_em;
  if (!avisos.length && !problemas.length && !syncError && !travado) return null;
  return (
    <ul className="space-y-2 text-sm" aria-label="Avisos do canal">
      {travado && (
        <li className="rounded-xl border border-destructive/30 bg-destructive/5 p-3">
          <p className="font-medium">Travado pela cobrança desde {formatDateTime(travado)}</p>
          <p className="text-muted-foreground">
            Nada sai por este canal; o que chega fica guardado até a cobrança ser regularizada.
          </p>
        </li>
      )}
      {avisos.map((a, i) => (
        <li key={`a${i}`} className="rounded-xl border border-warning/30 bg-warning/5 p-3">
          <p className="font-medium">{a.title}</p>
          {a.action && <p className="text-muted-foreground">{a.action}</p>}
          <p className="mt-1 text-xs text-muted-foreground">
            {a.opened_at ? `Desde ${formatDateTime(a.opened_at)}` : ""}
            {a.occurrences && a.occurrences > 1 ? ` · ${a.occurrences} ocorrências` : ""}
            {a.ref ? ` · ref. ${a.ref}` : ""}
          </p>
          {a.support_detail && (
            <p className="mt-1 break-all font-mono text-xs text-muted-foreground">
              {a.support_detail}
            </p>
          )}
        </li>
      ))}
      {problemas.map((p, i) => (
        <li
          key={`p${i}`}
          className={
            p.gravidade === "bloqueada"
              ? "rounded-xl border border-destructive/30 bg-destructive/5 p-3"
              : "rounded-xl border border-warning/30 bg-warning/5 p-3"
          }
        >
          <p className="font-medium">
            Meta: {p.titulo}
            {p.codigo ? ` (${p.codigo})` : ""}
          </p>
          {p.acao && <p className="text-muted-foreground">{p.acao}</p>}
        </li>
      ))}
      {syncError && (
        <li className="rounded-xl border p-3 text-muted-foreground">
          A última leitura do perfil no fornecedor falhou: {syncError}
        </li>
      )}
    </ul>
  );
}

/** Canais do cliente pelo Painel (plano de papéis, onda 3b, D12; detalhes no adendo pc do backend). */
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
        const nAvisos = ch.detalhes?.avisos.length ?? 0;
        const Icon = ch.official ? BadgeCheck : Smartphone;
        return (
          <section
            key={ch.id}
            className="surface space-y-4 p-5"
            aria-label={ch.display_name ?? ch.id}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className={
                    ch.official
                      ? "grid size-10 shrink-0 place-items-center rounded-xl bg-success/10 text-success"
                      : "grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"
                  }
                  aria-hidden="true"
                >
                  <Icon className="size-5" />
                </span>
                <div className="min-w-0">
                  <h2 className="truncate font-semibold">{ch.display_name ?? ch.id}</h2>
                  <p className="text-xs text-muted-foreground">
                    {ch.official ? "WhatsApp oficial (Meta)" : "WhatsApp não oficial"}
                    {ch.fornecedor ? ` · ${ch.fornecedor.nome}` : ""}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {ch.recusa && <Badge tone="danger">O fornecedor recusou a exclusão</Badge>}
                {ch.detalhes?.travado_cobranca_em && (
                  <Badge tone="danger">Travado pela cobrança</Badge>
                )}
                {nAvisos > 0 && (
                  <Badge tone="warning">{nAvisos === 1 ? "1 aviso" : `${nAvisos} avisos`}</Badge>
                )}
                <Badge tone={st.tone} dot>
                  {st.label}
                </Badge>
              </div>
            </div>
            <ChannelFacts channel={ch} />
            <ChannelWarnings channel={ch} />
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
            <details className="group rounded-xl border">
              <summary className="cursor-pointer select-none px-4 py-3 text-sm font-semibold">
                {ch.official ? "Webhook & Segurança" : "Credencial e webhooks"}
              </summary>
              <div className="border-t p-4">
                {ch.official ? (
                  <MetaWebhook channel={ch} />
                ) : (
                  <div className="grid gap-6 lg:grid-cols-2">
                    <CredentialsForm companyId={companyId} channel={ch} />
                    <WebhooksBlock companyId={companyId} channel={ch} />
                  </div>
                )}
              </div>
            </details>
          </section>
        );
      })}
    </div>
  );
}
