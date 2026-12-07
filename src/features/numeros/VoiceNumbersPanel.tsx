import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PhoneCall, Search } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  NUMBER_KINDS,
  voiceNumbersApi,
  type NumberBilling,
  type NumberKind,
  type NumberRequest,
} from "@/api/voiceNumbers";
import { formatDate, formatMoneyCents, parseMoneyCents } from "@/lib/format";
import type { StatusLabel } from "@/lib/labels";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { ErrorText } from "@/ui/feedback";
import { Field } from "@/ui/field";

/**
 * Números de voz do cliente (plano de papéis D22, onda 8, adendo mv): a AG3 busca o número livre na Twilio, digita o
 * preço mensal e pede; o dono e os gestores recebem e-mail e push e aprovam ou recusam na Telefonia. Aprovado, o
 * número é comprado na hora e entra na cobrança. Só o N3, o financeiro e o admin global (`can_order_numbers`).
 */

const STATUS: Record<NumberRequest["status"], StatusLabel> = {
  pending: { label: "Aguardando o cliente", tone: "warning" },
  approved: { label: "Comprando", tone: "warning" },
  purchased: { label: "Ativo", tone: "success" },
  rejected: { label: "Recusado pelo cliente", tone: "neutral" },
  canceled: { label: "Pedido retirado", tone: "neutral" },
  failed: { label: "Compra falhou", tone: "danger" },
  released: { label: "Liberado", tone: "neutral" },
};

const BILLING_NOTE: Record<NumberBilling, string> = {
  automatic:
    "Cobrança automática: aprovado, o número vira uma assinatura própria no Asaas, com a primeira fatura no dia. Ao liberar, a assinatura é cancelada.",
  manual:
    "Cobrança manual: aprovado, o preço é somado à mensalidade combinada; ao liberar, é subtraído. Fica no histórico da mensalidade.",
  partner:
    "Cliente de parceiro: nada é cobrado aqui e o cliente não vê o preço. O valor fica só como registro da AG3.",
};

const select = "min-h-11 rounded-xl border border-input bg-background px-3 text-sm";
const kindLabel = (kind: string) => NUMBER_KINDS.find((k) => k.key === kind)?.label ?? kind;

function RequestForm({
  companyId,
  billing,
  onClose,
}: {
  companyId: string;
  billing: NumberBilling;
  onClose: () => void;
}) {
  const client = useQueryClient();
  const [kind, setKind] = useState<NumberKind>("local");
  const [ddd, setDdd] = useState("");
  const [contains, setContains] = useState("");
  const [chosen, setChosen] = useState("");
  const [price, setPrice] = useState("");
  const search = useMutation({
    mutationFn: () =>
      voiceNumbersApi.available({
        kind,
        ...(ddd.trim() ? { ddd: ddd.trim() } : {}),
        ...(contains.trim() ? { contains: contains.trim() } : {}),
      }),
    onSuccess: () => setChosen(""),
  });
  const cents = parseMoneyCents(price);
  const picked = search.data?.find((n) => n.phone_number === chosen);
  const order = useMutation({
    mutationFn: () =>
      voiceNumbersApi.request(companyId, {
        phone_number: chosen,
        number_type: kind,
        monthly_price_cents: cents as number,
        ...(picked?.locality ? { locality: picked.locality } : {}),
        ...(picked?.region ? { region: picked.region } : {}),
      }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["voice-numbers", companyId] });
      onClose();
    },
  });
  const find = (e: FormEvent) => {
    e.preventDefault();
    search.mutate();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    order.mutate();
  };

  return (
    <div className="mt-3 space-y-4 rounded-xl border p-4">
      <form onSubmit={find} className="flex flex-wrap items-end gap-3" aria-label="Buscar números">
        <label className="space-y-1 text-sm">
          <span className="block font-medium">Tipo</span>
          <select
            className={select}
            value={kind}
            onChange={(e) => {
              search.reset();
              setKind(e.target.value as NumberKind);
            }}
            aria-label="Tipo de número"
          >
            {NUMBER_KINDS.map((k) => (
              <option key={k.key} value={k.key}>
                {k.label}
              </option>
            ))}
          </select>
        </label>
        <Field
          label="DDD"
          value={ddd}
          onChange={(e) => setDdd(e.target.value.replace(/\D/g, "").slice(0, 2))}
          inputMode="numeric"
          placeholder="11"
          className="w-24"
        />
        <Field
          label="Contém (opcional)"
          value={contains}
          onChange={(e) => setContains(e.target.value.replace(/[^\d+]/g, "").slice(0, 16))}
          inputMode="numeric"
          className="w-40"
        />
        <Button type="submit" variant="outline" loading={search.isPending}>
          <Search aria-hidden="true" />
          Buscar
        </Button>
      </form>
      <ErrorText>{search.error?.message}</ErrorText>

      {search.data &&
        (search.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhum número livre com esse filtro. Tente outro DDD ou tire o “contém”.
          </p>
        ) : (
          <form onSubmit={submit} className="space-y-4" aria-label="Pedir número ao cliente">
            <fieldset className="grid max-h-72 gap-2 overflow-y-auto sm:grid-cols-2">
              <legend className="mb-2 text-sm font-medium">Número</legend>
              {search.data.map((n) => (
                <label
                  key={n.phone_number}
                  className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5"
                >
                  <input
                    type="radio"
                    name="numero-voz"
                    value={n.phone_number}
                    checked={chosen === n.phone_number}
                    onChange={() => setChosen(n.phone_number)}
                    className="accent-primary"
                  />
                  <span className="tabular-nums">{n.phone_number}</span>
                  {(n.locality || n.region) && (
                    <span className="truncate text-xs text-muted-foreground">
                      {[n.locality, n.region].filter(Boolean).join(" · ")}
                    </span>
                  )}
                </label>
              ))}
            </fieldset>
            <Field
              label="Preço mensal ao cliente (R$)"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              inputMode="decimal"
              placeholder="99,90"
              className="w-40"
              required
            />
            {cents === undefined && (
              <p className="text-xs text-destructive">Digite um valor como 99,90.</p>
            )}
            <p className="text-xs text-muted-foreground">{BILLING_NOTE[billing]}</p>
            <ErrorText>{order.error?.message}</ErrorText>
            <div className="flex flex-wrap gap-2">
              <Button
                type="submit"
                loading={order.isPending}
                disabled={!chosen || typeof cents !== "number" || cents <= 0}
              >
                Pedir ao cliente
              </Button>
              <Button variant="ghost" onClick={onClose} disabled={order.isPending}>
                Cancelar
              </Button>
            </div>
          </form>
        ))}
      {!search.data && (
        <Button variant="ghost" onClick={onClose}>
          Cancelar
        </Button>
      )}
    </div>
  );
}

function RequestRow({ companyId, item }: { companyId: string; item: NumberRequest }) {
  const client = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const done = () => client.invalidateQueries({ queryKey: ["voice-numbers", companyId] });
  const cancel = useMutation({
    mutationFn: () => voiceNumbersApi.cancel(companyId, item.id),
    onSuccess: done,
  });
  const release = useMutation({
    mutationFn: () => voiceNumbersApi.release(companyId, item.id),
    onSuccess: async () => {
      setConfirming(false);
      await done();
    },
  });
  const st = STATUS[item.status];
  const where = [item.locality, item.region].filter(Boolean).join(" · ");
  return (
    <li className="space-y-2 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
            <span className="tabular-nums">{item.phone_number}</span>
            <Badge tone={st.tone}>{st.label}</Badge>
          </p>
          <p className="text-xs text-muted-foreground">
            {kindLabel(item.number_type)}
            {where ? ` · ${where}` : ""}
            {` · ${formatMoneyCents(item.monthly_price_cents)}/mês`}
            {` · pedido em ${formatDate(item.requested_at)}`}
            {item.decided_at ? ` · decidido em ${formatDate(item.decided_at)}` : ""}
          </p>
          {item.note && <p className="text-xs text-muted-foreground">“{item.note}”</p>}
          {item.error && <p className="text-xs text-destructive">{item.error}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {item.status === "pending" && (
            <Button variant="outline" loading={cancel.isPending} onClick={() => cancel.mutate()}>
              Retirar pedido
            </Button>
          )}
          {item.status === "purchased" && !confirming && (
            <Button
              variant="outline"
              onClick={() => {
                release.reset();
                setConfirming(true);
              }}
            >
              Liberar número
            </Button>
          )}
        </div>
      </div>
      {confirming && (
        <div className="space-y-2 rounded-xl border border-destructive/30 p-3 text-sm">
          <p>
            O número volta para a Twilio e sai da cobrança do cliente. As ligações por ele param na
            hora e não dá para recuperar o mesmo número depois.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="destructive"
              loading={release.isPending}
              onClick={() => release.mutate()}
            >
              Confirmar liberação
            </Button>
            <Button
              variant="ghost"
              disabled={release.isPending}
              onClick={() => setConfirming(false)}
            >
              Cancelar
            </Button>
          </div>
        </div>
      )}
      {(cancel.error ?? release.error) && (
        <ErrorText>{(cancel.error ?? release.error)?.message}</ErrorText>
      )}
    </li>
  );
}

export function VoiceNumbersPanel({ companyId }: { companyId: string }) {
  const [ordering, setOrdering] = useState(false);
  const query = useQuery({
    queryKey: ["voice-numbers", companyId],
    queryFn: () => voiceNumbersApi.list(companyId),
  });
  if (query.isPending) return <p className="text-sm text-muted-foreground">Carregando…</p>;
  if (query.isError) return <ErrorText>{query.error.message}</ErrorText>;
  const { data: items, billing } = query.data;
  return (
    <div className="space-y-3">
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nenhum número pedido para este cliente ainda.
        </p>
      ) : (
        <ul className="divide-y">
          {items.map((item) => (
            <RequestRow key={item.id} companyId={companyId} item={item} />
          ))}
        </ul>
      )}
      {ordering ? (
        <RequestForm companyId={companyId} billing={billing} onClose={() => setOrdering(false)} />
      ) : (
        <Button variant="outline" onClick={() => setOrdering(true)}>
          <PhoneCall aria-hidden="true" />
          Pedir número
        </Button>
      )}
      <p className="text-xs text-muted-foreground">
        O número só é comprado quando o dono ou um gestor do cliente aprovar na Telefonia; eles
        recebem e-mail e notificação. {billing === "partner" ? BILLING_NOTE.partner : ""}
      </p>
    </div>
  );
}
