import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  costsApi,
  type CostLimits,
  type FinanceAlert,
  type Margin,
  type MarginRow,
} from "@/api/costs";
import { partnersApi } from "@/api/partners";
import { setToken } from "@/lib/session";
import { renderApp, staffPanel } from "@/test/render";
import { costsCsv } from "./costsCsv";
import { costsParams } from "./fetch";

/**
 * Financeiro (adendo of): as abas que vieram da tela "Custos e consumo" do app do cliente. Os casos são os do
 * `CostsDashboard.test.tsx` de lá, com a API simulada do Painel.
 */

vi.mock("@/api/partners", () => ({ partnersApi: { me: vi.fn() } }));
vi.mock("@/api/costs", async (orig) => ({
  ...(await orig<typeof import("@/api/costs")>()),
  costsApi: {
    summary: vi.fn(),
    byCompany: vi.fn(),
    exchangeRate: vi.fn(),
    internal: vi.fn(),
    reconciliation: vi.fn(),
    summaryFull: vi.fn(),
    official: vi.fn(),
    calls: vi.fn(),
    messages: vi.fn(),
    logs: vi.fn(),
    companies: vi.fn(),
    margin: vi.fn(),
    history: vi.fn(),
    alerts: vi.fn(),
    ackAlert: vi.fn(),
    limits: vi.fn(),
    setDefaultLimit: vi.fn(),
    setCompanyLimit: vi.fn(),
    clearCompanyLimit: vi.fn(),
  },
}));

const empty = (provider: string) => ({
  company_id: null,
  provider,
  costs: [],
  usage_records: 0,
  unpriced_records: 0,
  total_tokens: 0,
  messages_in: 0,
  messages_out: 0,
  messages_other: 0,
});
const report = {
  providers: [empty("openai"), { ...empty("z-api"), messages_out: 8 }, empty("meta")],
  by_company: [{ ...empty("z-api"), company_id: "a", company_name: "Cliente A", messages_out: 8 }],
  range: { start: "2026-10-01", end: "2026-10-06", timezone: "America/Sao_Paulo" },
};
const resumo = {
  total_cost: 0,
  by_provider: {},
  by_category: { voice: 0, ai_llm: 0, whatsapp: 0, data_enrichment: 0, other: 0 },
  total_calls: 0,
  total_minutes: 0,
  total_messages: 0,
  total_tokens: 0,
  unpriced_records: 0,
  unattributed_cost: 0,
  currency: "USD",
};
const page = { data: [], total: 0, limit: 50, offset: 0 };

beforeEach(() => {
  vi.mocked(partnersApi.me).mockResolvedValue(
    staffPanel({ support_level: "financeiro", can_see_costs: true })
  );
  vi.mocked(costsApi.summary).mockReset().mockResolvedValue(resumo);
  vi.mocked(costsApi.byCompany).mockReset().mockResolvedValue([]);
  vi.mocked(costsApi.exchangeRate)
    .mockReset()
    .mockResolvedValue({ status: "unavailable", rate: null, quoted_at: null, source: "BCB" });
  vi.mocked(costsApi.internal).mockReset().mockResolvedValue(report);
  vi.mocked(costsApi.companies)
    .mockReset()
    .mockResolvedValue([
      { id: "a", name: "Cliente A" },
      { id: "b", name: "Cliente B" },
    ]);
  vi.mocked(costsApi.summaryFull)
    .mockReset()
    .mockResolvedValue({
      ...resumo,
      by_cost_source: { actual: 0, estimated: 0, unknown: 0 },
      priced_records: 0,
      by_company: [],
    });
  vi.mocked(costsApi.calls).mockReset().mockResolvedValue(page);
  vi.mocked(costsApi.messages).mockReset().mockResolvedValue(page);
  vi.mocked(costsApi.logs).mockReset().mockResolvedValue(page);
  URL.createObjectURL = vi.fn(() => "blob:costs");
  URL.revokeObjectURL = vi.fn();
  setToken("ag3s_teste");
});

async function abrir(
  aba: "Por cliente e provedor" | "Fatura OpenAI e registros" | "Margem" | "Histórico" | "Alertas"
) {
  renderApp("/custos");
  fireEvent.click(await screen.findByRole("tab", { name: aba }));
}

describe("Financeiro — por cliente e provedor (adendo of)", () => {
  it("mostra mensagens sem inventar custo, com o CSV, e não consulta a fatura oficial", async () => {
    await abrir("Por cliente e provedor");
    expect(await screen.findByText("8 mensagens registradas")).toBeInTheDocument();
    expect(screen.getAllByText("Custo indisponível").length).toBe(4);
    expect(costsApi.official).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "Exportar CSV" })).toHaveAttribute(
      "download",
      "custos-por-cliente.csv"
    );
  });

  it("troca de cliente limpa o resultado anterior e mostra o erro", async () => {
    await abrir("Por cliente e provedor");
    await screen.findByText("8 mensagens registradas");
    vi.mocked(costsApi.internal).mockImplementation(async (p) => {
      if (p.company_id === "b") throw new Error("Sem acesso aos custos.");
      return report;
    });
    fireEvent.change(screen.getByLabelText("Cliente"), { target: { value: "b" } });
    await waitFor(() =>
      expect(screen.queryByText("8 mensagens registradas")).not.toBeInTheDocument()
    );
    expect(await screen.findByText("Sem acesso aos custos.")).toBeInTheDocument();
  });

  it("intervalo de datas manda o período válido e as datas", () => {
    expect(
      costsParams({ period: "custom", startDate: "2026-10-01", endDate: "2026-10-06" }, "a")
    ).toMatchObject({
      period: "30d",
      company_id: "a",
      start_date: "2026-10-01",
      end_date: "2026-10-06",
    });
  });

  it("CSV deixa vazio o que não há e neutraliza fórmula em nome", () => {
    const csv = costsCsv({
      ...report,
      by_company: [{ ...report.by_company[0]!, company_name: '=HYPERLINK("x")' }],
    });
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain('"Z-API";"";"";"";""');
  });

  it("converte USD em reais com a cotação informada", async () => {
    vi.mocked(costsApi.internal).mockResolvedValue({
      ...report,
      providers: [
        { ...empty("openai"), costs: [{ currency: "USD", actual: 0, estimated: 10, unknown: 0 }] },
      ],
    });
    await abrir("Por cliente e provedor");
    await screen.findByText("USD 10,00");
    fireEvent.change(screen.getByLabelText("Cotação manual USD/BRL"), {
      target: { value: "5,20" },
    });
    expect(screen.getByText(/52,00/)).toBeInTheDocument();
    expect(screen.getByText(/Cotação informada pelo administrador/)).toBeInTheDocument();
  });

  it("PDF só depois de escolher o cliente", async () => {
    await abrir("Por cliente e provedor");
    await screen.findByText("8 mensagens registradas");
    expect(screen.getByRole("button", { name: "Gerar PDF" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Cliente"), { target: { value: "a" } });
    await waitFor(() => expect(screen.getByRole("button", { name: "Gerar PDF" })).toBeEnabled());
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    fireEvent.click(screen.getByRole("button", { name: "Gerar PDF" }));
    expect(await screen.findByText(/janela de impressão/)).toBeInTheDocument();
    open.mockRestore();
  });

  it("conciliação com a OpenAI é global (sem cliente)", async () => {
    vi.mocked(costsApi.reconciliation).mockResolvedValue({
      attributed_cost: 30,
      unassigned_cost: 7,
      internal_total: 37,
      official_total: 40,
      difference: -3,
      difference_percent: -7.5,
      within_one_percent: false,
      status: "available",
      message: "Comparação global",
      unpriced_records: 0,
      other_currency_records: 0,
      range: { start: "2026-09-06", end_exclusive: "2026-10-06", timezone: "UTC" },
    });
    await abrir("Por cliente e provedor");
    fireEvent.click(await screen.findByRole("button", { name: "Comparar com o provedor" }));
    expect(await screen.findByText(/acima da referência de 1%/)).toBeInTheDocument();
    expect(screen.getByText("USD 37,00")).toBeInTheDocument();
    expect(vi.mocked(costsApi.reconciliation).mock.calls[0]![0].company_id).toBeUndefined();
  });

  it("Z-API: base × instâncias, independente das mensagens", async () => {
    const row = {
      ...empty("z-api"),
      company_id: "a",
      company_name: "Cliente A",
      messages_out: 999,
      registered_instances: 3,
      instance_projection: {
        unit_price: 79.9,
        quantity: 3,
        total: 239.7,
        currency: "BRL",
        basis: "current_registered_instances",
      },
    };
    vi.mocked(costsApi.internal).mockResolvedValue({
      ...report,
      inventory_as_of: "2026-10-06T13:00:00Z",
      providers: [row],
      by_company: [row],
    });
    await abrir("Por cliente e provedor");
    expect(await screen.findByText("3 instâncias cadastradas")).toBeInTheDocument();
    expect(screen.getAllByText(/79,90 × 3 = R\$\s*239,70/)).toHaveLength(2);
  });
});

describe("Financeiro — fatura OpenAI e registros (adendo of)", () => {
  it("fatura oficial fora não derruba a aba; a fatura vai sem cliente", async () => {
    vi.mocked(costsApi.official).mockRejectedValue(new Error("503"));
    await abrir("Fatura OpenAI e registros");
    expect(await screen.findByText("OpenAI oficial · organização")).toBeInTheDocument();
    expect(screen.getByText("Fonte oficial ainda indisponível")).toBeInTheDocument();
    expect(vi.mocked(costsApi.official).mock.calls[0]![0].company_id).toBeUndefined();
  });

  it("custo por sistema vira barras com o valor escrito", async () => {
    vi.mocked(costsApi.official).mockResolvedValue({
      status: "available",
      source: "openai_costs_api",
      total_cost: 30,
      currency: "USD",
      range: { start: "2026-10-01", end_exclusive: "2026-10-06", timezone: "UTC" },
      by_system: [
        { project_id: "p1", system: "Atendimento", total_cost: 20, by_line_item: {} },
        { project_id: "p2", system: "Voz", total_cost: 10, by_line_item: {} },
      ],
      by_line_item: [],
      by_model: [],
      by_solution: [],
      internal_estimate: 28,
      variance_from_internal_estimate: -2,
      allocation_method: "proporcional",
      system_cost_is_exact: true,
      solution_cost_is_allocated: true,
    });
    await abrir("Fatura OpenAI e registros");
    const barras = await screen.findByRole("list", { name: "Custo oficial por sistema" });
    const itens = within(barras).getAllByRole("listitem");
    expect(itens[0]).toHaveTextContent("Atendimento$20.0067%");
  });
});

const linha = (over: Partial<MarginRow>): MarginRow => ({
  company_id: "a",
  name: "Cliente A",
  partner: "",
  direct: true,
  plan_key: "pro",
  revenue_billed: 400,
  revenue_paid: 300,
  revenue_overdue: 0,
  charges: 2,
  cost: 129.9,
  instance_cost: 79.9,
  instances: { "z-api": 1 },
  margin: 270.1,
  margin_pct: 67.5,
  previous_margin: 200,
  by_provider: [
    { provider: "z-api", value: 79.9 },
    { provider: "openai", value: 50 },
  ],
  ...over,
});

const margem = (rows: MarginRow[]): Margin => ({
  month: "2026-12-01",
  computed_at: "2026-12-07T09:00:00Z",
  closed: false,
  instances_estimated: false,
  usd_brl: 5,
  usd_brl_date: "2026-12-04",
  totals: {
    revenue_billed: 400,
    revenue_paid: 300,
    revenue_overdue: 0,
    cost: 629.9,
    margin: -229.9,
    incomplete: false,
    clients: rows.length,
    billed_clients: 1,
    losing: 1,
  },
  rows,
  system: null,
});

const mes = (month: string, revenue: number, cost: number) => ({
  month,
  has_data: true,
  closed: month !== "2026-12-01",
  instances_estimated: false,
  incomplete: false,
  revenue_billed: revenue,
  revenue_paid: revenue,
  cost,
  margin: revenue - cost,
  billed_clients: 1,
  by_provider: [{ provider: "openai", value: cost }],
});

describe("Financeiro — margem e histórico (adendo oh)", () => {
  it("margem: prejuízo primeiro com o selo, cliente de parceiro sem link, detalhe por provedor", async () => {
    vi.mocked(costsApi.margin).mockResolvedValue(
      margem([
        linha({
          company_id: "b",
          name: "Cliente B",
          partner: "Parceiro Alfa",
          direct: false,
          revenue_billed: 0,
          cost: 500,
          margin: -500,
          margin_pct: null,
          previous_margin: null,
          by_provider: [{ provider: "vapi", value: 500 }],
        }),
        linha({}),
      ])
    );
    await abrir("Margem");
    const tabela = (await screen.findByText("Cliente B")).closest("table") as HTMLElement;
    const linhas = within(tabela).getAllByRole("row");
    expect(linhas[1]).toHaveTextContent("Cliente B");
    expect(linhas[1]).toHaveTextContent("prejuízo");
    expect(within(tabela).queryByRole("link", { name: "Cliente B" })).not.toBeInTheDocument();
    expect(within(tabela).getByRole("link", { name: "Cliente A" })).toHaveAttribute(
      "href",
      "/clientes/a"
    );
    expect(linhas[2]).toHaveTextContent("▲ +R$ 70,10");
    expect(screen.getByText(/PTAX de 04\/12\/2026/)).toBeInTheDocument();
    expect(costsApi.margin).toHaveBeenCalledWith(expect.stringMatching(/^\d{4}-\d{2}-01$/));

    fireEvent.click(screen.getByRole("button", { name: "Ver o detalhe de Cliente A" }));
    const barras = screen.getByRole("list", { name: "Custo por provedor de Cliente A" });
    expect(within(barras).getAllByRole("listitem")[0]).toHaveTextContent("Z-API");
    expect(screen.getByText(/1 Z-API/)).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Só prejuízo"));
    expect(within(tabela).queryByText("Cliente A")).not.toBeInTheDocument();
    expect(within(tabela).getByText("Cliente B")).toBeInTheDocument();
  });

  it("margem: sem fechamento mostra o aviso", async () => {
    vi.mocked(costsApi.margin).mockResolvedValue(margem([]));
    await abrir("Margem");
    expect(await screen.findByText("Sem fechamento neste mês")).toBeInTheDocument();
  });

  it("histórico: colunas com legenda, tabela do mais novo e filtro por cliente", async () => {
    vi.mocked(costsApi.history).mockResolvedValue({
      months: [mes("2026-11-01", 1000, 300), mes("2026-12-01", 400, 629.9)],
      company_id: null,
      company_name: null,
    });
    await abrir("Histórico");
    expect(
      await screen.findByRole("img", { name: "Receita cobrada e custo dos provedores por mês" })
    ).toBeInTheDocument();
    const legenda = screen.getByRole("list", { name: "Legenda" });
    expect(legenda).toHaveTextContent("Receita cobrada");
    expect(legenda).toHaveTextContent("Custo dos provedores");
    const tabela = screen.getByText("dez/2026", { selector: "td" }).closest("table") as HTMLElement;
    const linhas = within(tabela).getAllByRole("row");
    expect(linhas[1]).toHaveTextContent("dez/2026");
    expect(linhas[1]).toHaveTextContent("(prejuízo)");
    expect(linhas[2]).toHaveTextContent("fechado");
    expect(costsApi.history).toHaveBeenLastCalledWith(12, undefined);

    await screen.findByRole("option", { name: "Cliente A" });
    fireEvent.change(screen.getByLabelText("Cliente do histórico"), { target: { value: "a" } });
    await waitFor(() => expect(costsApi.history).toHaveBeenLastCalledWith(12, "a"));
    fireEvent.change(screen.getByLabelText("Quantos meses"), { target: { value: "24" } });
    await waitFor(() => expect(costsApi.history).toHaveBeenLastCalledWith(24, "a"));
  });
});

const alerta = (over: Partial<FinanceAlert>): FinanceAlert => ({
  id: "al1",
  company_id: "a",
  name: "Cliente A",
  partner: "",
  direct: true,
  month: "2026-12-01",
  kind: "limit",
  kind_label: "Passou do teto",
  cost: 150,
  limit: 100,
  previous_cost: null,
  growth_pct: null,
  threshold_pct: null,
  created_at: "2026-12-07T09:00:00Z",
  notified_at: "2026-12-07T09:00:01Z",
  acknowledged_at: null,
  acknowledged_by_name: "",
  ...over,
});
const limites: CostLimits = {
  default: { limit: 100, growth_pct: 50, min_cost: 50 },
  companies: [
    {
      company_id: "b",
      name: "Cliente B",
      limit: 80,
      growth_pct: null,
      updated_at: "2026-12-07T09:00:00Z",
    },
  ],
};

describe("Financeiro — alertas de consumo e tetos (adendo oi)", () => {
  beforeEach(() => {
    vi.mocked(costsApi.alerts)
      .mockReset()
      .mockResolvedValue({
        month: "2026-12-01",
        open: 1,
        rows: [
          alerta({}),
          alerta({
            id: "al2",
            company_id: "b",
            name: "Cliente B",
            partner: "Parceiro Alfa",
            direct: false,
            kind: "growth",
            kind_label: "Cresceu sobre o mês anterior",
            cost: 90,
            limit: null,
            previous_cost: 50,
            growth_pct: 80,
            threshold_pct: 50,
            acknowledged_at: "2026-12-07T10:00:00Z",
            acknowledged_by_name: "Fin",
          }),
        ],
      });
    vi.mocked(costsApi.limits).mockReset().mockResolvedValue(limites);
    vi.mocked(costsApi.ackAlert)
      .mockReset()
      .mockResolvedValue(alerta({ acknowledged_at: "x" }));
    vi.mocked(costsApi.setDefaultLimit).mockReset().mockResolvedValue(limites);
    vi.mocked(costsApi.setCompanyLimit).mockReset().mockResolvedValue(limites);
    vi.mocked(costsApi.clearCompanyLimit)
      .mockReset()
      .mockResolvedValue({ ...limites, companies: [] });
  });

  it("lista os alertas com o motivo escrito, marca como visto e mostra quem viu", async () => {
    await abrir("Alertas");
    const lista = await screen.findByRole("region", { name: "Alertas de consumo" });
    const tabela = (await within(lista).findByText("Cliente B")).closest("table") as HTMLElement;
    expect(within(tabela).getByText("Passou do teto")).toBeInTheDocument();
    expect(within(tabela).getByText(/teto R\$\s*100,00/)).toBeInTheDocument();
    expect(within(tabela).getByText(/\+80% \(limite 50%\)/)).toBeInTheDocument();
    expect(within(tabela).getByText("Visto por Fin")).toBeInTheDocument();
    expect(within(tabela).queryByRole("link", { name: "Cliente B" })).not.toBeInTheDocument();
    fireEvent.click(
      within(tabela).getByRole("button", { name: "Marcar como visto o alerta de Cliente A" })
    );
    await waitFor(() => expect(costsApi.ackAlert).toHaveBeenCalled());
    expect(vi.mocked(costsApi.ackAlert).mock.calls[0]![0]).toBe("al1");
  });

  it("tetos: valida e salva o padrão em reais; teto por cliente e volta ao padrão", async () => {
    await abrir("Alertas");
    const padrao = await screen.findByRole("form", { name: "Teto padrão" });
    expect(within(padrao).getByLabelText("Teto do mês (R$)")).toHaveValue("100,00");
    fireEvent.change(within(padrao).getByLabelText("Crescimento sobre o mês anterior (%)"), {
      target: { value: "0" },
    });
    fireEvent.click(within(padrao).getByRole("button", { name: "Salvar o padrão" }));
    expect(await within(padrao).findByText(/Crescimento inválido/)).toBeInTheDocument();
    expect(costsApi.setDefaultLimit).not.toHaveBeenCalled();

    fireEvent.change(within(padrao).getByLabelText("Teto do mês (R$)"), {
      target: { value: "1.500,50" },
    });
    fireEvent.change(within(padrao).getByLabelText("Crescimento sobre o mês anterior (%)"), {
      target: { value: "" },
    });
    fireEvent.click(within(padrao).getByRole("button", { name: "Salvar o padrão" }));
    await waitFor(() =>
      expect(vi.mocked(costsApi.setDefaultLimit).mock.calls[0]![0]).toEqual({
        limit: 1500.5,
        growth_pct: null,
        min_cost: 50,
      })
    );

    const cliente = screen.getByRole("form", { name: "Teto de um cliente" });
    await within(cliente).findByRole("option", { name: "Cliente A" });
    fireEvent.change(within(cliente).getByLabelText("Cliente do teto"), { target: { value: "a" } });
    fireEvent.change(within(cliente).getByLabelText("Teto (R$)"), { target: { value: "300" } });
    fireEvent.click(within(cliente).getByRole("button", { name: "Salvar" }));
    await waitFor(() =>
      expect(costsApi.setCompanyLimit).toHaveBeenCalledWith("a", { limit: 300, growth_pct: null })
    );

    fireEvent.click(screen.getByRole("button", { name: "Voltar Cliente B ao padrão" }));
    await waitFor(() => expect(vi.mocked(costsApi.clearCompanyLimit).mock.calls[0]![0]).toBe("b"));
    expect(await screen.findByText("Todos os clientes usam o padrão.")).toBeInTheDocument();
  });

  it("aba pelo endereço: /custos?aba=alertas abre os alertas", async () => {
    renderApp("/custos?aba=alertas");
    expect(await screen.findByRole("region", { name: "Alertas de consumo" })).toBeInTheDocument();
  });
});
