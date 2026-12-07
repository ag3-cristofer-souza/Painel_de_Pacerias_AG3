import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { costsApi } from "@/api/costs";
import { partnersApi } from "@/api/partners";
import { setToken } from "@/lib/session";
import { partnerPanel, renderApp, staffPanel } from "@/test/render";

vi.mock("@/api/partners", () => ({ partnersApi: { me: vi.fn() } }));
vi.mock("@/api/costs", async (orig) => ({
  ...(await orig<typeof import("@/api/costs")>()),
  costsApi: { summary: vi.fn(), byCompany: vi.fn(), exchangeRate: vi.fn() },
}));

const resumo = {
  total_cost: 12.5,
  by_provider: { openai: 10, twilio: 2.5 },
  by_category: { ai_llm: 10, voice: 2.5, whatsapp: 0, data_enrichment: 0, other: 0 },
  total_calls: 3,
  total_minutes: 7.6,
  total_messages: 40,
  total_tokens: 120000,
  unpriced_records: 0,
  unattributed_cost: 0,
  currency: "USD",
};

beforeEach(() => {
  vi.mocked(costsApi.summary).mockReset().mockResolvedValue(resumo);
  vi.mocked(costsApi.byCompany)
    .mockReset()
    .mockResolvedValue([
      {
        company_id: "c1",
        company_name: "Loja Direta",
        total_cost: 10,
        by_provider: { openai: 10 },
      },
      { company_id: "unknown", total_cost: 2.5, by_provider: { twilio: 2.5 } },
    ]);
  vi.mocked(costsApi.exchangeRate)
    .mockReset()
    .mockResolvedValue({ status: "ok", rate: 5, quoted_at: null, source: "BCB" });
  setToken("ag3s_teste");
});

describe("Custos (onda 7, adendo mu)", () => {
  it("financeiro vê os custos em dólar e em reais, com o aviso de estimativa, e o menu enxuto", async () => {
    vi.mocked(partnersApi.me).mockResolvedValue(
      staffPanel({ support_level: "financeiro", can_see_costs: true, can_suspend: true })
    );
    renderApp("/custos");
    const tabela = (await screen.findByText("Loja Direta")).closest("table") as HTMLElement;
    expect(within(tabela).getByText("Sem cliente")).toBeInTheDocument();
    expect(within(tabela).getByText(/50,00/)).toBeInTheDocument(); // US$ 10 × 5
    expect(screen.getByRole("note")).toHaveTextContent(
      "Valores estimados. O valor real será informado na cobrança."
    );
    const menu = screen.getByRole("navigation", { name: "Menu" });
    expect(within(menu).getByRole("link", { name: "Financeiro" })).toBeInTheDocument();
    expect(within(menu).getByRole("link", { name: "Mensalidades em atraso" })).toBeInTheDocument();
    for (const fechado of [
      "Chamados",
      "Alertas",
      "Relatórios de SLA",
      "Auditoria",
      "Artigos de ajuda",
    ]) {
      expect(within(menu).queryByRole("link", { name: fechado })).not.toBeInTheDocument();
    }
  });

  it("sem câmbio, só em dólar", async () => {
    vi.mocked(partnersApi.me).mockResolvedValue(
      staffPanel({ support_level: "n2", can_see_costs: true }) // admin global (N2 + superusuário)
    );
    vi.mocked(costsApi.exchangeRate).mockResolvedValue({
      status: "unavailable",
      rate: null,
      quoted_at: null,
      source: "BCB",
    });
    renderApp("/custos");
    expect(await screen.findByText(/Câmbio indisponível agora/)).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Menu" })).toHaveTextContent("Chamados");
  });

  it("o consumo na chave própria dos clientes aparece à parte, fora do total (onda 7a, adendo na)", async () => {
    vi.mocked(partnersApi.me).mockResolvedValue(
      staffPanel({ support_level: "financeiro", can_see_costs: true })
    );
    vi.mocked(costsApi.summary).mockResolvedValue({ ...resumo, client_paid_cost: 4 });
    renderApp("/custos");
    expect(await screen.findByText(/Consumo na chave própria dos clientes/)).toHaveTextContent(
      /US\$\s*4,00.*R\$\s*20,00.*quem paga é o cliente/
    );
  });

  it("N1, N3 e parceiro não veem a tela (adendo of: o N3 saiu)", async () => {
    for (const panel of [
      staffPanel({ support_level: "n1", can_see_costs: false }),
      staffPanel({ support_level: "n3", can_see_costs: false, can_order_numbers: true }),
      partnerPanel(),
    ]) {
      vi.mocked(partnersApi.me).mockResolvedValue(panel);
      const { unmount } = renderApp("/custos");
      await screen.findByRole("navigation", { name: "Menu" });
      expect(screen.queryByRole("link", { name: "Financeiro" })).not.toBeInTheDocument();
      unmount();
    }
    expect(costsApi.summary).not.toHaveBeenCalled();
  });
});
