import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { partnersApi } from "@/api/partners";
import { staffApi, type StaffDashboard } from "@/api/staff";
import { setToken } from "@/lib/session";
import { partnerPanel, renderApp, staffPanel } from "@/test/render";

vi.mock("@/api/partners", () => ({ partnersApi: { me: vi.fn() } }));
vi.mock("@/api/staff", () => ({ staffApi: { dashboard: vi.fn() } }));

const linha = (id: string, name: string, direct: boolean, partner = "") => ({
  id,
  name,
  created_at: "2026-11-20T12:00:00Z",
  age_days: 6,
  partner,
  suspended: false,
  users: 1,
  logged: 0,
  channels: 0,
  connected: 0,
  meta: 0,
  assistants: 0,
  conversations: 0,
  steps: [{ label: "Admin entrou", done: false }],
  next: "Admin entrou",
  direct,
});

const painel = (withHealth: boolean): StaffDashboard => ({
  generated_at: "2026-11-26T15:00:00Z",
  ms: 120,
  ...(withHealth
    ? {
        health: {
          overall: "warn",
          counts: { ok: 5, warn: 1 },
          version: "v1",
          groups: [
            {
              group: "Infraestrutura",
              checks: [{ name: "Redis", status: "ok", value: "2 ms", detail: "" }],
            },
          ],
          queues: [],
        },
      }
    : {}),
  overview: { ok: false, ms: 3, error: "OperationalError: timeout" },
  partners: { ok: false, ms: 3, error: "x" },
  onboarding: {
    ok: true,
    ms: 10,
    data: {
      days: 60,
      steps_total: 4,
      stuck: 0,
      complete: 0,
      has_snapshot: true,
      rows: [
        linha("c1", "Loja Direta", true),
        linha("c2", "Loja do Parceiro", false, "Parceiro Alfa"),
      ],
      stalled: [],
    },
  },
});

beforeEach(() => {
  vi.mocked(staffApi.dashboard).mockReset();
  setToken("ag3s_teste");
});

describe("Visão AG3 (adendo lz)", () => {
  it("equipe AG3 vê os blocos; cliente de parceiro sem link; bloco fora não derruba a tela", async () => {
    vi.mocked(partnersApi.me).mockResolvedValue(staffPanel());
    vi.mocked(staffApi.dashboard).mockResolvedValue(painel(true));
    renderApp("/visao-ag3");
    expect(await screen.findByText(/No ar, com 1 ponto/)).toBeInTheDocument();
    expect(screen.getByText(/Visão geral indisponível: OperationalError/)).toBeInTheDocument();
    const tabela = screen.getByText("Loja Direta").closest("table") as HTMLElement;
    expect(within(tabela).getByRole("link", { name: "Loja Direta" })).toHaveAttribute(
      "href",
      "/clientes/c1"
    );
    expect(
      within(tabela).queryByRole("link", { name: "Loja do Parceiro" })
    ).not.toBeInTheDocument();
    expect(within(tabela).getByText("Parceiro Alfa")).toBeInTheDocument();
  });

  it("marketing dos clientes: o que olhar primeiro; bloco fora não derruba a tela (adendo nu)", async () => {
    vi.mocked(partnersApi.me).mockResolvedValue(staffPanel());
    const base = painel(false);
    vi.mocked(staffApi.dashboard).mockResolvedValue({
      ...base,
      marketing: {
        ok: true,
        ms: 4,
        data: {
          window_days: 7,
          problems: 1,
          ads_connected: 2,
          conversions_active: 1,
          rows: [
            {
              id: "c9",
              name: "Pixel Parado",
              partner: "",
              suspended: false,
              ads_connected: true,
              ads_account: "Conta Parada",
              ads_last_sync_at: "2026-12-04T10:00:00Z",
              ads_status: "ok",
              ads_health: "bloqueada",
              conv_active: true,
              conv_dataset: false,
              conv_sent: 0,
              conv_refused: 1,
              conv_skipped: 0,
              conv_stuck: 3,
              conv_last_sent_at: null,
              problems: ["sincronização parada", "3 conversão(ões) parada(s) na fila"],
              direct: true,
            },
            {
              id: "c8",
              name: "Em Dia",
              partner: "Parceiro Alfa",
              suspended: false,
              ads_connected: true,
              ads_account: "Conta Boa",
              ads_last_sync_at: "2026-12-07T10:00:00Z",
              ads_status: "ok",
              ads_health: "ok",
              conv_active: false,
              conv_dataset: false,
              conv_sent: 0,
              conv_refused: 0,
              conv_skipped: 0,
              conv_stuck: 0,
              conv_last_sent_at: null,
              problems: [],
              direct: false,
            },
          ],
        },
      },
    });
    renderApp("/visao-ag3");
    const tabela = (await screen.findByText("Pixel Parado")).closest("table") as HTMLElement;
    expect(within(tabela).getByRole("link", { name: "Pixel Parado" })).toHaveAttribute(
      "href",
      "/clientes/c9"
    );
    expect(within(tabela).getByText("conta bloqueada")).toBeInTheDocument();
    expect(within(tabela).getByText("sem dataset")).toBeInTheDocument();
    expect(within(tabela).getByText("3 conversão(ões) parada(s) na fila")).toBeInTheDocument();
    expect(within(tabela).queryByRole("link", { name: "Em Dia" })).not.toBeInTheDocument();
    expect(within(tabela).getByText("ok")).toBeInTheDocument();
  });

  it("custo de IA e voz por cliente: maior primeiro, divisão e recurso (adendo oe)", async () => {
    vi.mocked(partnersApi.me).mockResolvedValue(staffPanel());
    const custo = (
      id: string | null,
      name: string,
      direct: boolean,
      total: number,
      ia: number,
      voz: number,
      partner = ""
    ) => ({
      id,
      name,
      partner,
      suspended: false,
      currency: "USD",
      total,
      ia,
      voz,
      outros: 0,
      audio_minutes: voz ? 20 : 0,
      features: [
        {
          label: voz ? "Agente de voz (ligações)" : "Atendimento por IA",
          kind: voz ? ("voz" as const) : ("ia" as const),
          value: total,
        },
      ],
      direct,
    });
    vi.mocked(staffApi.dashboard).mockResolvedValue({
      ...painel(false),
      costs: {
        ok: true,
        ms: 6,
        data: {
          month: "2026-12-01",
          clients: 2,
          totals: [{ currency: "USD", total: 23.12, ia: 9.12, voz: 14, outros: 0 }],
          by_feature: [
            { label: "Agente de voz (ligações)", kind: "voz", currency: "USD", value: 14 },
            { label: "Atendimento por IA", kind: "ia", currency: "USD", value: 9.12 },
          ],
          rows: [
            custo("c7", "Clínica Voz", true, 14, 0, 14),
            custo("c6", "Loja Parceira", false, 9, 9, 0, "Parceiro Alfa"),
            custo(null, "Sem cliente (sistema)", false, 0.12, 0.12, 0),
          ],
        },
      },
    });
    renderApp("/visao-ag3");
    const quadro = await screen.findByRole("region", { name: "Custo de IA e voz no mês" });
    expect(within(quadro).getByText("US$ 23,12")).toBeInTheDocument();
    const divisao = within(quadro).getByRole("list", { name: "Divisão do custo" });
    expect(divisao).toHaveTextContent("IAUS$ 9,12(39%)");
    expect(divisao).toHaveTextContent("VozUS$ 14,00(61%)");

    const clientes = within(quadro).getByRole("list", { name: "Clientes com mais custo" });
    const itens = within(clientes).getAllByRole("listitem");
    expect(itens[0]).toHaveTextContent("Clínica Voz");
    expect(itens[0]).toHaveTextContent("61%");
    expect(within(clientes).getByRole("link", { name: "Clínica Voz" })).toHaveAttribute(
      "href",
      "/clientes/c7"
    );
    expect(within(clientes).queryByRole("link", { name: "Loja Parceira" })).not.toBeInTheDocument();
    expect(within(clientes).getByText("Parceiro Alfa")).toBeInTheDocument();
    expect(within(clientes).getByText("agentes do sistema")).toBeInTheDocument();
    const recursos = within(quadro).getByRole("list", { name: "Custo por recurso" });
    expect(within(recursos).getByText("Agente de voz (ligações)")).toBeInTheDocument();

    expect(within(quadro).queryByRole("table")).not.toBeInTheDocument();
    await userEvent.click(
      within(quadro).getByRole("button", { name: "Ver todos os clientes (3)" })
    );
    const tabela = within(quadro).getByRole("table");
    expect(within(tabela).getAllByRole("row")).toHaveLength(4);
    expect(within(quadro).getByRole("link", { name: "Abrir o Financeiro" })).toHaveAttribute(
      "href",
      "/custos"
    );
  });

  it("sem o bloco de custo (quem não é admin global nem financeiro), o quadro não aparece (adendo of)", async () => {
    vi.mocked(partnersApi.me).mockResolvedValue(staffPanel());
    vi.mocked(staffApi.dashboard).mockResolvedValue(painel(false));
    renderApp("/visao-ag3");
    expect(await screen.findByText("Loja Direta")).toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Custo de IA e voz no mês" })
    ).not.toBeInTheDocument();
  });

  it("alertas de consumo não vistos aparecem no quadro de custo com o atalho (adendo oi)", async () => {
    vi.mocked(partnersApi.me).mockResolvedValue(staffPanel());
    vi.mocked(staffApi.dashboard).mockResolvedValue({
      ...painel(false),
      costs: {
        ok: true,
        ms: 6,
        data: {
          alerts_open: 2,
          month: "2026-12-01",
          clients: 0,
          totals: [],
          by_feature: [],
          rows: [],
        },
      },
    });
    renderApp("/visao-ag3");
    const quadro = await screen.findByRole("region", { name: "Custo de IA e voz no mês" });
    expect(
      within(quadro).getByText("2 alertas de consumo não vistos neste mês")
    ).toBeInTheDocument();
    expect(within(quadro).getByRole("link", { name: "Ver os alertas" })).toHaveAttribute(
      "href",
      "/custos?aba=alertas"
    );
  });

  it("custo por cliente indisponível mostra o aviso sem derrubar a tela", async () => {
    vi.mocked(partnersApi.me).mockResolvedValue(staffPanel());
    vi.mocked(staffApi.dashboard).mockResolvedValue({
      ...painel(false),
      costs: { ok: false, ms: 3, error: "QueryCanceled" },
    });
    renderApp("/visao-ag3");
    expect(
      await screen.findByText(/Custo por cliente indisponível: QueryCanceled/)
    ).toBeInTheDocument();
    expect(screen.getByText("Loja Direta")).toBeInTheDocument();
  });

  it("marketing dos clientes indisponível mostra o aviso", async () => {
    vi.mocked(partnersApi.me).mockResolvedValue(staffPanel());
    vi.mocked(staffApi.dashboard).mockResolvedValue({
      ...painel(false),
      marketing: { ok: false, ms: 3, error: "QueryCanceled" },
    });
    renderApp("/visao-ag3");
    expect(
      await screen.findByText(/Marketing dos clientes indisponível: QueryCanceled/)
    ).toBeInTheDocument();
    expect(screen.getByText("Loja Direta")).toBeInTheDocument();
  });

  it("sem a saúde (N1), a seção não aparece", async () => {
    vi.mocked(partnersApi.me).mockResolvedValue(staffPanel({ support_level: "n1" }));
    vi.mocked(staffApi.dashboard).mockResolvedValue(painel(false));
    renderApp("/visao-ag3");
    expect(await screen.findByText("Loja Direta")).toBeInTheDocument();
    expect(screen.queryByText("Saúde do sistema")).not.toBeInTheDocument();
  });

  it("parceiro volta para a carteira", async () => {
    vi.mocked(partnersApi.me).mockResolvedValue(partnerPanel());
    renderApp("/visao-ag3");
    await screen.findByRole("navigation", { name: "Menu" });
    expect(screen.queryByRole("link", { name: "Visão AG3" })).not.toBeInTheDocument();
    expect(staffApi.dashboard).not.toHaveBeenCalled();
  });

  it("botão Atualizar força novo retrato e exibe versão de saúde", async () => {
    vi.mocked(partnersApi.me).mockResolvedValue(staffPanel());
    vi.mocked(staffApi.dashboard).mockResolvedValue(painel(true));
    renderApp("/visao-ag3");
    const user = userEvent.setup();

    expect(await screen.findByText("v1")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Atualizar" }));
    await waitFor(() => expect(staffApi.dashboard).toHaveBeenCalledWith(true));
  });
});
