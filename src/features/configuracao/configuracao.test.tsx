import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { partnersApi } from "@/api/partners";
import { workspaceConfigApi, type Courtesies, type CompanyPages } from "@/api/workspaceConfig";
import { setToken } from "@/lib/session";
import { partnerPanel, renderApp } from "@/test/render";

vi.mock("@/api/partners", () => ({
  alertsApi: { list: vi.fn(), acknowledge: vi.fn() },
  partnersApi: { me: vi.fn(), company: vi.fn() },
}));
vi.mock("@/api/workspaceConfig", () => ({
  workspaceConfigApi: {
    courtesies: vi.fn(),
    setCourtesy: vi.fn(),
    removeCourtesy: vi.fn(),
    pages: vi.fn(),
    setUserPages: vi.fn(),
    setDefaultPages: vi.fn(),
  },
}));

const cortesias = (): Courtesies => ({
  plan_key: "essentials",
  plan_name: "Essentials",
  items: [
    { key: "screen.lists", label: "Listas", kind: "screen", in_plan: false, effective: false },
    {
      key: "screen.flows",
      label: "Fluxos",
      kind: "screen",
      in_plan: false,
      effective: true,
      override: { value: true, reason: "implantação", expires_at: null },
    },
    { key: "limit.users", label: "Usuários", kind: "limit", in_plan: 1, effective: 1 },
  ],
});

const paginas = (): CompanyPages => ({
  catalog: [
    { key: "inbox", label: "Atendimento", category: null },
    { key: "users", label: "Usuários", category: null },
  ],
  default_manager: { inbox: true, users: true },
  users: [
    {
      user_id: "u2",
      full_name: "Beto",
      email: "beto@loja.com",
      role: "operator",
      is_owner: false,
      page_access: { inbox: false },
    },
  ],
});

beforeEach(() => {
  vi.mocked(partnersApi.me).mockReset().mockResolvedValue(partnerPanel());
  vi.mocked(partnersApi.company)
    .mockReset()
    .mockResolvedValue({
      id: "c1",
      name: "Loja Azul",
      created_at: "2026-03-10T12:00:00Z",
      plan: { status: "active" },
      usage: {
        users_active: 1,
        channels: 1,
        meta_channels: 0,
        conversations: 0,
        usage_cost: {},
        usage_audio_seconds: 0,
      },
      history: [],
      users: [],
    });
  for (const fn of Object.values(workspaceConfigApi)) vi.mocked(fn).mockReset();
  vi.mocked(workspaceConfigApi.courtesies).mockResolvedValue(cortesias());
  vi.mocked(workspaceConfigApi.pages).mockResolvedValue(paginas());
  setToken("ag3s_teste");
});

describe("configuração do workspace (plano de papéis, onda 3a)", () => {
  it("libera uma tela como cortesia, com motivo, e retira outra", async () => {
    renderApp("/clientes/c1/configuracao");
    const user = userEvent.setup();
    const listas = (await screen.findByText("Listas")).closest("li") as HTMLElement;
    expect(within(listas).getByText("No plano: não · Agora: não")).toBeInTheDocument();
    await user.click(within(listas).getByRole("button", { name: "Liberar como cortesia" }));
    const liberar = within(listas).getByRole("button", { name: "Liberar" });
    expect(liberar).toBeDisabled(); // sem motivo, não libera
    await user.type(within(listas).getByLabelText("Motivo"), "teste do cliente");
    await user.click(liberar);
    await waitFor(() =>
      expect(workspaceConfigApi.setCourtesy).toHaveBeenCalledWith("c1", "screen.lists", {
        value: true,
        reason: "teste do cliente",
      })
    );

    const fluxos = screen.getByText("Fluxos").closest("li") as HTMLElement;
    await user.click(within(fluxos).getByRole("button", { name: "Retirar cortesia" }));
    await waitFor(() =>
      expect(workspaceConfigApi.removeCourtesy).toHaveBeenCalledWith("c1", "screen.flows")
    );
  });

  it("ajusta um limite", async () => {
    renderApp("/clientes/c1/configuracao");
    const user = userEvent.setup();
    const usuarios = (await screen.findByText("Usuários")).closest("li") as HTMLElement;
    await user.click(within(usuarios).getByRole("button", { name: "Ajustar limite" }));
    const campo = within(usuarios).getByLabelText("Novo limite (vazio = sem limite)");
    await user.clear(campo);
    await user.type(campo, "5");
    await user.type(within(usuarios).getByLabelText("Motivo"), "pacote");
    await user.click(within(usuarios).getByRole("button", { name: "Salvar limite" }));
    await waitFor(() =>
      expect(workspaceConfigApi.setCourtesy).toHaveBeenCalledWith("c1", "limit.users", {
        value: 5,
        reason: "pacote",
      })
    );
  });

  it("páginas: operador não recebe Usuários; o padrão do gestor salva à parte", async () => {
    renderApp("/clientes/c1/configuracao");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("tab", { name: "Permissões" }));
    await user.click(await screen.findByRole("button", { name: "Salvar páginas" }));
    await waitFor(() =>
      expect(workspaceConfigApi.setDefaultPages).toHaveBeenCalledWith("c1", {
        inbox: true,
        users: true,
      })
    );

    await user.selectOptions(screen.getByLabelText("Pessoa"), "u2");
    expect(screen.getByRole("checkbox", { name: "Usuários" })).toBeDisabled();
    await user.click(screen.getByRole("checkbox", { name: "Atendimento" }));
    await user.click(screen.getByRole("button", { name: "Salvar páginas" }));
    await waitFor(() =>
      expect(workspaceConfigApi.setUserPages).toHaveBeenCalledWith("c1", "u2", { inbox: true })
    );
  });
});
