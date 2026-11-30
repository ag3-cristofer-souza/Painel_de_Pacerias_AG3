import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Building2, CheckCircle2, Layers, Mail, Receipt, UserRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { workspaceApi, type PortfolioCompany, type WorkspaceInput } from "@/api/partners";
import { FirstInvoiceCard } from "@/features/asaas/FirstInvoiceCard";
import { PAYMENT_METHODS } from "@/lib/labels";
import { useAuth, usePanel } from "@/features/auth/AuthProvider";
import { formatInt } from "@/lib/format";
import { Button } from "@/ui/button";
import { ErrorText } from "@/ui/feedback";
import { Field } from "@/ui/field";
import { PageHeader } from "@/ui/page";

const EMPTY: WorkspaceInput = { name: "", cnpj: "", admin_name: "", admin_email: "" };

function Created({
  company,
  email,
  onAnother,
}: {
  company: PortfolioCompany;
  email: string;
  onAnother: () => void;
}) {
  return (
    <div className="surface max-w-2xl space-y-4 p-6" role="status">
      <div className="flex items-center gap-3">
        <CheckCircle2 className="size-6 text-success" aria-hidden="true" />
        <h2 className="text-lg font-semibold">Workspace {company.name} criado</h2>
      </div>
      {company.first_invoice ? (
        <>
          <p className="text-sm">
            {company.first_invoice.sent_to
              ? `Enviamos o link da primeira fatura para ${company.first_invoice.sent_to}. `
              : ""}
            O acesso libera quando o pagamento for confirmado, e só então vai o convite para{" "}
            <strong>{email}</strong> criar a senha.
          </p>
          <FirstInvoiceCard companyId={company.id} initial={company.first_invoice} />
        </>
      ) : (
        <p className="text-sm">
          Enviamos o convite para <strong>{email}</strong>. A pessoa define a senha pelo link do
          e-mail, que vale por 7 dias, e entra como administradora do cliente. Depois ela convida o
          restante da equipe pelo painel.
        </p>
      )}
      <p className="text-sm text-muted-foreground">
        A empresa já nasce com o funil, a caixa de entrada e as permissões padrão. Falta conectar o
        canal de WhatsApp, o que o administrador faz no painel do cliente.
      </p>
      <div className="flex flex-wrap gap-2">
        <Link
          to={`/clientes/${company.id}`}
          className="inline-flex min-h-11 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
        >
          Abrir o cliente
        </Link>
        <Button variant="outline" onClick={onAnother}>
          Criar outro
        </Button>
      </div>
    </div>
  );
}

export function NovoWorkspacePage() {
  const panel = usePanel();
  const { retry: refreshPanel } = useAuth();
  const client = useQueryClient();
  const [form, setForm] = useState<WorkspaceInput>(EMPTY);
  const [created, setCreated] = useState<{ company: PortfolioCompany; email: string } | null>(null);

  const partner = panel.partner;
  const direto = panel.kind === "ag3"; // admin global da AG3: cliente direto, sem parceiro (adendo kh)
  const plans = panel.allowed_plans ?? [];
  const plan = form.plan_key ?? plans[0]?.key;
  const max = partner?.max_workspaces;
  const used = partner?.workspaces_used ?? 0;
  const full = max !== undefined && used >= max;

  // Cliente direto com cobrança automática (adendo mm): nasce aguardando a primeira fatura, com os dados do Asaas.
  const billing = panel.new_client_billing;
  const charged = direto && !!billing?.automatic && !form.manual_billing;
  const planPriced = plans.find((p) => p.key === plan)?.priced !== false;

  const mutation = useMutation({
    mutationFn: () => workspaceApi.create(plan ? { ...form, plan_key: plan } : form),
    onSuccess: async (company) => {
      setCreated({ company, email: form.admin_email.trim().toLowerCase() });
      setForm(EMPTY);
      refreshPanel(); // o contador "X de Y do contrato" vem do /partners/me
      await client.invalidateQueries({ queryKey: ["portfolio"] });
    },
  });

  const set = (key: keyof WorkspaceInput) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    mutation.mutate();
  };

  const ready =
    !!(form.name.trim() && form.admin_name.trim() && form.admin_email.trim()) &&
    (!charged ||
      (planPriced &&
        !!form.cnpj?.trim() &&
        !!form.phone?.trim() &&
        (!billing?.address_required ||
          !!(form.postal_code?.trim() && form.address_number?.trim()))));

  return (
    <>
      <PageHeader title="Novo workspace">
        {direto
          ? "Crie a empresa de um cliente direto da AG3, sem parceiro, e convide o primeiro administrador dela. Depois, pelo botão Entrar no workspace do cliente, você entra nele como administrador."
          : "Crie a empresa do seu cliente e convide o primeiro administrador dela. Os donos e administradores do seu parceiro entram nesse workspace como administradores, sem ocupar vaga do plano do cliente."}
      </PageHeader>

      {max !== undefined && (
        <p className="mb-4 text-sm text-muted-foreground">
          Clientes no contrato: {formatInt(used)} de {formatInt(max)}.
        </p>
      )}

      {created ? (
        <Created
          company={created.company}
          email={created.email}
          onAnother={() => {
            setCreated(null);
            mutation.reset();
          }}
        />
      ) : full ? (
        <div className="surface max-w-2xl p-6 text-sm">
          O contrato permite {formatInt(max ?? 0)} clientes, e todos já estão em uso. Para criar
          outro, fale com a AG3 para ampliar o limite.
        </div>
      ) : (
        <form
          onSubmit={submit}
          className="surface max-w-2xl space-y-5 p-6"
          aria-label="Novo workspace"
        >
          <fieldset className="space-y-3">
            <legend className="mb-1 flex items-center gap-2 text-sm font-semibold">
              <Building2 className="size-4" aria-hidden="true" />A empresa
            </legend>
            <Field
              label="Nome da empresa"
              value={form.name}
              onChange={set("name")}
              maxLength={200}
              required
            />
            <Field
              label={charged ? "CPF ou CNPJ" : "CNPJ (opcional)"}
              value={form.cnpj}
              onChange={set("cnpj")}
              maxLength={32}
              inputMode="numeric"
              required={charged}
            />
          </fieldset>
          {plans.length > 0 && (
            <fieldset className="space-y-2">
              <legend className="mb-1 flex items-center gap-2 text-sm font-semibold">
                <Layers className="size-4" aria-hidden="true" />O plano
              </legend>
              <div className="flex flex-wrap gap-2">
                {plans.map((option) => (
                  <label
                    key={option.key}
                    className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-4 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5 has-[:checked]:font-semibold"
                  >
                    <input
                      type="radio"
                      name="plano"
                      value={option.key}
                      checked={plan === option.key}
                      onChange={() => setForm((f) => ({ ...f, plan_key: option.key }))}
                      className="accent-primary"
                    />
                    {option.name}
                  </label>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                {direto
                  ? "O catálogo de planos. O plano decide as telas e os limites do cliente; a troca depois é pelo Django Admin ou pelo upgrade do próprio cliente."
                  : "Os planos que o seu contrato permite. O plano decide as telas e os limites do cliente, e dá para trocar depois na tela dele."}
              </p>
            </fieldset>
          )}
          {direto && (
            <fieldset className="space-y-2">
              <legend className="mb-1 flex items-center gap-2 text-sm font-semibold">
                <Receipt className="size-4" aria-hidden="true" />A cobrança
              </legend>
              <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 text-sm">
                <input
                  type="checkbox"
                  checked={form.manual_billing ?? false}
                  onChange={(e) => setForm((f) => ({ ...f, manual_billing: e.target.checked }))}
                  className="mt-0.5 size-5 accent-primary"
                />
                <span>
                  <span className="font-medium">Cobrança manual, como os clientes atuais</span>
                  <span className="block text-xs text-muted-foreground">
                    O sistema não gera assinatura, fatura nem nota fiscal para este cliente: a
                    equipe cobra e emite à mão. Dá para mudar depois em Cobrança no Asaas.
                  </span>
                </span>
              </label>
              {charged && (
                <div className="space-y-3 rounded-xl border p-4">
                  <p className="text-sm">
                    <span className="font-medium">Cobrança automática pelo Asaas.</span> O cliente
                    nasce aguardando o pagamento da primeira fatura: o link vai por e-mail para o
                    primeiro administrador, e o convite para criar a senha só sai quando o pagamento
                    for confirmado.
                  </p>
                  {!planPriced && (
                    <ErrorText>
                      Este plano é sob consulta, sem preço para a fatura: marque a cobrança manual
                      ou escolha outro plano.
                    </ErrorText>
                  )}
                  <Field
                    label="Telefone do cliente, com DDD"
                    value={form.phone ?? ""}
                    onChange={set("phone")}
                    maxLength={20}
                    inputMode="tel"
                    autoComplete="off"
                    required
                  />
                  <div className="space-y-1">
                    <p className="text-sm font-medium">Forma de pagamento</p>
                    <div className="flex flex-wrap gap-2">
                      {PAYMENT_METHODS.map((m) => (
                        <label
                          key={m.value}
                          className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-4 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5 has-[:checked]:font-semibold"
                        >
                          <input
                            type="radio"
                            name="forma"
                            value={m.value}
                            checked={(form.payment_method ?? "card") === m.value}
                            onChange={() => setForm((f) => ({ ...f, payment_method: m.value }))}
                            className="accent-primary"
                          />
                          {m.label}
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Field
                      label={billing?.address_required ? "CEP" : "CEP (opcional)"}
                      value={form.postal_code ?? ""}
                      onChange={set("postal_code")}
                      maxLength={10}
                      inputMode="numeric"
                      required={billing?.address_required}
                    />
                    <Field
                      label="Número"
                      value={form.address_number ?? ""}
                      onChange={set("address_number")}
                      maxLength={20}
                      required={billing?.address_required}
                    />
                    <Field
                      label="Complemento"
                      value={form.complement ?? ""}
                      onChange={set("complement")}
                      maxLength={100}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">O endereço vai na nota fiscal.</p>
                </div>
              )}
            </fieldset>
          )}
          <fieldset className="space-y-3">
            <legend className="mb-1 flex items-center gap-2 text-sm font-semibold">
              <UserRound className="size-4" aria-hidden="true" />O primeiro administrador
            </legend>
            <Field
              label="Nome"
              value={form.admin_name}
              onChange={set("admin_name")}
              maxLength={200}
              autoComplete="off"
              required
            />
            <Field
              label="E-mail"
              type="email"
              value={form.admin_email}
              onChange={set("admin_email")}
              maxLength={254}
              autoComplete="off"
              leading={<Mail />}
              required
            />
            <p className="text-xs text-muted-foreground">
              Precisa ser um e-mail que ainda não tem conta no sistema. Para usar uma conta que já
              existe, fale com a AG3.
            </p>
          </fieldset>
          <ErrorText>{mutation.error?.message}</ErrorText>
          <Button type="submit" loading={mutation.isPending} disabled={!ready}>
            {charged ? "Criar workspace e enviar a fatura" : "Criar workspace e enviar convite"}
          </Button>
        </form>
      )}
    </>
  );
}
