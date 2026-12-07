import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { costsApi } from "@/api/costs";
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

async function abrir(aba: "Por cliente e provedor" | "Fatura OpenAI e registros") {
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
