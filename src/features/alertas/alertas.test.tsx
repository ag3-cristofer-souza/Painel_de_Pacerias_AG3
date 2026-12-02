import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { alertsApi, partnersApi, type Alert, type CompanyDetail } from "@/api/partners";
import { setToken } from "@/lib/session";
import { partnerPanel, renderApp } from "@/test/render";

vi.mock("@/api/audit", () => ({
  auditApi: {
    list: vi.fn(async () => ({ data: [], total: 0, page: 1, limit: 50 })),
    export: vi.fn(),
  },
}));
vi.mock("@/api/billing", () => ({
  billingApi: {
    get: vi.fn().mockResolvedValue({
      company: { id: "c1", name: "Loja Azul" },
      enrolled: false,
      auto_suspend: true,
      suspended: false,
      suspended_by_billing: false,
      summary: "Vencimento ainda não informado.",
      timeline: [],
      history: [],
    }),
  },
}));
vi.mock("@/api/partners", () => ({
  alertsApi: { list: vi.fn(), acknowledge: vi.fn() },
  partnersApi: { me: vi.fn(), portfolio: vi.fn(), company: vi.fn() },
}));

const alerta = (overrides: Partial<Alert> = {}): Alert => ({
  id: "a1",
  company_id: "c1",
  company_name: "Loja Azul",
  kind: "channel_down",
  kind_label: "Canal desconectado",
  severity: "danger",
  state: "open",
  title: "Canal Vendas desconectado",
  opened_at: "2026-11-18T15:00:00Z",
  last_seen_at: "2026-11-18T15:30:00Z",
  ...overrides,
});

const usage = {
  users_active: 1,
  channels: 1,
  meta_channels: 0,
  conversations: 10,
  usage_cost: {},
  usage_audio_seconds: 0,
};

beforeEach(() => {
  vi.mocked(partnersApi.me).mockReset().mockResolvedValue(partnerPanel());
  vi.mocked(alertsApi.list)
    .mockReset()
    .mockResolvedValue({ data: [alerta()], count: 1 });
  vi.mocked(alertsApi.acknowledge).mockReset();
  setToken("ag3s_teste");
});

describe("alertas", () => {
  it("lista os ativos com o cliente e marca como visto", async () => {
    vi.mocked(alertsApi.acknowledge).mockResolvedValue(alerta({ state: "acknowledged" }));
    renderApp("/alertas");
    const user = userEvent.setup();
    expect(await screen.findByText("Canal Vendas desconectado")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Loja Azul" })).toHaveAttribute("href", "/clientes/c1");
    expect(alertsApi.list).toHaveBeenCalledWith({ state: "active" });

    vi.mocked(alertsApi.list).mockResolvedValue({
      data: [
        alerta({
          state: "acknowledged",
          acknowledged_at: "2026-11-18T16:00:00Z",
          acknowledged_by_name: "Dona Parceira",
        }),
      ],
      count: 1,
    });
    await user.click(screen.getByRole("button", { name: "Já vi" }));
    await waitFor(() => expect(alertsApi.acknowledge).toHaveBeenCalledWith("a1"));
    expect(await screen.findByText("Já visto")).toBeInTheDocument();
    expect(screen.getByText(/por Dona Parceira/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Já vi" })).not.toBeInTheDocument();
  });

  it("aba de resolvidos e lista vazia", async () => {
    renderApp("/alertas");
    const user = userEvent.setup();
    await screen.findByText("Canal Vendas desconectado");
    vi.mocked(alertsApi.list).mockResolvedValue({ data: [], count: 0 });
    await user.click(screen.getByRole("tab", { name: "Resolvidos" }));
    expect(await screen.findByText("Nenhum alerta resolvido")).toBeInTheDocument();
    expect(alertsApi.list).toHaveBeenLastCalledWith({ state: "resolved" });
  });

  it("quem só visualiza não vê o botão", async () => {
    vi.mocked(partnersApi.me).mockResolvedValue(
      partnerPanel({ member_role: "viewer", can_admin_workspaces: false })
    );
    renderApp("/alertas");
    expect(await screen.findByText("Canal Vendas desconectado")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Já vi" })).not.toBeInTheDocument();
  });

  it("a tela do cliente mostra os alertas ativos dele", async () => {
    const detalhe: CompanyDetail = {
      id: "c1",
      name: "Loja Azul",
      created_at: "2026-03-10T12:00:00Z",
      plan: { name: "Pro", status: "active" },
      usage,
      health: { score: 70, alerts: 1, danger: 1 },
      history: [],
      users: [],
      alerts: [alerta()],
    };
    vi.mocked(partnersApi.company).mockResolvedValue(detalhe);
    renderApp("/clientes/c1");
    const titulo = await screen.findByRole("heading", { name: "Alertas" });
    const secao = titulo.closest("section") as HTMLElement;
    expect(within(secao).getByText("Canal Vendas desconectado")).toBeInTheDocument();
    expect(within(secao).queryByRole("link", { name: "Loja Azul" })).not.toBeInTheDocument();
  });

  it("agrupa alertas por tipo e permite recolher e expandir cada grupo", async () => {
    vi.mocked(alertsApi.list).mockResolvedValue({
      data: [
        alerta({
          id: "a1",
          kind: "meta_restricted",
          kind_label: "Conta Meta com envio restrito",
          company_id: "c1",
          company_name: "Costacont",
          title: "Conta Meta Costacont: envio bloqueada",
        }),
        alerta({
          id: "a2",
          kind: "meta_restricted",
          kind_label: "Conta Meta com envio restrito",
          company_id: "c2",
          company_name: "Geon AI",
          title: "Conta Meta Geon AI: envio bloqueada",
        }),
        alerta({
          id: "a3",
          kind: "no_access",
          kind_label: "Sem acesso",
          severity: "warning",
          company_id: "c3",
          company_name: "Loja Verde",
          title: "Ninguém entra há 10 dias",
        }),
      ],
      count: 3,
    });

    renderApp("/alertas");
    const user = userEvent.setup();

    const metaHeading = await screen.findByRole("heading", {
      name: "Conta Meta com envio restrito",
    });
    const metaSection = metaHeading.closest("section") as HTMLElement;
    expect(within(metaSection).getByText("2 alertas · 2 clientes")).toBeInTheDocument();
    expect(
      within(metaSection).getByText("Conta Meta Costacont: envio bloqueada")
    ).toBeInTheDocument();
    expect(
      within(metaSection).getByText("Conta Meta Geon AI: envio bloqueada")
    ).toBeInTheDocument();

    const semAcessoHeading = screen.getByRole("heading", { name: "Sem acesso" });
    const semAcessoSection = semAcessoHeading.closest("section") as HTMLElement;
    expect(within(semAcessoSection).getByText("1 alerta · 1 cliente")).toBeInTheDocument();

    const metaToggle = within(metaSection).getByRole("button", {
      name: /Conta Meta com envio restrito/,
    });
    expect(metaToggle).toHaveAttribute("aria-expanded", "true");
    await user.click(metaToggle);
    expect(metaToggle).toHaveAttribute("aria-expanded", "false");
    expect(
      within(metaSection).queryByText("Conta Meta Costacont: envio bloqueada")
    ).not.toBeInTheDocument();

    await user.click(metaToggle);
    expect(metaToggle).toHaveAttribute("aria-expanded", "true");
    expect(
      within(metaSection).getByText("Conta Meta Costacont: envio bloqueada")
    ).toBeInTheDocument();
  });

  it("filtra localmente entre não vistos, já vistos e busca por texto", async () => {
    vi.mocked(alertsApi.list).mockResolvedValue({
      data: [
        alerta({
          id: "a1",
          state: "open",
          company_name: "Costacont",
          title: "Envio bloqueado",
        }),
        alerta({
          id: "a2",
          state: "acknowledged",
          company_name: "Geon AI",
          title: "Canal instável",
          acknowledged_at: "2026-11-18T16:00:00Z",
        }),
      ],
      count: 2,
    });

    renderApp("/alertas");
    const user = userEvent.setup();

    expect(await screen.findByText("Envio bloqueado")).toBeInTheDocument();
    expect(screen.getByText("Canal instável")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Não vistos" }));
    expect(screen.getByText("Envio bloqueado")).toBeInTheDocument();
    expect(screen.queryByText("Canal instável")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Já vistos" }));
    expect(screen.queryByText("Envio bloqueado")).not.toBeInTheDocument();
    expect(screen.getByText("Canal instável")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Todos" }));
    await user.type(screen.getByLabelText("Filtrar alertas"), "Costacont");
    expect(screen.getByText("Envio bloqueado")).toBeInTheDocument();
    expect(screen.queryByText("Canal instável")).not.toBeInTheDocument();
  });

  it("divide alertas graves e de atenção em seções recolhíveis", async () => {
    vi.mocked(alertsApi.list).mockResolvedValue({
      data: [
        alerta({
          id: "a1",
          kind: "meta_restricted",
          kind_label: "Conta Meta com envio restrito",
          severity: "danger",
          title: "Envio Meta bloqueado",
        }),
        alerta({
          id: "a2",
          kind: "no_access",
          kind_label: "Sem acesso",
          severity: "warning",
          title: "Sem acesso há 7 dias",
        }),
      ],
      count: 2,
    });

    renderApp("/alertas");
    const user = userEvent.setup();

    const gravesToggle = await screen.findByRole("button", { name: /Graves/ });
    const atencaoToggle = screen.getByRole("button", { name: /Atenção/ });
    expect(gravesToggle).toHaveAttribute("aria-expanded", "true");
    expect(atencaoToggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Envio Meta bloqueado")).toBeInTheDocument();
    expect(screen.getByText("Sem acesso há 7 dias")).toBeInTheDocument();

    await user.click(gravesToggle);
    expect(gravesToggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("Envio Meta bloqueado")).not.toBeInTheDocument();
    expect(screen.getByText("Sem acesso há 7 dias")).toBeInTheDocument();

    await user.click(gravesToggle);
    expect(gravesToggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Envio Meta bloqueado")).toBeInTheDocument();
  });

  it("limita grupos grandes aos primeiros 5 alertas e expande com Mostrar mais", async () => {
    const items = Array.from({ length: 7 }, (_, i) =>
      alerta({
        id: `a${i + 1}`,
        company_id: `c${i + 1}`,
        company_name: `Empresa ${i + 1}`,
        title: `Canal ${i + 1} desconectado`,
      })
    );
    vi.mocked(alertsApi.list).mockResolvedValue({ data: items, count: 7 });

    renderApp("/alertas");
    const user = userEvent.setup();

    expect(await screen.findByText("Canal 1 desconectado")).toBeInTheDocument();
    expect(screen.getByText("Canal 5 desconectado")).toBeInTheDocument();
    expect(screen.queryByText("Canal 6 desconectado")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Mostrar mais 2 alertas" }));
    expect(screen.getByText("Canal 6 desconectado")).toBeInTheDocument();
    expect(screen.getByText("Canal 7 desconectado")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Mostrar menos" }));
    expect(screen.queryByText("Canal 6 desconectado")).not.toBeInTheDocument();
  });
});
