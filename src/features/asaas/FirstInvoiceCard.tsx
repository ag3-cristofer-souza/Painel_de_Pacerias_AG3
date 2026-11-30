import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Copy, ExternalLink, Hourglass, Mail, RefreshCw } from "lucide-react";
import { useState } from "react";
import { asaasApi } from "@/api/asaas";
import type { FirstInvoice, PaymentMethod } from "@/api/partners";
import { Button } from "@/ui/button";
import { PAYMENT_METHODS } from "@/lib/labels";
import { ErrorText } from "@/ui/feedback";

/**
 * Cliente direto aguardando a primeira fatura (adendo mm): o acesso só libera quando o Asaas confirma o pagamento, e só
 * então sai o convite. Aqui a equipe AG3 vê o link, reenvia por e-mail, troca a forma de pagamento ou gera de novo
 * quando o Asaas recusou.
 */
export function FirstInvoiceCard({
  companyId,
  initial,
}: {
  companyId: string;
  initial: FirstInvoice;
}) {
  const client = useQueryClient();
  const [invoice, setInvoice] = useState<FirstInvoice>(initial);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: (method?: PaymentMethod) => asaasApi.firstInvoice(companyId, method),
    onSuccess: async (data) => {
      setInvoice((old) => ({ ...data, email: data.sent_to ?? old.email }));
      setNotice(data.sent_to ? `Link enviado para ${data.sent_to}.` : "Fatura gerada.");
      await client.invalidateQueries({ queryKey: ["company", companyId] });
    },
  });
  const email = invoice.sent_to ?? invoice.email;
  const url = invoice.invoice_url;

  const copy = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      role="status"
      aria-label="Primeira fatura"
      className="space-y-3 rounded-2xl border border-warning/40 bg-warning/5 p-4 text-sm"
    >
      <p className="flex items-center gap-2 font-semibold">
        <Hourglass className="size-4" aria-hidden="true" />
        Aguardando o pagamento da primeira fatura
      </p>
      <p>
        O cliente fica trancado até o Asaas confirmar o pagamento. Depois disso,
        {email ? (
          <>
            {" "}
            o convite para criar a senha vai para <strong>{email}</strong>.
          </>
        ) : (
          " o convite para criar a senha vai para o primeiro usuário."
        )}
      </p>
      {invoice.error && !url && <ErrorText>O Asaas não gerou a fatura: {invoice.error}</ErrorText>}
      <div className="flex flex-wrap gap-2">
        {url ? (
          <>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground"
            >
              <ExternalLink className="size-4" aria-hidden="true" />
              Abrir a fatura
            </a>
            <Button variant="outline" onClick={copy}>
              <Copy aria-hidden="true" />
              {copied ? "Link copiado" : "Copiar o link"}
            </Button>
            <Button
              variant="outline"
              loading={mutation.isPending && mutation.variables === undefined}
              disabled={mutation.isPending}
              onClick={() => mutation.mutate(undefined)}
            >
              <Mail aria-hidden="true" />
              Reenviar por e-mail
            </Button>
          </>
        ) : (
          <Button
            loading={mutation.isPending}
            disabled={mutation.isPending}
            onClick={() => mutation.mutate(undefined)}
          >
            <RefreshCw aria-hidden="true" />
            Gerar a fatura de novo
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">Trocar a forma de pagamento:</span>
        {PAYMENT_METHODS.map((m) => (
          <Button
            key={m.value}
            variant="ghost"
            className="min-h-9 px-3 text-xs"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate(m.value)}
          >
            {m.label}
          </Button>
        ))}
      </div>
      {notice && !mutation.isError && <p className="text-xs text-success">{notice}</p>}
      <ErrorText>{mutation.error?.message}</ErrorText>
    </div>
  );
}
