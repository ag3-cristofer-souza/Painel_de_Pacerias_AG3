import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { partnersApi } from "@/api/partners";
import {
  workspaceConfigApi,
  type Channel,
  type Courtesies,
  type CompanyPages,
} from "@/api/workspaceConfig";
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
    channels: vi.fn(),
    setCredentials: vi.fn(),
    webhooks: vi.fn(),
    reconfigureWebhooks: vi.fn(),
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

const canais = (): Channel[] => [
  {
    id: "ch1",
    display_name: "Vendas",
    provider: "zapi",
    status: "connected",
    number: "5511900000001",
    official: false,
    credentials: { instance_token: "••••1234", client_token: "••••9876" },
    fornecedor: { nome: "Wafly", id: "W123", nome_interno: "vendas-lo" },
    detalhes: {
      criado_em: "2026-11-13T17:05:00Z",
      perfil: "Loja Azul Vendas",
      telefone_conectado: null,
      assistente: { id: "a1", nome: "Atendente" },
      ia_em_novas_conversas: true,
      operadores: ["Ana", "Beto"],
      equipe: null,
      compartilhado: false,
      travado_cobranca_em: null,
      sincronizado_em: null,
      erro_sincronizacao: null,
      avisos: [
        {
          title: "Credencial recusada",
          action: "Troque o token",
          ref: "AB12CD34",
          opened_at: "2026-12-09T12:00:00Z",
        },
      ],
    },
  },
  {
    id: "ch2",
    display_name: "Oficial",
    provider: "meta",
    status: "connected",
    number: null,
    official: true,
    meta: {
      waba_id: "WABA1",
      phone_number_id: "PN1",
      verified_name: "Loja Azul",
      display_phone_number: "+55 11 90000-0002",
      webhook_url: "https://api.ag3system.com/api/v1/inbound/meta",
      webhook_subscribed: true,
      webhook_subscribed_at: null,
      quality_rating: "GREEN",
      messaging_limit: "TIER_1K",
      mode: "coexistence",
      saude: {
        situacao: "limitada",
        rotulo: "Limitada",
        problemas: [
          {
            codigo: 141010,
            titulo: "Empresa sem verificação",
            acao: "Verifique a empresa",
            gravidade: "limitada",
          },
        ],
      },
      saude_em: "2026-12-09T12:00:00Z",
    },
  },
];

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
  vi.mocked(workspaceConfigApi.channels).mockResolvedValue(canais());
  vi.mocked(workspaceConfigApi.setCredentials).mockResolvedValue(canais()[0]!);
  vi.mocked(workspaceConfigApi.reconfigureWebhooks).mockResolvedValue();
  vi.mocked(workspaceConfigApi.webhooks).mockResolvedValue({
    destino: "https://api.ag3system.com/api/v1/inbound/zapi",
    ok: true,
    verificavel: true,
    campos: { recebidas: "ok" },
    pendentes: [],
    notifica_enviadas_por_mim: true,
    provedor: "zapi",
  });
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

  it("canais: troca a credencial, reconfigura os webhooks e mostra a Webhook & Segurança da Meta", async () => {
    renderApp("/clientes/c1/configuracao");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("tab", { name: "Canais" }));
    const vendas = await screen.findByRole("region", { name: "Vendas" });
    const salvar = within(vendas).getByRole("button", { name: "Salvar credencial" });
    expect(salvar).toBeDisabled(); // nada preenchido, nada para trocar
    expect(within(vendas).getByLabelText("Token da instância")).toHaveAttribute(
      "placeholder",
      "Configurado ••••1234 — preencha só para trocar"
    );
    await user.type(within(vendas).getByLabelText("Token da instância"), "token-novo");
    await user.click(salvar);
    await waitFor(() =>
      expect(workspaceConfigApi.setCredentials).toHaveBeenCalledWith("c1", "ch1", {
        instance_token: "token-novo",
      })
    );

    await user.click(within(vendas).getByRole("button", { name: "Reconfigurar webhooks" }));
    await waitFor(() =>
      expect(workspaceConfigApi.reconfigureWebhooks).toHaveBeenCalledWith("c1", "ch1")
    );
    expect(await within(vendas).findByText("Todos apontam para cá")).toBeInTheDocument();

    const oficial = screen.getByRole("region", { name: "Oficial" });
    expect(within(oficial).getByText("Assinado")).toBeInTheDocument();
    expect(
      within(oficial).getByText("https://api.ag3system.com/api/v1/inbound/meta")
    ).toBeInTheDocument();
    expect(within(oficial).queryByRole("button", { name: "Salvar credencial" })).toBeNull();
  });

  it("canais: mostra os dados do canal, os avisos e a saúde da Meta", async () => {
    renderApp("/clientes/c1/configuracao");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("tab", { name: "Canais" }));
    const vendas = await screen.findByRole("region", { name: "Vendas" });
    expect(within(vendas).getByText("+55 (11) 90000-0001")).toBeInTheDocument();
    expect(within(vendas).getByText("13/11/2026 às 14:05")).toBeInTheDocument();
    expect(within(vendas).getByText("Atendente · atende as conversas novas")).toBeInTheDocument();
    expect(within(vendas).getByText("Ana, Beto")).toBeInTheDocument();
    expect(within(vendas).getByText("W123")).toBeInTheDocument();
    expect(within(vendas).getByText("1 aviso")).toBeInTheDocument();
    expect(within(vendas).getByText("Credencial recusada")).toBeInTheDocument();

    const oficial = screen.getByRole("region", { name: "Oficial" });
    expect(within(oficial).getByText("Limitada")).toBeInTheDocument();
    expect(within(oficial).getByText("Alta")).toBeInTheDocument();
    expect(within(oficial).getByText("Até 1 mil conversas iniciadas por dia")).toBeInTheDocument();
    expect(within(oficial).getByText(/Empresa sem verificação/)).toBeInTheDocument();
  });
});
