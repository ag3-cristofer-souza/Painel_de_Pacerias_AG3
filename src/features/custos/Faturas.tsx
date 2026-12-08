import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FileText, Info, Loader2, Paperclip, Trash2 } from "lucide-react";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { costsApi, type InvoiceComparison, type ProviderInvoices } from "@/api/costs";
import { formatDateTime, formatMonth } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { EmptyState, ErrorText } from "@/ui/feedback";
import { Field } from "@/ui/field";
import { lastMonths, money, providerLabel, reais } from "./finance";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./kit";

/**
 * Financeiro → Faturas (adendo oj; Parte 4 do plano do Financeiro, F7): o valor real que cada provedor cobrou no mês, com
 * o arquivo da fatura (bucket privado, link de poucos minutos), e a comparação com o estimado do fechamento — por
 * provedor e moeda. Provedores de infraestrutura (servidores, arquivos, taxas) só têm a fatura.
 */

const select = "min-h-9 rounded-lg border border-input bg-background px-2 text-sm";
const ACCEPT =
  ".pdf,.png,.jpg,.jpeg,.webp,.csv,.xls,.xlsx,application/pdf,image/*,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

function Difference({ c }: { c: InvoiceComparison }) {
  if (c.estimated == null && c.invoiced != null)
    return <span className="text-muted-foreground">só a fatura</span>;
  if (c.invoiced == null) return <Badge tone="warning">falta a fatura</Badge>;
  if (c.difference == null) return <span className="text-muted-foreground">—</span>;
  if (Math.abs(c.difference) < 0.005) return <span className="text-muted-foreground">igual</span>;
  return (
    <span className={cn("tabular-nums", c.difference > 0 && "font-semibold")}>
      {c.difference > 0 ? "▲ +" : "▼ −"}
      {money(Math.abs(c.difference), c.currency)}
      {c.difference_pct != null &&
        ` (${c.difference_pct > 0 ? "+" : ""}${c.difference_pct.toLocaleString("pt-BR")}%)`}
      <span className="sr-only">
        {c.difference > 0 ? " acima do estimado" : " abaixo do estimado"}
      </span>
    </span>
  );
}

function Comparacao({ data }: { data: ProviderInvoices }) {
  return (
    <section aria-label="Estimado × faturado" className="surface space-y-3 p-4">
      <h3 className="text-sm font-semibold">Estimado × faturado</h3>
      {data.comparison.length ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Provedor</TableHead>
              <TableHead className="text-right">Estimado</TableHead>
              <TableHead className="text-right">Faturado</TableHead>
              <TableHead className="text-right">Diferença</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.comparison.map((c) => (
              <TableRow key={`${c.provider}-${c.currency}`}>
                <TableCell className="font-medium">
                  {providerLabel(c.provider)}
                  <span className="ml-1 text-xs text-muted-foreground">{c.currency}</span>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {money(c.estimated, c.currency)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {money(c.invoiced, c.currency)}
                  {c.invoices > 1 && (
                    <span className="block text-xs text-muted-foreground">
                      {c.invoices} faturas
                    </span>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <Difference c={c} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <p className="text-sm text-muted-foreground">Sem custo estimado nem fatura neste mês.</p>
      )}
      <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
        <Info className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
        Estimado = uso registrado no fechamento, na moeda do provedor, mais as instâncias Z-API e
        Wafly em reais. A fatura em outra moeda aparece numa linha própria.
      </p>
    </section>
  );
}

function Lancar({ month, data }: { month: string; data: ProviderInvoices }) {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [provider, setProvider] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("BRL");
  const [notes, setNotes] = useState("");
  const [erro, setErro] = useState("");
  const save = useMutation({
    mutationFn: costsApi.createInvoice,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["costs", "invoices", month] });
      setProvider("");
      setAmount("");
      setNotes("");
      if (fileRef.current) fileRef.current.value = "";
    },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    const value = reais(amount);
    if (!provider) return setErro("Escolha o provedor.");
    if (value == null) return setErro("Valor inválido: use o total da fatura, como 1.234,56.");
    setErro("");
    const form = new FormData();
    form.set("provider", provider);
    form.set("month", month);
    form.set("amount", value.toFixed(2));
    form.set("currency", currency);
    form.set("notes", notes.trim());
    const file = fileRef.current?.files?.[0];
    if (file) form.set("file", file);
    save.mutate(form);
  }

  return (
    <form onSubmit={submit} aria-label="Lançar fatura" className="surface space-y-3 p-4">
      <h3 className="text-sm font-semibold">Lançar fatura de {formatMonth(month)}</h3>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1.5 text-sm">
          <span className="block font-medium">Provedor</span>
          <select
            aria-label="Provedor"
            className={cn(select, "min-h-12 w-full rounded-xl")}
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
          >
            <option value="">Escolha…</option>
            {data.providers.map((p) => (
              <option key={p.key} value={p.key}>
                {providerLabel(p.key)}
              </option>
            ))}
          </select>
        </label>
        <Field
          label="Valor total"
          inputMode="decimal"
          placeholder="0,00"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <label className="space-y-1.5 text-sm">
          <span className="block font-medium">Moeda</span>
          <select
            aria-label="Moeda"
            className={cn(select, "min-h-12 w-full rounded-xl")}
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
          >
            <option value="BRL">Real (R$)</option>
            <option value="USD">Dólar (US$)</option>
          </select>
        </label>
        <Field
          label="Observação"
          maxLength={500}
          placeholder="opcional"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>
      <label className="flex flex-wrap items-center gap-2 text-sm">
        <Paperclip className="size-4 text-muted-foreground" aria-hidden="true" />
        <span className="font-medium">Arquivo da fatura</span>
        <input
          ref={fileRef}
          type="file"
          accept={ACCEPT}
          aria-label="Arquivo da fatura"
          className="text-sm"
        />
        <span className="text-xs text-muted-foreground">PDF, imagem ou planilha, até 20 MB.</span>
      </label>
      {erro && <ErrorText>{erro}</ErrorText>}
      {save.isError && <ErrorText>{(save.error as Error).message}</ErrorText>}
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" disabled={save.isPending}>
          {save.isPending ? "Enviando…" : "Lançar"}
        </Button>
        {save.isSuccess && <span className="text-xs text-success">Fatura lançada.</span>}
      </div>
    </form>
  );
}

function Lancadas({ month, data }: { month: string; data: ProviderInvoices }) {
  const qc = useQueryClient();
  const [confirm, setConfirm] = useState<string | null>(null);
  const remove = useMutation({
    mutationFn: costsApi.deleteInvoice,
    onSuccess: (next) => {
      qc.setQueryData(["costs", "invoices", month], next);
      setConfirm(null);
    },
  });

  return (
    <section aria-label="Faturas lançadas" className="surface space-y-3 p-4">
      <h3 className="text-sm font-semibold">Faturas lançadas</h3>
      {data.rows.length ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Provedor</TableHead>
              <TableHead className="text-right">Valor</TableHead>
              <TableHead>Arquivo</TableHead>
              <TableHead>Lançada em</TableHead>
              <TableHead className="w-0" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <span className="font-medium">{providerLabel(r.provider)}</span>
                  {r.notes && (
                    <span className="block text-xs text-muted-foreground">{r.notes}</span>
                  )}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {money(r.amount, r.currency)}
                </TableCell>
                <TableCell>
                  {r.file_url ? (
                    <a
                      href={r.file_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-primary underline-offset-2 hover:underline"
                    >
                      <FileText className="size-3.5" aria-hidden="true" />
                      {r.file_name || "Abrir"}
                    </a>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      {r.file_name ? "arquivo indisponível agora" : "sem arquivo"}
                    </span>
                  )}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {formatDateTime(r.created_at)}
                </TableCell>
                <TableCell className="text-right">
                  {confirm === r.id ? (
                    <span className="inline-flex gap-2">
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={remove.isPending}
                        onClick={() => remove.mutate(r.id)}
                      >
                        Apagar
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setConfirm(null)}>
                        Cancelar
                      </Button>
                    </span>
                  ) : (
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Apagar a fatura de ${providerLabel(r.provider)} de ${money(r.amount, r.currency)}`}
                      onClick={() => setConfirm(r.id)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <EmptyState icon={FileText} title="Nenhuma fatura neste mês">
          Lance o total que cada provedor cobrou para comparar com o estimado.
        </EmptyState>
      )}
      {remove.isError && <ErrorText>{(remove.error as Error).message}</ErrorText>}
    </section>
  );
}

export function Faturas() {
  const months = useMemo(() => lastMonths(), []);
  const [month, setMonth] = useState(months[1] ?? months[0]!); // a fatura chega depois do mês: o anterior primeiro
  const query = useQuery({
    queryKey: ["costs", "invoices", month],
    queryFn: () => costsApi.invoices(month),
  });

  return (
    <div className="space-y-4">
      <label className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">Mês</span>
        <select
          aria-label="Mês das faturas"
          className={select}
          value={month}
          onChange={(e) => setMonth(e.target.value)}
        >
          {months.map((m) => (
            <option key={m} value={m}>
              {formatMonth(m)}
            </option>
          ))}
        </select>
      </label>
      {query.isLoading ? (
        <div className="surface flex justify-center p-10" role="status">
          <Loader2 className="size-6 animate-spin text-primary" aria-hidden="true" />
          <span className="sr-only">Carregando as faturas</span>
        </div>
      ) : query.isError ? (
        <ErrorText>{(query.error as Error).message}</ErrorText>
      ) : query.data ? (
        <>
          <Comparacao data={query.data} />
          <Lancar month={month} data={query.data} />
          <Lancadas month={month} data={query.data} />
        </>
      ) : null}
    </div>
  );
}
