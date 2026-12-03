import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Mail, UserPlus } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  STAFF_LEVELS,
  STAFF_LEVEL_HELP,
  staffTeamApi,
  type StaffLevel,
  type StaffMember,
} from "@/api/staffTeam";
import { usePanel } from "@/features/auth/AuthProvider";
import { ResendInvite } from "@/features/convite/ResendInvite";
import { formatDate } from "@/lib/format";
import { SUPPORT_LEVEL_LABELS } from "@/lib/roles";
import { cn } from "@/lib/utils";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { ErrorText } from "@/ui/feedback";
import { Field } from "@/ui/field";
import { PageHeader } from "@/ui/page";

/**
 * Equipe AG3 (adendo nj): o admin global inclui pessoas (conta existente entra direto; e-mail novo recebe convite), muda o
 * nível, desativa e reenvia o convite. Mostra também os papéis que cada pessoa tem DENTRO de clientes: conta da AG3
 * misturada no workspace do cliente é candidata a "dono" dele na migração dos admins.
 */
const STAFF_KEY = ["staff-team"];
const ROLE_LABELS: Record<string, string> = {
  admin: "admin",
  manager: "gestor",
  operator: "operador",
};

function LevelPicker({
  value,
  onChange,
}: {
  value: StaffLevel;
  onChange: (l: StaffLevel) => void;
}) {
  return (
    <fieldset className="grid gap-2 sm:grid-cols-2">
      <legend className="mb-1.5 text-sm font-medium">Nível</legend>
      {STAFF_LEVELS.map((level) => (
        <label
          key={level}
          className={cn(
            "flex cursor-pointer flex-col gap-0.5 rounded-xl border p-3 text-sm",
            value === level && "border-primary bg-secondary/60"
          )}
        >
          <input
            type="radio"
            name="level"
            value={level}
            checked={value === level}
            onChange={() => onChange(level)}
            className="sr-only"
          />
          <span className="font-medium">{SUPPORT_LEVEL_LABELS[level]}</span>
          <span className="text-muted-foreground">{STAFF_LEVEL_HELP[level]}</span>
        </label>
      ))}
    </fieldset>
  );
}

function AddForm({ onClose }: { onClose: () => void }) {
  const client = useQueryClient();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [level, setLevel] = useState<StaffLevel>("n1");
  const mutation = useMutation({
    mutationFn: () => staffTeamApi.add({ email, full_name: name, level }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: STAFF_KEY });
      onClose();
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    mutation.mutate();
  };
  return (
    <form
      onSubmit={submit}
      className="surface space-y-4 p-5"
      aria-label="Incluir pessoa na equipe AG3"
    >
      <h2 className="font-semibold">Incluir pessoa</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          label="E-mail"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          leading={<Mail />}
          required
        />
        <Field
          label="Nome (só para quem ainda não tem conta)"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <LevelPicker value={level} onChange={setLevel} />
      <p className="text-xs text-muted-foreground">
        E-mail que já tem conta no sistema entra na equipe na hora, sem convite. E-mail novo recebe
        um convite para definir a senha. No painel, a entrada é sempre com código por e-mail.
      </p>
      <ErrorText>{mutation.error?.message}</ErrorText>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={mutation.isPending} disabled={!email.trim()}>
          Incluir
        </Button>
        <Button variant="ghost" onClick={onClose} disabled={mutation.isPending}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

function StaffRow({ member, isSelf }: { member: StaffMember; isSelf: boolean }) {
  const client = useQueryClient();
  const done = () => client.invalidateQueries({ queryKey: STAFF_KEY });
  const update = useMutation({
    mutationFn: (change: { level?: StaffLevel; is_active?: boolean }) =>
      staffTeamApi.update(member.user_id, change),
    onSuccess: done,
  });
  const levelLabel = SUPPORT_LEVEL_LABELS[member.level] ?? member.level;

  return (
    <li className="space-y-2 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
            {member.full_name}
            {isSelf && <span className="text-xs text-muted-foreground">(você)</span>}
            {member.is_global_admin && <Badge tone="success">Admin global</Badge>}
            {!member.is_active && <Badge>Desativado</Badge>}
            {member.is_active && member.pending_invite && (
              <Badge tone="warning">Ainda não entrou</Badge>
            )}
          </p>
          <p className="truncate text-xs text-muted-foreground">
            {member.email}
            {member.last_login ? ` · último acesso em ${formatDate(member.last_login)}` : ""}
          </p>
        </div>
        {isSelf ? (
          <span className="text-sm text-muted-foreground">{levelLabel}</span>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor={`level-${member.user_id}`}>
              Nível de {member.full_name}
            </label>
            <select
              id={`level-${member.user_id}`}
              value={member.level}
              disabled={update.isPending}
              onChange={(e) => update.mutate({ level: e.target.value as StaffLevel })}
              className="min-h-11 rounded-xl border border-input bg-background px-3 text-sm"
            >
              {STAFF_LEVELS.map((l) => (
                <option key={l} value={l}>
                  {SUPPORT_LEVEL_LABELS[l]}
                </option>
              ))}
            </select>
            <Button
              variant="outline"
              disabled={update.isPending}
              onClick={() => update.mutate({ is_active: !member.is_active })}
            >
              {member.is_active ? "Desativar" : "Reativar"}
            </Button>
          </div>
        )}
      </div>
      {member.workspaces.length > 0 && (
        <div className="rounded-xl border border-warning/30 bg-warning/5 p-3 text-xs">
          <p className="font-medium">Também está dentro de clientes:</p>
          <ul className="mt-1 flex flex-wrap gap-1.5">
            {member.workspaces.map((w) => (
              <li key={w.company_id} className="rounded-lg bg-background px-2 py-1">
                {w.company_name} · {ROLE_LABELS[w.role] ?? w.role}
              </li>
            ))}
          </ul>
        </div>
      )}
      {!isSelf && member.is_active && member.pending_invite && (
        <ResendInvite email={member.email} send={() => staffTeamApi.resendInvite(member.user_id)} />
      )}
      <ErrorText>{update.error?.message}</ErrorText>
    </li>
  );
}

export function EquipeAG3Page() {
  const panel = usePanel();
  const [adding, setAdding] = useState(false);
  const query = useQuery({ queryKey: STAFF_KEY, queryFn: staffTeamApi.list });

  return (
    <>
      <PageHeader title="Equipe AG3">
        Quem da AG3 usa este painel e em que nível. Desativar tira o acesso ao painel na hora; a
        pessoa continua na lista e pode ser reativada.
      </PageHeader>

      <div className="space-y-4">
        {adding ? (
          <AddForm onClose={() => setAdding(false)} />
        ) : (
          <Button onClick={() => setAdding(true)}>
            <UserPlus aria-hidden="true" />
            Incluir pessoa
          </Button>
        )}

        <section className="surface p-5" aria-label="Pessoas da equipe AG3">
          {query.isPending ? (
            <div className="flex justify-center p-6" role="status">
              <Loader2 className="size-5 animate-spin text-primary" aria-hidden="true" />
              <span className="sr-only">Carregando equipe</span>
            </div>
          ) : query.isError ? (
            <ErrorText>{query.error.message}</ErrorText>
          ) : (
            <ul className="divide-y">
              {query.data.map((m) => (
                <StaffRow key={m.user_id} member={m} isSelf={m.user_id === panel.user.id} />
              ))}
            </ul>
          )}
        </section>

        <details className="surface p-5 text-sm">
          <summary className="cursor-pointer font-medium">O que cada nível pode fazer</summary>
          <dl className="mt-3 space-y-2">
            {STAFF_LEVELS.map((l) => (
              <div key={l}>
                <dt className="font-medium">{SUPPORT_LEVEL_LABELS[l]}</dt>
                <dd className="text-muted-foreground">{STAFF_LEVEL_HELP[l]}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-muted-foreground">
            O admin global (superusuário) tem, além do nível, o que é só dele: criar cliente direto,
            os custos de todos e esta tela. Quem é admin global se define no Django Admin.
          </p>
        </details>
      </div>
    </>
  );
}
