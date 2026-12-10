import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertTriangle, ChevronDown } from "lucide-react";
import { useState, type ReactNode } from "react";
import {
  partnersApi,
  type CompanyUser,
  type DeactivationHandover,
  type DeactivationResult,
} from "@/api/partners";
import { Button } from "@/ui/button";
import { ErrorText } from "@/ui/feedback";

const DEFAULT_HANDOVER: DeactivationHandover = {
  idle_conversations: "finish",
  conversations_to: null,
  cards: "keep",
  cards_to: null,
  channels_to: null,
};

const n = (qtd: number, um: string, varios: string) => `${qtd} ${qtd === 1 ? um : varios}`;

/** Frase curta do que a inativação fez (para a linha do usuário). */
function deactivationResultText(r: DeactivationResult | undefined): string {
  if (!r) return "";
  const partes: string[] = [];
  if (r.conversations_queued)
    partes.push(
      `${n(r.conversations_queued, "conversa voltou", "conversas voltaram")} para a fila`
    );
  if (r.conversations_transferred)
    partes.push(n(r.conversations_transferred, "conversa transferida", "conversas transferidas"));
  if (r.conversations_finished)
    partes.push(
      n(r.conversations_finished, "conversa parada finalizada", "conversas paradas finalizadas")
    );
  if (r.cards_moved) partes.push(n(r.cards_moved, "card transferido", "cards transferidos"));
  if (r.cards_unassigned)
    partes.push(`${n(r.cards_unassigned, "card ficou", "cards ficaram")} sem dono`);
  if (r.channels) partes.push(n(r.channels, "canal atualizado", "canais atualizados"));
  return partes.length ? `${partes.join(", ")}.` : "";
}

function Choice({
  id,
  label,
  value,
  onChange,
  disabled,
  children,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          className="min-h-10 w-full appearance-none rounded-xl border border-input bg-background pl-3 pr-9 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        >
          {children}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
      </div>
    </div>
  );
}

const Hint = ({ children }: { children: ReactNode }) => (
  <p className="text-xs text-muted-foreground">{children}</p>
);

/**
 * Inativar com destino (plano de inativação do backend): o resumo do que a pessoa tem e para onde vai cada coisa.
 * Sem mexer em nada, vale o padrão: conversas em andamento para a fila, paradas finalizadas sem operador, cards
 * com ela e canais comuns.
 */
export function DeactivateUser({
  companyId,
  user,
  people,
  onDone,
  onCancel,
}: {
  companyId: string;
  user: CompanyUser;
  /** Pessoas ativas do cliente que podem receber (sem a própria). */
  people: CompanyUser[];
  onDone: (resumo: string) => void;
  onCancel: () => void;
}) {
  const [h, setH] = useState<DeactivationHandover>(DEFAULT_HANDOVER);
  const set = (patch: Partial<DeactivationHandover>) => setH((prev) => ({ ...prev, ...patch }));
  const name = user.full_name || user.email;
  const preview = useQuery({
    queryKey: ["deactivation-preview", companyId, user.id],
    queryFn: () => partnersApi.deactivationPreview(companyId, user.id),
    staleTime: 0,
  });
  const mutation = useMutation({
    mutationFn: () => partnersApi.deactivateCompanyUser(companyId, user.id, h),
    onSuccess: (res) => onDone(deactivationResultText(res.deactivation)),
  });
  const busy = mutation.isPending;
  const nome = (id: string | null) =>
    people.find((p) => p.id === id)?.full_name || "a pessoa escolhida";
  const options = people.map((p) => (
    <option key={p.id} value={p.id}>
      {p.full_name || p.email}
    </option>
  ));
  const p = preview.data;
  const incompleto = h.cards === "transfer" && !h.cards_to;

  return (
    <div
      className="mt-2 space-y-4 rounded-xl border border-amber-500/30 bg-amber-500/[0.04] p-4 text-sm"
      role="group"
      aria-label={`Inativar ${name}`}
    >
      <p className="font-semibold text-foreground">Inativar {name}?</p>
      {preview.isLoading && (
        <p className="text-muted-foreground">Carregando o que {name} tem hoje…</p>
      )}
      {preview.error && (
        <div className="space-y-1">
          <ErrorText>{preview.error.message}</ErrorText>
          <Hint>
            Se inativar mesmo assim, vale o padrão: conversas em andamento voltam para a fila, as
            paradas são finalizadas sem operador, os cards ficam com {name} e os canais viram
            comuns.
          </Hint>
        </div>
      )}
      {p && (
        <>
          <div className="rounded-lg bg-muted/50 p-3">
            <p className="mb-1 font-medium">O que {name} tem hoje</p>
            <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">
              {p.conversations.recent > 0 && (
                <li>
                  {n(p.conversations.recent, "conversa em andamento", "conversas em andamento")}
                </li>
              )}
              {p.conversations.idle > 0 && (
                <li>
                  {n(p.conversations.idle, "conversa parada", "conversas paradas")} (sem mensagem há
                  mais de {p.idle_days} dias)
                </li>
              )}
              {p.cards.total > 0 && <li>{n(p.cards.total, "card aberto", "cards abertos")}</li>}
              {p.tasks.total > 0 && <li>{n(p.tasks.total, "tarefa aberta", "tarefas abertas")}</li>}
              {p.events.total > 0 && (
                <li>{n(p.events.total, "compromisso na agenda", "compromissos na agenda")}</li>
              )}
              {p.channels.length > 0 && (
                <li>Canais: {p.channels.map((c) => c.name || "Canal").join(", ")}</li>
              )}
              {p.conversations.recent +
                p.conversations.idle +
                p.cards.total +
                p.tasks.total +
                p.events.total +
                p.channels.length ===
                0 && <li>Nenhuma conversa aberta, card, tarefa ou canal.</li>}
            </ul>
          </div>

          {p.conversations.recent > 0 && (
            <div className="space-y-1">
              <Choice
                id={`conv-${user.id}`}
                label="Conversas em andamento"
                value={h.conversations_to ?? ""}
                onChange={(v) => set({ conversations_to: v || null })}
                disabled={busy}
              >
                <option value="">Voltar para a fila</option>
                {options}
              </Choice>
              <Hint>
                {h.conversations_to
                  ? `Vão para a fila de ${nome(h.conversations_to)}, que precisa aceitar cada uma.`
                  : "Voltam para a fila e são redistribuídas entre os operadores ativos."}
              </Hint>
            </div>
          )}

          {p.conversations.idle > 0 && (
            <div className="space-y-1">
              <Choice
                id={`paradas-${user.id}`}
                label={`Conversas paradas (sem mensagem há mais de ${p.idle_days} dias)`}
                value={h.idle_conversations}
                onChange={(v) =>
                  set({ idle_conversations: v as DeactivationHandover["idle_conversations"] })
                }
                disabled={busy}
              >
                <option value="finish">Finalizar sem operador</option>
                <option value="like_recent">Tratar como as em andamento</option>
              </Choice>
              {h.idle_conversations === "finish" && (
                <Hint>
                  Se o contato escrever de novo, a conversa volta para a fila e é redistribuída
                  entre os operadores ativos.
                </Hint>
              )}
            </div>
          )}

          {p.cards.total > 0 && (
            <div className="space-y-1">
              <Hint>O card do contato cuja conversa saiu vai junto com a conversa. Os demais:</Hint>
              <Choice
                id={`cards-${user.id}`}
                label="Cards"
                value={h.cards}
                onChange={(v) =>
                  set({
                    cards: v as DeactivationHandover["cards"],
                    cards_to: v === "transfer" ? h.cards_to : null,
                  })
                }
                disabled={busy}
              >
                <option value="keep">Ficam com {name}</option>
                <option value="unassign">Ficam sem dono</option>
                <option value="transfer">Transferir para…</option>
              </Choice>
              {h.cards === "transfer" && (
                <Choice
                  id={`cards-para-${user.id}`}
                  label="Quem recebe os cards"
                  value={h.cards_to ?? ""}
                  onChange={(v) => set({ cards_to: v || null })}
                  disabled={busy}
                >
                  <option value="" disabled>
                    Escolha
                  </option>
                  {options}
                </Choice>
              )}
              <Hint>
                {h.cards === "keep" &&
                  "Mesma etapa e mesmo responsável. Aparecem no filtro “Responsável inativo” do board."}
                {h.cards === "unassign" &&
                  "Mesma etapa, sem dono: a equipe toda vê até alguém assumir."}
                {h.cards === "transfer" &&
                  "Mesma etapa. Se a pessoa já tiver card do mesmo contato no funil, fica com os dois, cada um com o seu histórico."}
              </Hint>
            </div>
          )}

          {p.tasks.total + p.events.total > 0 && (
            <Hint>
              Tarefas e compromissos ligados a um card vão junto com o card.
              {p.tasks.without_card + p.events.without_card > 0 &&
                ` ${n(p.tasks.without_card + p.events.without_card, "item sem card fica", "itens sem card ficam")} com ${name}.`}
            </Hint>
          )}

          {p.channels.length > 0 && (
            <div className="space-y-1">
              <Choice
                id={`canais-${user.id}`}
                label={p.channels.length === 1 ? "Canal" : "Canais"}
                value={h.channels_to ?? ""}
                onChange={(v) => set({ channels_to: v || null })}
                disabled={busy}
              >
                <option value="">Virar canal comum</option>
                {options}
              </Choice>
            </div>
          )}

          {p.flows.length > 0 && (
            <div className="flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden="true" />
              <p>
                {p.flows.length === 1 ? "O fluxo" : "Os fluxos"}{" "}
                {p.flows.map((f) => `“${f.name || "sem nome"}”`).join(", ")} mandam atendimento para{" "}
                {name}. Enquanto estiver inativo, essas conversas vão para a fila geral.
              </p>
            </div>
          )}
        </>
      )}

      <Hint>
        Perde o acesso na hora e deixa de receber atendimentos. Reativar depois não devolve nada: o
        que foi passado continua com quem recebeu.
      </Hint>
      <ErrorText>{mutation.error?.message}</ErrorText>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="destructive"
          loading={busy}
          disabled={preview.isLoading || incompleto}
          onClick={() => mutation.mutate()}
        >
          Inativar
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={busy}>
          Cancelar
        </Button>
      </div>
    </div>
  );
}
