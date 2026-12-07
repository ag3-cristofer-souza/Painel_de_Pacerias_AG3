import {
  AlertTriangle,
  BrainCircuit,
  DollarSign,
  MessageSquare,
  Phone,
  RefreshCw,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { costsApi } from "@/api/costs";
import { Button } from "@/ui/button";
import { costsParams, useCostsCompanies } from "./fetch";
import {
  BarList,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Paginator,
  PeriodPicker,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Tag,
} from "./kit";
import type { CostsRange } from "./types";

/**
 * Financeiro → "Fatura OpenAI e registros" (adendo of): a aba "Detalhes e faturamento" que ficava no app do cliente
 * (`SistemaAG3.ai-Frontend/src/components/admin/CostsDashboard.tsx`). Fatura oficial da OpenAI por sistema, rateio por
 * solução, uso por modelo, estimativa por empresa e os registros (ligações, mensagens, logs) paginados. Os gráficos
 * viraram barras com o valor escrito.
 */

const PAGE_SIZE = 50;

function fmt(v: number, decimals = 2): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Number.isFinite(v) ? v : 0);
}

const SOURCE_LABELS: Record<string, string> = {
  actual: "Informado no registro",
  estimated: "Calculado",
  unknown: "Origem antiga",
  unpriced: "Sem preço",
};

function SourceBadge({ source }: { source: string }) {
  return (
    <Tag tone={source === "actual" ? "solid" : source === "unpriced" ? "outline" : "soft"}>
      {SOURCE_LABELS[source] || source}
    </Tag>
  );
}

const dateTime = (v?: string | null) => (v ? new Date(v).toLocaleString("pt-BR") : "-");

export function Detalhes() {
  const [range, setRange] = useState<CostsRange>({ period: "30d" });
  const [companyId, setCompanyId] = useState("all");
  const [callsPage, setCallsPage] = useState(0);
  const [messagesPage, setMessagesPage] = useState(0);
  const [logsPage, setLogsPage] = useState(0);
  const params = costsParams(range, companyId);
  const companiesQuery = useCostsCompanies();
  const companies = companiesQuery.data ?? [];

  const summaryQuery = useQuery({
    queryKey: ["costs", "summary-full", params],
    queryFn: () => costsApi.summaryFull(params),
    retry: false,
  });
  // A fatura oficial é da organização toda: sem o filtro de cliente.
  const officialParams = costsParams(range);
  const officialQuery = useQuery({
    queryKey: ["costs", "official", officialParams],
    queryFn: () => costsApi.official(officialParams),
    retry: false,
  });
  const pageParams = (p: number) => ({ ...params, limit: PAGE_SIZE, offset: p * PAGE_SIZE });
  const callsQuery = useQuery({
    queryKey: ["costs", "calls", params, callsPage],
    queryFn: () => costsApi.calls(pageParams(callsPage)),
    retry: false,
  });
  const messagesQuery = useQuery({
    queryKey: ["costs", "messages", params, messagesPage],
    queryFn: () => costsApi.messages(pageParams(messagesPage)),
    retry: false,
  });
  const logsQuery = useQuery({
    queryKey: ["costs", "logs", params, logsPage],
    queryFn: () => costsApi.logs(pageParams(logsPage)),
    retry: false,
  });

  const summary = summaryQuery.data ?? null;
  const officialOpenAI = officialQuery.data ?? null;
  const companyRows = summary?.by_company ?? [];
  const calls = callsQuery.data?.data ?? [];
  const callsTotal = callsQuery.data?.total ?? 0;
  const messages = messagesQuery.data?.data ?? [];
  const messagesTotal = messagesQuery.data?.total ?? 0;
  const logs = logsQuery.data?.data ?? [];
  const logsTotal = logsQuery.data?.total ?? 0;
  const loading = summaryQuery.isFetching;
  const error =
    summaryQuery.error?.message ||
    callsQuery.error?.message ||
    messagesQuery.error?.message ||
    logsQuery.error?.message ||
    null;

  const changeRange = (r: CostsRange) => {
    setRange(r);
    setCallsPage(0);
    setMessagesPage(0);
    setLogsPage(0);
  };
  const changeCompany = (id: string) => {
    setCompanyId(id);
    setCallsPage(0);
    setMessagesPage(0);
    setLogsPage(0);
  };
  const fetchDashboard = () => {
    void summaryQuery.refetch();
    void officialQuery.refetch();
    void callsQuery.refetch();
    void messagesQuery.refetch();
    void logsQuery.refetch();
  };

  const systemData = useMemo(
    () =>
      (officialOpenAI?.by_system || [])
        .map((row) => ({ name: row.system, value: Number(row.total_cost || 0) }))
        .sort((a, b) => b.value - a.value),
    [officialOpenAI]
  );
  const solutionData = useMemo(
    () =>
      (officialOpenAI?.by_solution || [])
        .map((row) => ({ name: row.solution, value: Number(row.allocated_cost ?? 0) }))
        .filter((d) => d.value > 0)
        .sort((a, b) => b.value - a.value),
    [officialOpenAI]
  );
  const officialUsage = useMemo(
    () =>
      (officialOpenAI?.by_model || []).reduce(
        (acc, row) => {
          acc.input += Number(row.input_tokens || 0);
          acc.cached += Number(row.cached_input_tokens || 0);
          acc.output += Number(row.output_tokens || 0);
          acc.requests += Number(row.requests || 0);
          return acc;
        },
        { input: 0, cached: 0, output: 0, requests: 0 }
      ),
    [officialOpenAI]
  );
  const companyNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const c of companiesQuery.data ?? []) map[c.id] = c.name;
    for (const r of summaryQuery.data?.by_company ?? [])
      if (r.company_name && r.company_id) map[r.company_id] = r.company_name;
    return map;
  }, [companiesQuery.data, summaryQuery.data]);

  if (summaryQuery.isPending) {
    return (
      <div className="space-y-6" role="status">
        <span className="sr-only">Carregando detalhes</span>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (error && !summary) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-20 text-muted-foreground">
        <AlertTriangle className="h-10 w-10 text-destructive" aria-hidden="true" />
        <p className="text-lg font-medium text-foreground">Erro ao carregar custos</p>
        <p className="text-sm">{error}</p>
        <Button variant="outline" onClick={fetchDashboard}>
          <RefreshCw aria-hidden="true" />
          Tentar novamente
        </Button>
      </div>
    );
  }

  const callsTotalPages = Math.ceil(callsTotal / PAGE_SIZE);
  const messagesTotalPages = Math.ceil(messagesTotal / PAGE_SIZE);
  const logsTotalPages = Math.ceil(logsTotal / PAGE_SIZE);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">
            Faturamento oficial e rateios OpenAI abrangem toda a organização, independentemente do
            cliente selecionado. O filtro de cliente se aplica aos registros internos.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PeriodPicker value={range} onChange={changeRange} />
          <select
            aria-label="Filtrar por empresa"
            className="min-h-9 w-[260px] rounded-lg border border-input bg-background px-2 text-sm"
            value={companyId}
            onChange={(e) => changeCompany(e.target.value)}
          >
            <option value="all">Todas as empresas</option>
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <Button
            variant="outline"
            size="sm"
            aria-label="Atualizar"
            onClick={fetchDashboard}
            disabled={loading}
          >
            <RefreshCw className={loading ? "animate-spin" : ""} />
          </Button>
        </div>
      </div>

      {/* Error banner (non-blocking) */}
      {error && summary && (
        <div className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/5 px-4 py-2 text-sm text-destructive">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>Alguns dados podem estar desatualizados: {error}</span>
        </div>
      )}

      {/* Summary cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">OpenAI oficial · organização</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {officialOpenAI?.total_cost == null ? "—" : fmt(officialOpenAI.total_cost)}
            </div>
            <p className="text-xs text-muted-foreground">
              {officialOpenAI?.status === "available"
                ? "Costs API da organização · período em UTC"
                : officialOpenAI?.message || "Fonte oficial ainda indisponível"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Estimativa OpenAI · organização</CardTitle>
            <Phone className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {officialOpenAI ? fmt(officialOpenAI.internal_estimate) : "—"}
            </div>
            <p className="text-xs text-muted-foreground">
              Diagnóstico por tabela de preços; não entra no valor oficial
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Uso oficial de modelos</CardTitle>
            <BrainCircuit className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {(officialUsage.input + officialUsage.output).toLocaleString("pt-BR")}
            </div>
            <p className="text-xs text-muted-foreground">
              {officialUsage.cached.toLocaleString("pt-BR")} tokens de entrada em cache
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Outros registrados</CardTitle>
            <MessageSquare className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{fmt(summary?.by_cost_source?.actual || 0)}</div>
            <p className="text-xs text-muted-foreground">
              Vapi/Twilio reportados · não somados à fatura OpenAI
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border bg-muted/20 px-4 py-3 text-xs text-muted-foreground">
        <span>
          <strong className="text-foreground">Fonte contábil:</strong> OpenAI Costs API
        </span>
        <span>
          <strong className="text-foreground">Fuso oficial:</strong> UTC
        </span>
        <span>
          <strong className="text-foreground">Requisições:</strong>{" "}
          {officialUsage.requests.toLocaleString("pt-BR")}
        </span>
        {officialOpenAI?.variance_from_internal_estimate != null && (
          <span>
            <strong className="text-foreground">Excesso da estimativa local:</strong>{" "}
            {fmt(officialOpenAI.variance_from_internal_estimate)}
          </span>
        )}
        <span className="basis-full">
          Sistema = projeto OpenAI, com custo exato. Solução = rateio proporcional da fatura oficial
          pelos eventos internos; não é uma linha individual da fatura.
        </span>
      </div>

      {/* Charts */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
        <Card className="col-span-full lg:col-span-4">
          <CardHeader>
            <CardTitle className="text-base">Custo oficial por sistema</CardTitle>
            <CardDescription>Projetos da organização retornados pela OpenAI</CardDescription>
          </CardHeader>
          <CardContent>
            {systemData.length === 0 ? (
              <div className="flex items-center justify-center h-40 text-muted-foreground text-sm">
                Sem dados oficiais — configure a Admin Key no backend
              </div>
            ) : (
              <BarList
                items={systemData}
                format={(v) => fmt(v)}
                label="Custo oficial por sistema"
              />
            )}
          </CardContent>
        </Card>
        <Card className="col-span-full lg:col-span-3">
          <CardHeader>
            <CardTitle className="text-base">Rateio por solução</CardTitle>
            <CardDescription>Fatura oficial distribuída pelo consumo interno</CardDescription>
          </CardHeader>
          <CardContent>
            {solutionData.length === 0 ? (
              <div className="flex items-center justify-center h-40 text-muted-foreground text-sm">
                Sem fatura oficial disponível para ratear
              </div>
            ) : (
              <BarList items={solutionData} format={(v) => fmt(v)} label="Rateio por solução" />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Detail tabs */}
      <Tabs defaultValue="systems" className="w-full">
        <div className="overflow-x-auto pb-1">
          <TabsList className="w-max">
            <TabsTrigger value="systems">Por sistema</TabsTrigger>
            <TabsTrigger value="solutions">Por solução</TabsTrigger>
            <TabsTrigger value="models">Por modelo</TabsTrigger>
            <TabsTrigger value="companies">Por empresa</TabsTrigger>
            <TabsTrigger value="calls">Chamadas</TabsTrigger>
            <TabsTrigger value="messages">Mensagens</TabsTrigger>
            <TabsTrigger value="logs">Logs</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="systems">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Sistemas / projetos OpenAI</CardTitle>
              <CardDescription>
                Valores exatos retornados pelo Costs API; itens da fatura permanecem separados.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {(officialOpenAI?.by_system || []).length === 0 ? (
                <p className="text-sm text-muted-foreground py-8 text-center">
                  {officialOpenAI?.message || "Nenhum custo oficial encontrado no período"}
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Sistema</TableHead>
                      <TableHead>Project ID</TableHead>
                      <TableHead>Itens da fatura</TableHead>
                      <TableHead className="text-right">Custo oficial</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {officialOpenAI?.by_system.map((row) => (
                      <TableRow key={row.project_id}>
                        <TableCell className="font-medium">{row.system}</TableCell>
                        <TableCell className="font-mono text-xs">{row.project_id}</TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {Object.entries(row.by_line_item || {})
                              .sort(([, a], [, b]) => b - a)
                              .map(([item, cost]) => (
                                <Tag key={item}>
                                  {item} {fmt(cost, 4)}
                                </Tag>
                              ))}
                          </div>
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {fmt(row.total_cost, 4)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="solutions">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Soluções do CRM</CardTitle>
              <CardDescription>
                Rateio da fatura oficial; estimativa local exibida ao lado para auditoria.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {(officialOpenAI?.by_solution || []).length === 0 ? (
                <p className="text-sm text-muted-foreground py-8 text-center">
                  Nenhum evento OpenAI atribuível no período
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Solução</TableHead>
                      <TableHead className="text-right">Eventos</TableHead>
                      <TableHead className="text-right">Tokens internos</TableHead>
                      <TableHead className="text-right">Participação</TableHead>
                      <TableHead className="text-right">Rateio oficial</TableHead>
                      <TableHead className="text-right">Estimativa antiga</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {officialOpenAI?.by_solution.map((row) => (
                      <TableRow key={row.solution}>
                        <TableCell className="font-medium">{row.solution}</TableCell>
                        <TableCell className="text-right">
                          {row.events.toLocaleString("pt-BR")}
                        </TableCell>
                        <TableCell className="text-right">
                          {row.tokens.toLocaleString("pt-BR")}
                        </TableCell>
                        <TableCell className="text-right">
                          {row.allocation_share == null
                            ? "—"
                            : `${(row.allocation_share * 100).toFixed(2)}%`}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {row.allocated_cost == null ? "—" : fmt(row.allocated_cost, 4)}
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground">
                          {fmt(row.internal_estimate, 4)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="models">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Uso oficial por modelo (completions)</CardTitle>
              <CardDescription>
                Tokens e requisições retornados pelo Usage API, incluindo entrada em cache.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {(officialOpenAI?.by_model || []).length === 0 ? (
                <p className="text-sm text-muted-foreground py-8 text-center">
                  Nenhum uso oficial encontrado no período
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Sistema</TableHead>
                      <TableHead>Modelo</TableHead>
                      <TableHead className="text-right">Requisições</TableHead>
                      <TableHead className="text-right">Entrada</TableHead>
                      <TableHead className="text-right">Em cache</TableHead>
                      <TableHead className="text-right">Saída</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {officialOpenAI?.by_model.map((row) => (
                      <TableRow key={`${row.project_id}:${row.model}`}>
                        <TableCell>{row.system}</TableCell>
                        <TableCell className="font-mono text-xs">{row.model}</TableCell>
                        <TableCell className="text-right">
                          {row.requests.toLocaleString("pt-BR")}
                        </TableCell>
                        <TableCell className="text-right">
                          {row.input_tokens.toLocaleString("pt-BR")}
                        </TableCell>
                        <TableCell className="text-right">
                          {row.cached_input_tokens.toLocaleString("pt-BR")}
                        </TableCell>
                        <TableCell className="text-right">
                          {row.output_tokens.toLocaleString("pt-BR")}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* By Company */}
        <TabsContent value="companies">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Estimativa interna por empresa</CardTitle>
              <CardDescription>
                Não é faturamento OpenAI: serve apenas para atribuição interna e auditoria.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {companyRows.length === 0 ? (
                <p className="text-sm text-muted-foreground py-8 text-center">
                  Nenhum dado encontrado
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Empresa</TableHead>
                      <TableHead className="text-right">Estimativa USD</TableHead>
                      <TableHead>Provedores</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {companyRows.map((row) => (
                      <TableRow
                        key={row.company_id}
                        className="cursor-pointer hover:bg-muted/50"
                        onClick={() => {
                          if (row.company_id && row.company_id !== "unknown") {
                            changeCompany(row.company_id);
                          }
                        }}
                      >
                        <TableCell>
                          <div className="font-medium">
                            {row.company_id === "unknown"
                              ? "Sem empresa atribuída"
                              : row.company_name ||
                                companyNameById[row.company_id] ||
                                row.company_id}
                          </div>
                          {row.company_name && row.company_id !== "unknown" && (
                            <div className="text-xs text-muted-foreground font-mono">
                              {row.company_id.slice(0, 8)}...
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {fmt(row.total_cost)}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {Object.entries(row.by_provider || {})
                              .sort(([, a], [, b]) => b - a)
                              .map(([provider, cost]) => (
                                <Tag key={provider}>
                                  {provider} {fmt(cost)}
                                </Tag>
                              ))}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Calls */}
        <TabsContent value="calls">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Chamadas</CardTitle>
                <CardDescription>{callsTotal} registros reais no período</CardDescription>
              </div>
              <Paginator
                page={callsPage}
                totalPages={callsTotalPages}
                onPageChange={setCallsPage}
              />
            </CardHeader>
            <CardContent>
              {calls.length === 0 ? (
                <p className="text-sm text-muted-foreground py-8 text-center">
                  Nenhuma chamada encontrada
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Data</TableHead>
                      <TableHead>Empresa</TableHead>
                      <TableHead>Call SID</TableHead>
                      <TableHead>Duração</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Origem</TableHead>
                      <TableHead className="text-right">Custo</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {calls.map((call) => (
                      <TableRow key={call.id}>
                        <TableCell className="text-xs">
                          {call.started_at
                            ? new Date(call.started_at).toLocaleString("pt-BR")
                            : "-"}
                        </TableCell>
                        <TableCell className="text-xs">
                          {call.company_id
                            ? companyNameById[call.company_id] ||
                              call.company_id.slice(0, 8) + "..."
                            : "Sem cliente identificado"}
                        </TableCell>
                        <TableCell className="font-mono text-xs max-w-[120px] truncate">
                          {call.call_sid || "-"}
                        </TableCell>
                        <TableCell>{call.duration_seconds || 0}s</TableCell>
                        <TableCell>
                          <Tag>{call.status || "-"}</Tag>
                        </TableCell>
                        <TableCell>
                          <SourceBadge source={call.cost_source || "unpriced"} />
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {(call.cost_usd || 0) > 0 ? fmt(Number(call.cost_usd), 4) : "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Messages */}
        <TabsContent value="messages">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Mensagens WhatsApp</CardTitle>
                <CardDescription>{messagesTotal} envios registrados no período</CardDescription>
              </div>
              <Paginator
                page={messagesPage}
                totalPages={messagesTotalPages}
                onPageChange={setMessagesPage}
              />
            </CardHeader>
            <CardContent>
              {messages.length === 0 ? (
                <p className="text-sm text-muted-foreground py-8 text-center">
                  Nenhuma mensagem encontrada
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Data</TableHead>
                      <TableHead>Empresa</TableHead>
                      <TableHead>Provider</TableHead>
                      <TableHead>Feature</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Origem</TableHead>
                      <TableHead className="text-right">Custo</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {messages.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell className="text-xs">{dateTime(row.created_at)}</TableCell>
                        <TableCell className="text-xs">
                          {row.company_id
                            ? companyNameById[row.company_id] || row.company_id.slice(0, 8) + "..."
                            : "Sem cliente identificado"}
                        </TableCell>
                        <TableCell>{row.provider}</TableCell>
                        <TableCell>{row.feature}</TableCell>
                        <TableCell>{String(row.meta?.message_type || "-")}</TableCell>
                        <TableCell>
                          <SourceBadge source={row.cost_source || "unpriced"} />
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {Number(row.cost || 0) > 0 ? fmt(Number(row.cost), 6) : "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Logs */}
        <TabsContent value="logs">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Logs de custo</CardTitle>
                <CardDescription>{logsTotal} registros no período</CardDescription>
              </div>
              <Paginator page={logsPage} totalPages={logsTotalPages} onPageChange={setLogsPage} />
            </CardHeader>
            <CardContent>
              {logs.length === 0 ? (
                <p className="text-sm text-muted-foreground py-8 text-center">
                  Nenhum log encontrado
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Data</TableHead>
                      <TableHead>Empresa</TableHead>
                      <TableHead>Provider</TableHead>
                      <TableHead>Feature</TableHead>
                      <TableHead>Origem</TableHead>
                      <TableHead className="text-right">Custo</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {logs.map((log) => (
                      <TableRow key={log.id}>
                        <TableCell className="text-xs">{dateTime(log.created_at)}</TableCell>
                        <TableCell className="text-xs">
                          {log.company_id
                            ? companyNameById[log.company_id] || log.company_id.slice(0, 8) + "..."
                            : "Sem cliente identificado"}
                        </TableCell>
                        <TableCell>{log.provider}</TableCell>
                        <TableCell>{log.feature}</TableCell>
                        <TableCell>
                          <SourceBadge source={log.cost_source || "unknown"} />
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {Number(log.cost || 0) > 0 ? fmt(Number(log.cost), 6) : "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
