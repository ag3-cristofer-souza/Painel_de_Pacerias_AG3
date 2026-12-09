import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Copy, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import {
  workspaceConfigApi,
  type Channel,
  type ForcedRemoval,
  type ForcedRemovalDone,
} from "@/api/workspaceConfig";
import { formatDate, formatMoneyCents } from "@/lib/format";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { ErrorText } from "@/ui/feedback";
import { Field } from "@/ui/field";

const BLOQUEIO: Record<string, string> = {
  fluxo: "Fluxo",
  cadencia: "Cadência",
  campanha: "Campanha",
  lembrete: "Lembretes de agenda",
  assistente: "Assistente de IA",
};

const quando = (iso: string) => new Date(iso).toLocaleString("pt-BR");

const reais = (cents: number) => formatMoneyCents(cents);

/** Prévia do acerto da mensalidade (adendo pf): o crédito vira desconto na próxima fatura do plano. */
function AcertoPrevia({ c }: { c: NonNullable<ForcedRemoval["cobranca"]> }) {
  return (
    <section className="space-y-1" aria-label="Mensalidade do canal">
      <h3 className="font-semibold">Mensalidade do canal</h3>
      {c.erro ? (
        <p className="text-muted-foreground">
          O Asaas não respondeu agora; o financeiro recebe o aviso para conferir à mão.
        </p>
      ) : (
        <>
          <p>
            {c.credit_cents
              ? `Dias pagos e não usados: ${reais(c.credit_cents)} de desconto na próxima fatura do plano.`
              : "Nenhum dia pago a devolver."}
          </p>
          {!!c.charge_cents && (
            <p className="text-warning">
              Fatura do canal em aberto: {reais(c.charge_cents)} pelos dias usados, a cobrar à mão
              pelo financeiro.
            </p>
          )}
        </>
      )}
    </section>
  );
}

function AcertoFeito({ c }: { c: NonNullable<ForcedRemovalDone["cobranca"]> }) {
  if (c.erro) return <p>Mensalidade: o financeiro foi avisado para conferir à mão.</p>;
  const credito = c.credito_cents ?? 0;
  const descontado = c.descontado_cents ?? 0;
  return (
    <p>
      {credito > 0
        ? descontado >= credito
          ? `Desconto de ${reais(descontado)} aplicado na fatura do plano${c.fatura_vencimento ? ` que vence em ${formatDate(c.fatura_vencimento)}` : ""}.`
          : `Crédito de ${reais(credito)}: ${descontado ? `${reais(descontado)} já descontados; ` : ""}o restante entra na próxima fatura do plano.`
        : "Nenhum dia pago a devolver."}
      {c.a_cobrar_cents ? ` ${reais(c.a_cobrar_cents)} a cobrar à mão pelos dias usados.` : ""} O
      financeiro recebeu a conta por e-mail.
    </p>
  );
}

/** Os identificadores que o financeiro usa para achar a instância no painel do fornecedor. */
function identificadores(d: ForcedRemoval): [string, string][] {
  const linhas: [string, string | null][] = [
    ["ID da instância no fornecedor", d.canal.id_no_fornecedor],
    ["Nome da instância no fornecedor", d.canal.nome_no_fornecedor],
    ["Número", d.canal.numero],
    ["Canal na AG3", d.canal.nome],
    ["Cliente", d.empresa.nome],
    ["Última referência mostrada ao cliente", d.recusas[0]?.ref ?? null],
  ];
  return linhas.filter((l): l is [string, string] => !!l[1]);
}

function situacao(f: ForcedRemoval["fornecedor"]): {
  texto: string;
  tone: "success" | "warning" | "neutral";
} {
  if (!f.consultado) return { texto: f.motivo ?? "Não foi possível consultar.", tone: "neutral" };
  if (!f.existe) return { texto: "Não aparece mais na conta do fornecedor.", tone: "success" };
  const partes = [
    f.conectado ? "conectada" : "desconectada",
    f.cobranca ? `cobrança ${f.cobranca}` : null,
    f.teste ? "em teste" : null,
    f.vence_em
      ? `vence em ${new Date(`${f.vence_em}T12:00:00`).toLocaleDateString("pt-BR")}`
      : null,
  ].filter(Boolean);
  return { texto: `Ainda existe na conta do fornecedor (${partes.join(", ")}).`, tone: "warning" };
}

function Copiar({ texto, rotulo }: { texto: string; rotulo: string }) {
  const [ok, setOk] = useState(false);
  return (
    <Button
      variant="ghost"
      size="sm"
      aria-label={rotulo}
      onClick={() => {
        void navigator.clipboard?.writeText(texto);
        setOk(true);
      }}
    >
      <Copy aria-hidden="true" />
      {ok ? "Copiado" : null}
    </Button>
  );
}

/**
 * Exclusão de canal que o fornecedor recusou, pela equipe AG3 (adendo pa do backend, estudo de canais §8): os dados
 * para o financeiro remover a instância à mão no fornecedor e, depois da resposta dele, "Forçar exclusão" — que apaga
 * só aqui, com as mesmas regras e escolhas da tela do cliente.
 */
export function ForcedRemovalPanel({
  companyId,
  channel,
  onClose,
}: {
  companyId: string;
  channel: Channel;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const [conversas, setConversas] = useState<"transferir" | "arquivar">("arquivar");
  const [destinoId, setDestinoId] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const query = useQuery({
    queryKey: ["forced-removal", companyId, channel.id],
    queryFn: () => workspaceConfigApi.forcedRemoval(companyId, channel.id),
  });
  const forcar = useMutation({
    mutationFn: () =>
      workspaceConfigApi.forceRemoval(companyId, channel.id, {
        conversas,
        destino_id: conversas === "transferir" ? destinoId : null,
        confirmacao,
      }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ["channels", companyId] });
      void client.invalidateQueries({ queryKey: ["channel-refusals"] });
    },
  });

  // pedido do Daniel: não perder os dados antes de copiar — o navegador pergunta antes de fechar ou recarregar
  useEffect(() => {
    if (forcar.isSuccess) return;
    const segurar = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", segurar);
    return () => window.removeEventListener("beforeunload", segurar);
  }, [forcar.isSuccess]);

  if (forcar.isSuccess) {
    const c = forcar.data.conversas;
    return (
      <div
        role="status"
        className="space-y-2 rounded-xl border border-success/40 bg-success/5 p-4 text-sm"
      >
        <p className="font-semibold">Canal excluído.</p>
        <p>
          {c.transferidas ? `${c.transferidas} conversa(s) transferida(s). ` : ""}
          {c.arquivadas ? `${c.arquivadas} arquivada(s). ` : ""}
          Os gestores do cliente foram avisados no sino e a equipe AG3 por e-mail.
        </p>
        {forcar.data.cobranca?.automatica && <AcertoFeito c={forcar.data.cobranca} />}
        <Button variant="outline" size="sm" onClick={onClose}>
          Fechar
        </Button>
      </div>
    );
  }
  if (query.isPending) return <p className="text-sm text-muted-foreground">Carregando…</p>;
  if (query.isError) return <ErrorText>{query.error.message}</ErrorText>;

  const d = query.data;
  const ids = identificadores(d);
  const tudo = ids.map(([k, v]) => `${k}: ${v}`).join("\n");
  const sit = situacao(d.fornecedor);
  const bloqueado = d.uso.bloqueios.length > 0;
  const destinos = d.uso.destinos;
  const pronto =
    !bloqueado && confirmacao.trim().length > 0 && (conversas === "arquivar" || !!destinoId);

  return (
    <div
      className="space-y-5 rounded-xl border border-destructive/30 p-4 text-sm"
      aria-label="Excluir canal (equipe AG3)"
    >
      <div role="alert" className="space-y-2 rounded-xl bg-destructive/5 p-3">
        <p className="flex items-start gap-2 font-semibold text-destructive">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          Este canal só pode ser excluído depois de removido no fornecedor.
        </p>
        <p>
          Encaminhe os dados abaixo ao financeiro pelos canais da equipe. Quando o financeiro
          confirmar que removeu a instância no fornecedor, volte aqui e clique em{" "}
          <strong>Forçar exclusão</strong>.
        </p>
        <p className="font-semibold">
          Não feche nem recarregue esta tela antes de copiar os dados.
        </p>
      </div>

      <section className="space-y-2" aria-label="Dados da instância">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold">Dados para achar a instância no fornecedor</h3>
          <Copiar texto={tudo} rotulo="Copiar todos os dados" />
        </div>
        <dl className="divide-y rounded-xl border">
          {ids.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-2 px-3 py-1.5">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="flex items-center gap-1 break-all font-mono text-xs">
                {v}
                <Copiar texto={v} rotulo={`Copiar ${k}`} />
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="space-y-2" aria-label="Situação no fornecedor">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-semibold">Situação no fornecedor agora</h3>
          <Button
            variant="ghost"
            size="sm"
            loading={query.isFetching}
            onClick={() => void query.refetch()}
          >
            <RefreshCw aria-hidden="true" /> Atualizar
          </Button>
        </div>
        <Badge tone={sit.tone}>{sit.texto}</Badge>
      </section>

      <section className="space-y-2" aria-label="Tentativas recusadas">
        <h3 className="font-semibold">Tentativas recusadas</h3>
        <ul className="space-y-1.5">
          {d.recusas.map((r) => (
            <li key={`${r.em}-${r.ref}`} className="rounded-lg bg-muted/40 px-3 py-2">
              <span className="font-medium">{quando(r.em)}</span>
              {" · "}
              {r.tipo === "fora" ? "fornecedor fora do ar" : "fornecedor recusou"}
              {r.status ? ` (HTTP ${r.status})` : ""}
              {r.por ? ` · por ${r.por}` : ""}
              {r.ref ? ` · ref. ${r.ref}` : ""}
              {r.mensagem && (
                <span className="block break-all font-mono text-xs text-muted-foreground">
                  {r.mensagem}
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>

      {d.cobranca?.automatica && <AcertoPrevia c={d.cobranca} />}

      {bloqueado ? (
        <div
          role="alert"
          className="space-y-1 rounded-xl border border-warning/40 bg-warning/5 p-3"
        >
          <p className="font-semibold">
            Ainda não dá para excluir: o canal está configurado nestes lugares.
          </p>
          <ul className="list-disc pl-5">
            {d.uso.bloqueios.map((b) => (
              <li key={`${b.tipo}-${b.id}`}>
                {BLOQUEIO[b.tipo] ?? b.tipo}: {b.nome}
                {b.pausado ? " (pausado)" : ""}
              </li>
            ))}
          </ul>
          <p className="text-muted-foreground">
            As regras são as mesmas da tela do cliente: o canal deles precisa ser trocado antes.
          </p>
        </div>
      ) : (
        <section className="space-y-3" aria-label="O que fazer com as conversas">
          <h3 className="font-semibold">Conversas</h3>
          <p className="text-muted-foreground">
            {d.uso.conversas.total} conversa(s), {d.uso.conversas.abertas} em aberto
            {d.uso.conversas.grupos ? `, ${d.uso.conversas.grupos} grupo(s)` : ""}.
            {d.uso.operadores
              ? ` Os ${d.uso.operadores} operador(es) vinculados são desvinculados.`
              : ""}
          </p>
          <label className="flex items-start gap-2">
            <input
              type="radio"
              name={`conversas-${channel.id}`}
              checked={conversas === "transferir"}
              disabled={!destinos.length}
              onChange={() => setConversas("transferir")}
            />
            <span>
              <span className="font-medium">Transferir para outro canal</span>
              <span className="block text-xs text-muted-foreground">
                {destinos.length
                  ? "As conversas continuam, saindo pelo canal escolhido. Grupos são arquivados."
                  : "O cliente não tem outro canal conectado para receber as conversas."}
              </span>
            </span>
          </label>
          <label className="flex items-start gap-2">
            <input
              type="radio"
              name={`conversas-${channel.id}`}
              checked={conversas === "arquivar"}
              onChange={() => setConversas("arquivar")}
            />
            <span>
              <span className="font-medium">Arquivar</span>
              <span className="block text-xs text-muted-foreground">
                As conversas são encerradas e ficam só para leitura. O histórico continua no lead.
              </span>
            </span>
          </label>
          {conversas === "transferir" && (
            <label className="block space-y-1">
              <span className="font-medium">Canal de destino</span>
              <select
                className="min-h-11 w-full rounded-xl border bg-card px-3"
                value={destinoId}
                onChange={(e) => setDestinoId(e.target.value)}
              >
                <option value="">Escolha o canal</option>
                {destinos.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.nome}
                    {x.oficial ? " · oficial" : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Field
            label={`Para confirmar, digite o nome do canal: ${channel.display_name ?? ""}`}
            value={confirmacao}
            autoComplete="off"
            maxLength={200}
            onChange={(e) => setConfirmacao(e.target.value)}
          />
        </section>
      )}

      <ErrorText>{forcar.error?.message}</ErrorText>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={onClose} disabled={forcar.isPending}>
          Fechar
        </Button>
        <Button
          variant="destructive"
          loading={forcar.isPending}
          disabled={!pronto}
          onClick={() => forcar.mutate()}
        >
          Forçar exclusão
        </Button>
      </div>
    </div>
  );
}
