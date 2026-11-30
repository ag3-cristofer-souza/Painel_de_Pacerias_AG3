import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Gift } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { partnersApi } from "@/api/partners";
import { workspaceConfigApi, type CourtesyItem, type PageAccess } from "@/api/workspaceConfig";
import { COMPANY_ROLE_LABELS, label } from "@/lib/labels";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { ErrorText } from "@/ui/feedback";
import { Field } from "@/ui/field";
import { PageHeader } from "@/ui/page";
import { ChannelsTab } from "./CanaisTab";

/** Páginas que o operador nunca recebe (a mesma regra do servidor). */
const OPERATOR_FORBIDDEN = new Set(["settings", "users", "groups"]);
const KIND_TITLES = { screen: "Telas", feature: "Recursos", limit: "Limites" } as const;
type Tab = "cortesias" | "permissoes" | "canais";

const showValue = (item: CourtesyItem, value: CourtesyItem["effective"]) =>
  item.kind === "limit" ? (value === null ? "sem limite" : String(value)) : value ? "sim" : "não";

/** Conceder ou ajustar uma cortesia: o motivo é obrigatório (vai para o histórico da empresa). */
function CourtesyEditor({
  companyId,
  item,
  onDone,
}: {
  companyId: string;
  item: CourtesyItem;
  onDone: () => void;
}) {
  const client = useQueryClient();
  const [reason, setReason] = useState("");
  const [limit, setLimit] = useState(
    item.kind === "limit" && typeof item.effective === "number" ? String(item.effective) : ""
  );
  const mutation = useMutation({
    mutationFn: () =>
      workspaceConfigApi.setCourtesy(companyId, item.key, {
        value: item.kind === "limit" ? (limit.trim() === "" ? null : Number(limit)) : true,
        reason: reason.trim(),
      }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["courtesies", companyId] });
      onDone();
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    mutation.mutate();
  };
  return (
    <form
      onSubmit={submit}
      className="mt-2 space-y-3 rounded-xl border p-3"
      aria-label={`Cortesia: ${item.label}`}
    >
      {item.kind === "limit" && (
        <Field
          label="Novo limite (vazio = sem limite)"
          type="number"
          min={0}
          value={limit}
          onChange={(e) => setLimit(e.target.value)}
        />
      )}
      <Field
        label="Motivo"
        value={reason}
        maxLength={500}
        onChange={(e) => setReason(e.target.value)}
        required
      />
      <ErrorText>{mutation.error?.message}</ErrorText>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={mutation.isPending} disabled={!reason.trim()}>
          {item.kind === "limit" ? "Salvar limite" : "Liberar"}
        </Button>
        <Button variant="ghost" onClick={onDone} disabled={mutation.isPending}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

function CourtesyRow({ companyId, item }: { companyId: string; item: CourtesyItem }) {
  const client = useQueryClient();
  const [editing, setEditing] = useState(false);
  const remove = useMutation({
    mutationFn: () => workspaceConfigApi.removeCourtesy(companyId, item.key),
    onSuccess: () => client.invalidateQueries({ queryKey: ["courtesies", companyId] }),
  });
  const granted = item.override !== undefined;
  return (
    <li className="py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
            {item.label}
            {granted && (
              <Badge tone="success">
                <Gift className="size-3" aria-hidden="true" /> Cortesia
              </Badge>
            )}
          </p>
          <p className="text-xs text-muted-foreground">
            No plano: {showValue(item, item.in_plan)} · Agora: {showValue(item, item.effective)}
            {granted && item.override?.reason ? ` · ${item.override.reason}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {granted ? (
            <Button variant="outline" loading={remove.isPending} onClick={() => remove.mutate()}>
              {item.kind === "limit" ? "Voltar ao plano" : "Retirar cortesia"}
            </Button>
          ) : (
            (item.kind === "limit" || !item.effective) &&
            !editing && (
              <Button variant="outline" onClick={() => setEditing(true)}>
                {item.kind === "limit" ? "Ajustar limite" : "Liberar como cortesia"}
              </Button>
            )
          )}
        </div>
      </div>
      {remove.error && <ErrorText>{remove.error.message}</ErrorText>}
      {editing && (
        <CourtesyEditor companyId={companyId} item={item} onDone={() => setEditing(false)} />
      )}
    </li>
  );
}

function CourtesiesTab({ companyId }: { companyId: string }) {
  const query = useQuery({
    queryKey: ["courtesies", companyId],
    queryFn: () => workspaceConfigApi.courtesies(companyId),
  });
  if (query.isPending) return <p className="text-sm text-muted-foreground">Carregando…</p>;
  if (query.isError) return <ErrorText>{query.error.message}</ErrorText>;
  const groups = (["screen", "feature", "limit"] as const).map((kind) => ({
    kind,
    items: query.data.items.filter((i) => i.kind === kind),
  }));
  return (
    <div className="space-y-6">
      <p className="text-sm text-muted-foreground">
        Plano {query.data.plan_name}. A cortesia libera a funcionalidade para este cliente; o
        consumo (IA, voz, mensagens) continua cobrado dele. Preço não se altera por aqui.
      </p>
      {groups.map((g) => (
        <section key={g.kind} className="surface p-5">
          <h2 className="mb-2 font-semibold">{KIND_TITLES[g.kind]}</h2>
          <ul className="divide-y">
            {g.items.map((item) => (
              <CourtesyRow key={item.key} companyId={companyId} item={item} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

const DEFAULT_TARGET = "__default__";

function PermissionsTab({ companyId }: { companyId: string }) {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["pages", companyId],
    queryFn: () => workspaceConfigApi.pages(companyId),
  });
  const [target, setTarget] = useState(DEFAULT_TARGET);
  const [draft, setDraft] = useState<PageAccess>({});
  const person = query.data?.users.find((u) => u.user_id === target);
  const operator = person?.role === "operator";
  const saved = useMemo<PageAccess>(
    () => (target === DEFAULT_TARGET ? query.data?.default_manager : person?.page_access) ?? {},
    [target, query.data, person]
  );
  useEffect(() => setDraft(saved), [saved]);
  const mutation = useMutation({
    mutationFn: () =>
      target === DEFAULT_TARGET
        ? workspaceConfigApi.setDefaultPages(companyId, draft)
        : workspaceConfigApi.setUserPages(companyId, target, draft),
    onSuccess: () => client.invalidateQueries({ queryKey: ["pages", companyId] }),
  });

  if (query.isPending) return <p className="text-sm text-muted-foreground">Carregando…</p>;
  if (query.isError) return <ErrorText>{query.error.message}</ErrorText>;
  return (
    <section className="surface space-y-4 p-5">
      <p className="text-sm text-muted-foreground">
        O que cada pessoa pode ver dentro do que o plano e as cortesias liberam. O padrão do gestor
        é o que um gestor novo ganha. O operador nunca recebe Configurações, Usuários e Grupos.
      </p>
      <div className="space-y-1.5">
        <label htmlFor="pessoa-paginas" className="block text-sm font-medium">
          Pessoa
        </label>
        <select
          id="pessoa-paginas"
          value={target}
          onChange={(e) => {
            mutation.reset();
            setTarget(e.target.value);
          }}
          className="min-h-11 w-full max-w-md rounded-xl border border-input bg-background px-3 text-sm"
        >
          <option value={DEFAULT_TARGET}>Padrão do gestor</option>
          {query.data.users.map((u) => (
            <option key={u.user_id} value={u.user_id}>
              {(u.full_name || u.email) ?? u.user_id} · {label(COMPANY_ROLE_LABELS, u.role)}
              {u.is_owner ? " · dono" : ""}
            </option>
          ))}
        </select>
      </div>
      <fieldset className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <legend className="sr-only">Páginas</legend>
        {query.data.catalog.map((p) => {
          const locked = operator && OPERATOR_FORBIDDEN.has(p.key);
          return (
            <label key={p.key} className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={!locked && draft[p.key] === true}
                disabled={locked}
                onChange={(e) => setDraft({ ...draft, [p.key]: e.target.checked })}
              />
              {p.label}
            </label>
          );
        })}
      </fieldset>
      <ErrorText>{mutation.error?.message}</ErrorText>
      {mutation.isSuccess && <p className="text-sm text-muted-foreground">Páginas salvas.</p>}
      <Button loading={mutation.isPending} onClick={() => mutation.mutate()}>
        Salvar páginas
      </Button>
    </section>
  );
}

/**
 * Configuração do workspace do cliente (plano de papéis, ondas 3a e 3b): cortesias, páginas de cada pessoa e canais. Quem pode: dono
 * ou admin do parceiro; equipe AG3 nos clientes diretos (o servidor confere).
 */
export function ConfiguracaoPage() {
  const { id = "" } = useParams();
  const [tab, setTab] = useState<Tab>("cortesias");
  const company = useQuery({ queryKey: ["company", id], queryFn: () => partnersApi.company(id) });
  const tabs: { key: Tab; label: string }[] = [
    { key: "cortesias", label: "Telas e cortesias" },
    { key: "permissoes", label: "Permissões" },
    { key: "canais", label: "Canais" },
  ];
  return (
    <>
      <Link
        to={`/clientes/${encodeURIComponent(id)}`}
        className="mb-4 inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {company.data?.name ?? "Cliente"}
      </Link>
      <PageHeader title="Configuração do workspace">
        O que este cliente pode usar além do plano, o que cada pessoa dele vê e os canais.
      </PageHeader>
      <div role="tablist" className="mb-4 flex flex-wrap gap-2">
        {tabs.map((t) => (
          <Button
            key={t.key}
            role="tab"
            aria-selected={tab === t.key}
            variant={tab === t.key ? "default" : "outline"}
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </Button>
        ))}
      </div>
      {tab === "cortesias" && <CourtesiesTab companyId={id} />}
      {tab === "permissoes" && <PermissionsTab companyId={id} />}
      {tab === "canais" && <ChannelsTab companyId={id} />}
    </>
  );
}
