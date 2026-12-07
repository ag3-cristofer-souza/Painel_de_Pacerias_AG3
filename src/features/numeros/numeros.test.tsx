import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { partnersApi, type CompanyDetail } from "@/api/partners";
import { voiceNumbersApi, type NumberRequest } from "@/api/voiceNumbers";
import { localIsoDate } from "@/lib/format";
import { setToken } from "@/lib/session";
import { partnerPanel, renderApp, staffPanel } from "@/test/render";

vi.mock("@/api/audit", () => ({
  auditApi: { list: vi.fn(async () => ({ data: [], total: 0, page: 1, limit: 50 })) },
}));
vi.mock("@/api/asaas", () => ({ asaasApi: { get: vi.fn(() => new Promise(() => {})) } }));
vi.mock("@/api/billing", () => ({ billingApi: { get: vi.fn(() => new Promise(() => {})) } }));
vi.mock("@/api/partners", () => ({
  alertsApi: { list: vi.fn(), acknowledge: vi.fn() },
  partnersApi: { me: vi.fn(), company: vi.fn(), setCompanyStatus: vi.fn() },
}));
vi.mock("@/api/voiceNumbers", async (orig) => ({
  ...(await orig<typeof import("@/api/voiceNumbers")>()),
  voiceNumbersApi: {
    available: vi.fn(),
    list: vi.fn(),
    request: vi.fn(),
    cancel: vi.fn(),
    release: vi.fn(),
  },
}));

const usage = {
  users_active: 1,
  channels: 1,
  meta_channels: 0,
  conversations: 10,
  usage_cost: { USD: 1 },
  usage_audio_seconds: 0,
};
const loja: CompanyDetail = {
  id: "c1",
  name: "Loja Azul",
  created_at: "2026-03-10T12:00:00Z",
  plan: { name: "Pro", status: "active" },
  usage,
  history: [],
  users: [],
};

const pedido = (overrides: Partial<NumberRequest> = {}): NumberRequest => ({
  id: "r1",
  company_id: "c1",
  phone_number: "+5511912340001",
  number_type: "mobile",
  country: "BR",
  locality: "São Paulo",
  monthly_price_cents: 9990,
  status: "pending",
  requested_at: "2026-12-02T12:00:00Z",
  ...overrides,
});

beforeEach(() => {
  vi.mocked(partnersApi.company).mockReset().mockResolvedValue(loja);
  vi.mocked(voiceNumbersApi.list).mockReset().mockResolvedValue({ data: [], billing: "automatic" });
  vi.mocked(voiceNumbersApi.available).mockReset();
  vi.mocked(voiceNumbersApi.request).mockReset();
  vi.mocked(voiceNumbersApi.cancel).mockReset();
  vi.mocked(voiceNumbersApi.release).mockReset();
  setToken("ag3s_teste");
});

describe("Números de voz no Painel (onda 8, adendo mv)", () => {
  it("o financeiro busca um número, digita o preço e pede ao cliente", async () => {
    vi.mocked(partnersApi.me).mockResolvedValue(
      staffPanel({ support_level: "financeiro", can_see_costs: true })
    );
    vi.mocked(voiceNumbersApi.available).mockResolvedValue([
      { phone_number: "+5511912340001", locality: "São Paulo", region: "SP" },
      { phone_number: "+5511912340002", locality: null, region: null },
    ]);
    vi.mocked(voiceNumbersApi.request).mockResolvedValue(pedido());
    const user = userEvent.setup();
    renderApp("/clientes/c1");

    const secao = (await screen.findByRole("heading", { name: "Números de voz" })).closest(
      "section"
    ) as HTMLElement;
    expect(await within(secao).findByText(/Nenhum número pedido/)).toBeInTheDocument();
    await user.click(within(secao).getByRole("button", { name: "Pedir número" }));
    await user.selectOptions(within(secao).getByLabelText("Tipo de número"), "mobile");
    await user.type(within(secao).getByLabelText("DDD"), "11");
    await user.click(within(secao).getByRole("button", { name: "Buscar" }));
    expect(voiceNumbersApi.available).toHaveBeenCalledWith({ kind: "mobile", ddd: "11" });

    await user.click(await within(secao).findByRole("radio", { name: /\+5511912340001/ }));
    expect(within(secao).getByText(/assinatura própria no Asaas/)).toBeInTheDocument();
    const pedir = within(secao).getByRole("button", { name: "Pedir ao cliente" });
    expect(pedir).toBeDisabled();
    await user.type(within(secao).getByLabelText("Preço mensal ao cliente (R$)"), "99,90");
    vi.mocked(voiceNumbersApi.list).mockResolvedValue({ data: [pedido()], billing: "automatic" });
    await user.click(pedir);

    expect(voiceNumbersApi.request).toHaveBeenCalledWith("c1", {
      phone_number: "+5511912340001",
      number_type: "mobile",
      monthly_price_cents: 9990,
      locality: "São Paulo",
      region: "SP",
    });
    expect(await within(secao).findByText("Aguardando o cliente")).toBeInTheDocument();
    expect(within(secao).getByText(/R\$\s99,90\/mês/)).toBeInTheDocument();
  });

  it("retira o pedido pendente e libera o número comprado com confirmação", async () => {
    vi.mocked(partnersApi.me).mockResolvedValue(
      staffPanel({ support_level: "n3", can_see_costs: false, can_order_numbers: true })
    );
    vi.mocked(voiceNumbersApi.list).mockResolvedValue({
      billing: "manual",
      data: [
        pedido(),
        pedido({
          id: "r2",
          phone_number: "+5521912340002",
          status: "purchased",
          decided_at: "2026-12-02T13:00:00Z",
        }),
        pedido({
          id: "r3",
          phone_number: "+5531912340003",
          status: "failed",
          error: "Indisponível",
        }),
      ],
    });
    vi.mocked(voiceNumbersApi.cancel).mockResolvedValue(pedido({ status: "canceled" }));
    vi.mocked(voiceNumbersApi.release).mockResolvedValue(pedido({ id: "r2", status: "released" }));
    const user = userEvent.setup();
    renderApp("/clientes/c1");

    const secao = (await screen.findByRole("heading", { name: "Números de voz" })).closest(
      "section"
    ) as HTMLElement;
    expect(await within(secao).findByText("Indisponível")).toBeInTheDocument();
    expect(within(secao).getByText("Compra falhou")).toBeInTheDocument();
    await user.click(within(secao).getByRole("button", { name: "Retirar pedido" }));
    expect(voiceNumbersApi.cancel).toHaveBeenCalledWith("c1", "r1");

    await user.click(within(secao).getByRole("button", { name: "Liberar número" }));
    expect(within(secao).getByText(/volta para a Twilio/)).toBeInTheDocument();
    await user.click(within(secao).getByRole("button", { name: "Confirmar liberação" }));
    expect(voiceNumbersApi.release).toHaveBeenCalledWith("c1", "r2");
  });

  it("N1 e parceiro não veem a seção", async () => {
    for (const panel of [
      staffPanel({ support_level: "n1", can_see_costs: false }),
      partnerPanel(),
    ]) {
      vi.mocked(partnersApi.me).mockResolvedValue(panel);
      const { unmount } = renderApp("/clientes/c1");
      await screen.findByRole("heading", { name: "Loja Azul" });
      expect(screen.queryByRole("heading", { name: "Números de voz" })).not.toBeInTheDocument();
      unmount();
    }
    expect(voiceNumbersApi.list).not.toHaveBeenCalled();
  });
});

describe("Inativação: números de voz (onda 9, adendo mw)", () => {
  it("suspender por falta de pagamento manda a opção ao servidor", async () => {
    vi.mocked(partnersApi.me).mockResolvedValue(
      staffPanel({ support_level: "financeiro", can_see_costs: true, can_suspend: true })
    );
    vi.mocked(partnersApi.setCompanyStatus).mockResolvedValue(loja);
    const user = userEvent.setup();
    renderApp("/clientes/c1");
    await user.click(await screen.findByRole("button", { name: "Suspender cliente" }));
    await user.type(screen.getByLabelText("Motivo da suspensão"), "boleto vencido");
    await user.click(screen.getByRole("checkbox", { name: /Por falta de pagamento/ }));
    await user.click(screen.getByRole("button", { name: "Confirmar suspensão" }));
    await waitFor(() =>
      expect(partnersApi.setCompanyStatus).toHaveBeenCalledWith(
        "c1",
        "suspended",
        "boleto vencido",
        true
      )
    );
  });

  it("cliente suspenso mostra a contagem até os números saírem", async () => {
    vi.mocked(partnersApi.me).mockResolvedValue(
      staffPanel({
        support_level: "n3",
        can_see_costs: false,
        can_order_numbers: true,
        can_suspend: true,
      })
    );
    vi.mocked(partnersApi.company).mockResolvedValue({
      ...loja,
      plan: { name: "Pro", status: "suspended" },
      voice_release: { release_on: localIsoDate(3), numbers: ["+5511912340001"] },
    });
    renderApp("/clientes/c1");
    const aviso = await screen.findByText(/Número de voz será liberado em 3 dias/);
    expect(aviso.closest("div")).toHaveTextContent("+5511912340001");
    expect(aviso.closest("div")).toHaveTextContent("Reativar antes cancela");
  });
});
