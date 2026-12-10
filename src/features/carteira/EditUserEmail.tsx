import { useMutation } from "@tanstack/react-query";
import { Mail } from "lucide-react";
import { useState, type FormEvent } from "react";
import { partnersApi, type CompanyUser, type EmailChange } from "@/api/partners";
import { Button } from "@/ui/button";
import { ErrorText } from "@/ui/feedback";
import { Field } from "@/ui/field";

/** Texto de confirmação lido do valor GRAVADO pelo servidor (não do que foi digitado). */
function emailChangeText(change: EmailChange | undefined, fallback: string): string {
  if (!change) return `E-mail alterado para ${fallback}.`;
  if (!change.changed) return `O e-mail já era ${change.email}.`;
  return change.invite_resent
    ? `E-mail alterado para ${change.email}. O convite foi reenviado para o novo e-mail.`
    : `E-mail alterado para ${change.email}. Avisamos o e-mail antigo e o novo.`;
}

/**
 * Corrigir e-mail digitado errado (plano de inativação do backend, onda 2): quem nunca entrou recebe o convite de novo
 * no e-mail novo e o link antigo deixa de valer; quem já entrou recebe o aviso no antigo e no novo.
 */
export function EditUserEmail({
  companyId,
  user,
  onDone,
  onCancel,
}: {
  companyId: string;
  user: CompanyUser;
  onDone: (mensagem: string) => void;
  onCancel: () => void;
}) {
  const [email, setEmail] = useState(user.email);
  const mutation = useMutation({
    mutationFn: () => partnersApi.changeCompanyUserEmail(companyId, user.id, email.trim()),
    onSuccess: (res) => onDone(emailChangeText(res.email_change, res.data.email)),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    mutation.mutate();
  };
  const igual = email.trim().toLowerCase() === user.email.toLowerCase();
  return (
    <form
      onSubmit={submit}
      className="mt-2 space-y-3 rounded-xl border border-primary/20 bg-primary/[0.02] p-4"
      aria-label={`Corrigir e-mail de ${user.full_name || user.email}`}
    >
      <Field
        label="E-mail de acesso"
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        leading={<Mail />}
        required
      />
      <p className="text-xs text-muted-foreground">
        {user.pending_invite
          ? "Como a pessoa ainda não entrou, o convite é reenviado para o e-mail novo e o link antigo deixa de valer."
          : "A pessoa passa a entrar com o e-mail novo, e o código de acesso chega nele. Avisamos o e-mail antigo e o novo."}
      </p>
      <ErrorText>{mutation.error?.message}</ErrorText>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={mutation.isPending} disabled={!email.trim() || igual}>
          Salvar e-mail
        </Button>
        <Button variant="ghost" onClick={onCancel} disabled={mutation.isPending}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
