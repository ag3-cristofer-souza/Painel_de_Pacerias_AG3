import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Circle,
  CreditCard,
  FileText,
  Info,
  Layers,
  Mail,
  MapPin,
  Phone,
  Plus,
  Receipt,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { workspaceApi, type PortfolioCompany, type WorkspaceInput } from "@/api/partners";
import { FirstInvoiceCard } from "@/features/asaas/FirstInvoiceCard";
import { useAuth, usePanel } from "@/features/auth/AuthProvider";
import { formatInt } from "@/lib/format";
import { PAYMENT_METHODS } from "@/lib/labels";
import { cn } from "@/lib/utils";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { ErrorText } from "@/ui/feedback";
import { Field } from "@/ui/field";
import { PageHeader } from "@/ui/page";

const EMPTY: WorkspaceInput = { name: "", cnpj: "", admin_name: "", admin_email: "" };

function StepCard({
  step,
  icon: Icon,
  title,
  subtitle,
  children,
}: {
  step: number;
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="surface space-y-4 border border-border/60 p-5">
      <legend className="sr-only">{title}</legend>
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"
        >
          <Icon className="size-4" />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex size-5 items-center justify-center rounded-full bg-muted text-[11px] font-semibold tabular-nums text-muted-foreground">
              {step}
            </span>
            <span className="text-sm font-semibold text-foreground">{title}</span>
          </div>
          {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
        </div>
      </div>
      {children}
    </fieldset>
  );
}

function Created({
  company,
  email,
  onAnother,
}: {
  company: PortfolioCompany;
  email: string;
  onAnother: () => void;
}) {
  const hasInvoice = Boolean(company.first_invoice);
  return (
    <div className="surface max-w-2xl space-y-5 border border-success/30 p-6" role="status">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-success/15 text-success"
          >
            <CheckCircle2 className="size-5" />
          </span>
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              Workspace {company.name} criado
            </h2>
            <p className="text-xs text-muted-foreground">Pronto para os próximos passos</p>
          </div>
        </div>
        <Badge tone={hasInvoice ? "warning" : "success"} dot>
          {hasInvoice ? "Aguardando pagamento" : "Convite enviado"}
        </Badge>
      </div>

      {company.first_invoice ? (
        <>
          <p className="text-sm leading-relaxed text-foreground">
            {company.first_invoice.sent_to
              ? `Enviamos o link da primeira fatura para ${company.first_invoice.sent_to}. `
              : ""}
            O acesso libera quando o pagamento for confirmado, e só então vai o convite para{" "}
            <strong>{email}</strong> criar a senha.
          </p>
          <FirstInvoiceCard companyId={company.id} initial={company.first_invoice} />
        </>
      ) : (
        <p className="text-sm leading-relaxed text-foreground">
          Enviamos o convite para <strong>{email}</strong>. A pessoa define a senha pelo link do
          e-mail, que vale por 7 dias, e entra como administradora do cliente. Depois ela convida o
          restante da equipe pelo painel.
        </p>
      )}

      <div className="flex items-start gap-2.5 rounded-xl bg-muted/50 p-3.5 text-xs leading-relaxed text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        <p>
          A empresa já nasce com o funil, a caixa de entrada e as permissões padrão. Falta conectar
          o canal de WhatsApp, o que o administrador faz no painel do cliente.
        </p>
      </div>

      <div className="flex flex-wrap gap-2.5 pt-1">
        <Link
          to={`/clientes/${company.id}`}
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
        >
          Abrir o cliente
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
        <Button variant="outline" onClick={onAnother}>
          <Plus aria-hidden="true" />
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
  const selectedPlan = plans.find((p) => p.key === plan);
  const max = partner?.max_workspaces;
  const used = partner?.workspaces_used ?? 0;
  const full = max !== undefined && used >= max;

  // Cliente direto com cobrança automática (adendo mm): nasce aguardando a primeira fatura, com os dados do Asaas.
  const billing = panel.new_client_billing;
  const charged = direto && !!billing?.automatic && !form.manual_billing;
  const planPriced = selectedPlan?.priced !== false;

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

  const hasName = !!form.name.trim();
  const hasCnpj = !!form.cnpj?.trim();
  const hasPhone = !!form.phone?.trim();
  const hasAddress = !!(form.postal_code?.trim() && form.address_number?.trim());
  const hasAdmin = !!(form.admin_name.trim() && form.admin_email.trim());

  const ready =
    hasName &&
    hasAdmin &&
    (!charged || (planPriced && hasCnpj && hasPhone && (!billing?.address_required || hasAddress)));

  const capacityPct =
    max !== undefined ? (max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 100) : 0;
  const capacityColor =
    capacityPct >= 100 ? "bg-destructive" : capacityPct >= 85 ? "bg-warning" : "bg-primary";
  const remaining = max !== undefined ? Math.max(0, max - used) : 0;

  const selectedMethodLabel =
    PAYMENT_METHODS.find((m) => m.value === (form.payment_method ?? "card"))?.label ?? "Cartão";

  const planStep = 2;
  const billingStep = plans.length > 0 ? 3 : 2;
  const adminStep = 1 + (plans.length > 0 ? 1 : 0) + (direto ? 1 : 0) + 1;

  const checklist: { label: string; ok: boolean }[] = [
    { label: "Nome da empresa", ok: hasName },
    ...(charged
      ? [
          { label: "Plano com preço definido", ok: planPriced },
          { label: "CPF ou CNPJ", ok: hasCnpj },
          { label: "Telefone com DDD", ok: hasPhone },
          ...(billing?.address_required ? [{ label: "CEP e número", ok: hasAddress }] : []),
        ]
      : []),
    { label: "Nome e e-mail do administrador", ok: hasAdmin },
  ];

  return (
    <>
      <PageHeader title="Novo workspace">
        {direto
          ? "Crie a empresa de um cliente direto da AG3, sem parceiro, e convide o primeiro administrador dela. Depois, pelo botão Entrar no workspace do cliente, você entra nele como administrador."
          : "Crie a empresa do seu cliente e convide o primeiro administrador dela. Os donos e administradores do seu parceiro entram nesse workspace como administradores, sem ocupar vaga do plano do cliente."}
      </PageHeader>

      {max !== undefined && (
        <div className="surface mb-5 flex flex-wrap items-center justify-between gap-3 border border-border/60 px-4 py-3">
          <p className="text-sm font-medium text-foreground">
            Clientes no contrato: {formatInt(used)} de {formatInt(max)}.
          </p>
          <div className="flex items-center gap-3">
            <div className="h-1.5 w-32 overflow-hidden rounded-full bg-muted">
              <div
                className={cn("h-full rounded-full transition-all", capacityColor)}
                style={{ width: `${capacityPct}%` }}
              />
            </div>
            <Badge
              tone={remaining === 0 ? "danger" : capacityPct >= 85 ? "warning" : "neutral"}
              dot
            >
              {remaining === 0
                ? "Limite atingido"
                : `${formatInt(remaining)} ${remaining === 1 ? "disponível" : "disponíveis"}`}
            </Badge>
          </div>
        </div>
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
        <div className="surface max-w-2xl space-y-4 border border-warning/40 bg-warning/[0.04] p-6">
          <div className="flex items-start gap-3">
            <span
              aria-hidden="true"
              className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-warning/15 text-warning"
            >
              <AlertTriangle className="size-5" />
            </span>
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-foreground">
                Limite de clientes atingido
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                O contrato permite {formatInt(max ?? 0)} clientes, e todos já estão em uso. Para
                criar outro, fale com a AG3 para ampliar o limite.
              </p>
            </div>
          </div>
          <Link
            to="/"
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-input bg-card px-4 text-sm font-semibold text-foreground transition-colors hover:bg-muted/60"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Voltar para a carteira
          </Link>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
          <form onSubmit={submit} className="space-y-4" aria-label="Novo workspace">
            <StepCard
              step={1}
              icon={Building2}
              title="A empresa"
              subtitle="Identificação básica do novo workspace."
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Nome da empresa"
                  value={form.name}
                  onChange={set("name")}
                  maxLength={200}
                  leading={<Building2 />}
                  placeholder="Ex.: Loja Azul Ltda"
                  required
                />
                <Field
                  label={charged ? "CPF ou CNPJ" : "CNPJ (opcional)"}
                  value={form.cnpj}
                  onChange={set("cnpj")}
                  maxLength={32}
                  inputMode="numeric"
                  leading={<FileText />}
                  placeholder={charged ? "00.000.000/0001-00" : "Opcional"}
                  required={charged}
                />
              </div>
            </StepCard>

            {plans.length > 0 && (
              <StepCard
                step={planStep}
                icon={Layers}
                title="O plano"
                subtitle="Define os recursos e limites disponíveis para o cliente."
              >
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {plans.map((option) => (
                    <label
                      key={option.key}
                      className="flex min-h-12 cursor-pointer items-center gap-2.5 rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm transition-all hover:border-primary/40 has-[:checked]:border-primary has-[:checked]:bg-primary/5 has-[:checked]:font-semibold has-[:checked]:ring-1 has-[:checked]:ring-primary"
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
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {direto
                    ? "O catálogo de planos. O plano decide as telas e os limites do cliente; a troca depois é pelo Django Admin ou pelo upgrade do próprio cliente."
                    : "Os planos que o seu contrato permite. O plano decide as telas e os limites do cliente, e dá para trocar depois na tela dele."}
                </p>
              </StepCard>
            )}

            {direto && (
              <StepCard
                step={billingStep}
                icon={Receipt}
                title="A cobrança"
                subtitle="Defina se a fatura inicial será automática pelo Asaas ou manual."
              >
                <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-input bg-background px-4 py-3 text-sm transition-colors hover:border-primary/40 has-[:checked]:border-primary has-[:checked]:bg-primary/5">
                  <input
                    type="checkbox"
                    checked={form.manual_billing ?? false}
                    onChange={(e) => setForm((f) => ({ ...f, manual_billing: e.target.checked }))}
                    className="mt-0.5 size-5 accent-primary"
                  />
                  <span>
                    <span className="font-medium text-foreground">
                      Cobrança manual, como os clientes atuais
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                      O sistema não gera assinatura, fatura nem nota fiscal para este cliente: a
                      equipe cobra e emite à mão. Dá para mudar depois em Cobrança no Asaas.
                    </span>
                  </span>
                </label>

                {charged && (
                  <div className="space-y-4 rounded-xl border border-primary/20 bg-primary/[0.03] p-4">
                    <div className="flex items-start gap-2.5">
                      <CreditCard
                        className="mt-0.5 size-4 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <p className="text-sm leading-relaxed text-foreground">
                        <span className="font-semibold">Cobrança automática pelo Asaas.</span> O
                        cliente nasce aguardando o pagamento da primeira fatura: o link vai por
                        e-mail para o primeiro administrador, e o convite para criar a senha só sai
                        quando o pagamento for confirmado.
                      </p>
                    </div>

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
                      leading={<Phone />}
                      placeholder="(11) 99999-9999"
                      required
                    />

                    <div className="space-y-2">
                      <p className="text-sm font-medium text-foreground">Forma de pagamento</p>
                      <div className="flex flex-wrap gap-2">
                        {PAYMENT_METHODS.map((m) => (
                          <label
                            key={m.value}
                            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-input bg-background px-4 text-sm transition-all hover:border-primary/40 has-[:checked]:border-primary has-[:checked]:bg-primary/5 has-[:checked]:font-semibold has-[:checked]:ring-1 has-[:checked]:ring-primary"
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
                        leading={<MapPin />}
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
              </StepCard>
            )}

            <StepCard
              step={adminStep}
              icon={UserRound}
              title="O primeiro administrador"
              subtitle="Pessoa que receberá o convite inicial para configurar o acesso."
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Nome"
                  value={form.admin_name}
                  onChange={set("admin_name")}
                  maxLength={200}
                  autoComplete="off"
                  leading={<UserRound />}
                  placeholder="Nome completo"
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
                  placeholder="admin@empresa.com"
                  required
                />
              </div>
              <div className="flex items-start gap-2 rounded-xl bg-muted/50 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
                <Info className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
                <p>
                  Precisa ser um e-mail que ainda não tem conta no sistema. Para usar uma conta que
                  já existe, fale com a AG3.
                </p>
              </div>
            </StepCard>

            <ErrorText>{mutation.error?.message}</ErrorText>

            <div className="surface flex flex-wrap items-center justify-between gap-3 border border-border/60 p-4">
              <span
                className={cn(
                  "inline-flex items-center gap-2 text-xs font-medium",
                  ready ? "text-success" : "text-muted-foreground"
                )}
              >
                {ready ? (
                  <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
                ) : (
                  <Circle className="size-4 shrink-0" aria-hidden="true" />
                )}
                {ready ? "Tudo pronto para criar." : "Preencha os campos pendentes para continuar."}
              </span>
              <Button type="submit" loading={mutation.isPending} disabled={!ready}>
                {charged ? "Criar workspace e enviar a fatura" : "Criar workspace e enviar convite"}
              </Button>
            </div>
          </form>

          <aside className="space-y-4 lg:sticky lg:top-6">
            <section className="surface space-y-3 border border-border/60 p-4">
              <h2 className="text-sm font-semibold text-foreground">Resumo</h2>
              <dl className="space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-muted-foreground">Empresa</dt>
                  <dd className="text-right font-medium text-foreground">
                    {form.name.trim() || "Não informada"}
                  </dd>
                </div>
                {plans.length > 0 && (
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-muted-foreground">Plano</dt>
                    <dd className="text-right font-medium text-foreground">
                      {selectedPlan?.name ?? "—"}
                    </dd>
                  </div>
                )}
                {direto && (
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-muted-foreground">Cobrança</dt>
                    <dd className="text-right font-medium text-foreground">
                      {charged ? `Automática (${selectedMethodLabel})` : "Manual"}
                    </dd>
                  </div>
                )}
                <div className="flex items-start justify-between gap-3 border-t border-border/50 pt-2.5">
                  <dt className="text-muted-foreground">Administrador</dt>
                  <dd className="min-w-0 text-right">
                    <span className="block font-medium text-foreground">
                      {form.admin_name.trim() || "Não informado"}
                    </span>
                    {form.admin_email.trim() && (
                      <span className="block truncate text-muted-foreground">
                        {form.admin_email.trim()}
                      </span>
                    )}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="surface space-y-2.5 border border-border/60 p-4">
              <h2 className="text-sm font-semibold text-foreground">Checklist</h2>
              <ul className="space-y-2 text-xs">
                {checklist.map((item) => (
                  <li
                    key={item.label}
                    className={cn(
                      "flex items-center gap-2",
                      item.ok ? "text-foreground" : "text-muted-foreground"
                    )}
                  >
                    {item.ok ? (
                      <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden="true" />
                    ) : (
                      <Circle
                        className="size-4 shrink-0 text-muted-foreground/50"
                        aria-hidden="true"
                      />
                    )}
                    <span>{item.label}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="surface space-y-2 border border-border/60 p-4 text-xs text-muted-foreground">
              <h2 className="text-sm font-semibold text-foreground">O que acontece ao criar</h2>
              <ul className="space-y-1.5 leading-relaxed">
                <li>• O workspace já nasce com funil, caixa de entrada e permissões padrão.</li>
                <li>
                  •{" "}
                  {charged
                    ? "A primeira fatura vai por e-mail antes do convite."
                    : "O convite de senha é enviado por e-mail."}
                </li>
                <li>• Depois o administrador conecta o WhatsApp no painel do cliente.</li>
              </ul>
            </section>
          </aside>
        </div>
      )}
    </>
  );
}
