import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/client";
import { partnersApi, type CompanyDetail, type PortfolioCompany } from "@/api/partners";
import { setToken } from "@/lib/session";
import { partnerPanel, renderApp, staffPanel } from "@/test/render";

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
  partnersApi: {
    me: vi.fn(),
    portfolio: vi.fn(),
    company: vi.fn(),
    setCompanyStatus: vi.fn(),
    setCompanyPlan: vi.fn(),
    createCompanyUser: vi.fn(),
    updateCompanyUser: vi.fn(),
    setCompanyOwner: vi.fn(),
    resendInvite: vi.fn(),
    deactivationPreview: vi.fn(),
    deactivateCompanyUser: vi.fn(),
    changeCompanyUserEmail: vi.fn(),
  },
}));

const usage = {
  users_active: 4,
  channels: 2,
  meta_channels: 1,
  conversations: 1234,
  usage_cost: { USD: 12.5 },
  usage_audio_seconds: 600,
};

const loja = (overrides: Partial<PortfolioCompany> = {}): PortfolioCompany => ({
  id: "c1",
  name: "Loja Azul",
  created_at: "2026-03-10T12:00:00Z",
  plan: { name: "Pro", status: "active", users_limit: 10 },
  usage,
  ...overrides,
});

const detalhe = (overrides: Partial<CompanyDetail> = {}): CompanyDetail => ({
  ...loja(),
  history: [{ month: "2026-10-01", ...usage, conversations: 900 }],
  users: [
    { id: "u1", full_name: "Ana Admin", email: "ana@loja.com", role: "admin", status: "active" },
    { id: "u2", full_name: "Beto", email: "beto@loja.com", role: "operator", status: "inactive" },
  ],
  ...overrides,
});

beforeEach(() => {
  vi.mocked(partnersApi.me).mockReset().mockResolvedValue(partnerPanel());
  vi.mocked(partnersApi.portfolio)
    .mockReset()
    .mockResolvedValue({ data: [loja()], count: 1 });
  vi.mocked(partnersApi.company).mockReset().mockResolvedValue(detalhe());
  vi.mocked(partnersApi.setCompanyStatus).mockReset();
  vi.mocked(partnersApi.setCompanyPlan).mockReset();
  vi.mocked(partnersApi.createCompanyUser).mockReset();
  vi.mocked(partnersApi.updateCompanyUser).mockReset();
  vi.mocked(partnersApi.setCompanyOwner).mockReset();
  vi.mocked(partnersApi.deactivationPreview).mockReset();
  vi.mocked(partnersApi.deactivateCompanyUser).mockReset();
  vi.mocked(partnersApi.changeCompanyUserEmail).mockReset();
  setToken("ag3s_teste");
});

describe("carteira", () => {
  it("lista os clientes com o uso do mês e busca no servidor", async () => {
    renderApp("/");
    const table = await screen.findByRole("table");
    const row = within(table).getByRole("row", { name: /Loja Azul/ });
    expect(row).toHaveTextContent("4 de 10");
    expect(row).toHaveTextContent("3 (1 Meta)");
    expect(row).toHaveTextContent("1.234");
    expect(row).toHaveTextContent("Ativo");
    expect(screen.getByText("1 cliente de 10 do contrato")).toBeInTheDocument();
    expect(within(row).getByRole("link", { name: "Loja Azul" })).toHaveAttribute(
      "href",
      "/clientes/c1"
    );

    vi.mocked(partnersApi.portfolio).mockResolvedValue({ data: [], count: 0 });
    await userEvent.setup().type(screen.getByLabelText("Buscar cliente"), "verde");
    expect(await screen.findByText("Nenhum cliente encontrado")).toBeInTheDocument();
    expect(partnersApi.portfolio).toHaveBeenLastCalledWith({
      search: "verde",
      limit: 50,
      offset: 0,
      sort: "health",
    });
  });

  it("mostra a implantação de cada cliente", async () => {
    vi.mocked(partnersApi.portfolio).mockResolvedValue({
      data: [
        loja({ onboarding: { done: 3, total: 8 } }),
        loja({ id: "c2", name: "Loja Verde", onboarding: { done: 5, total: 5 } }),
        loja({ id: "c3", name: "Loja Roxa" }),
      ],
      count: 3,
    });
    renderApp("/");
    const table = await screen.findByRole("table");
    expect(within(table).getByRole("columnheader", { name: "Implantação" })).toBeInTheDocument();
    expect(within(table).getByRole("row", { name: /Loja Azul/ })).toHaveTextContent("3 de 8");
    expect(within(table).getByRole("row", { name: /Loja Verde/ })).toHaveTextContent("Concluída");
    expect(within(table).getByRole("row", { name: /Loja Roxa/ })).toHaveTextContent("–");
  });

  it("mostra quando o cliente foi criado e a última modificação, com quem fez", async () => {
    vi.mocked(partnersApi.portfolio).mockResolvedValue({
      data: [
        loja({ last_change: { at: "2026-12-09T13:30:00Z", by: "Ana Admin", origin: "client" } }),
        loja({
          id: "c2",
          name: "Loja Verde",
          last_change: { at: "2026-12-08T10:00:00Z", by: "Bia", origin: "support" },
        }),
        loja({ id: "c3", name: "Loja Roxa" }),
      ],
      count: 3,
    });
    renderApp("/");
    const table = await screen.findByRole("table");
    expect(
      within(table).getByRole("columnheader", { name: "Criado e modificado" })
    ).toBeInTheDocument();
    const azul = within(table).getByRole("row", { name: /Loja Azul/ });
    expect(azul).toHaveTextContent("Criado 10/03/2026 às 09:00");
    expect(azul).toHaveTextContent("Modificado 09/12/2026 às 10:30");
    expect(azul).toHaveTextContent("por Ana Admin (cliente)");
    // o parceiro não lê "AG3" (white label)
    expect(within(table).getByRole("row", { name: /Loja Verde/ })).toHaveTextContent(
      "por Bia (suporte)"
    );
    expect(within(table).getByRole("row", { name: /Loja Roxa/ })).toHaveTextContent("Modificado —");
  });

  it("equipe AG3 vê a explicação dos clientes diretos", async () => {
    vi.mocked(partnersApi.me).mockResolvedValue(staffPanel());
    renderApp("/");
    expect(await screen.findByText(/Clientes diretos da AG3, sem parceiro/)).toBeInTheDocument();
    expect(await screen.findByText("1 cliente")).toBeInTheDocument();
  });

  it("custo de IA e voz só para quem vê o Financeiro (adendo ok)", async () => {
    renderApp("/");
    const row = within(await screen.findByRole("table")).getByRole("row", { name: /Loja Azul/ });
    expect(row).not.toHaveTextContent("US$");
    expect(screen.queryByText("IA e voz no mês")).not.toBeInTheDocument();
  });

  it("admin global e financeiro veem o custo de IA e voz na carteira", async () => {
    vi.mocked(partnersApi.me).mockResolvedValue(staffPanel({ can_see_costs: true }));
    renderApp("/");
    const row = within(await screen.findByRole("table")).getByRole("row", { name: /Loja Azul/ });
    expect(row).toHaveTextContent(/US\$\s*12,50/);
    expect(screen.getAllByText("IA e voz no mês").length).toBeGreaterThan(0);
  });

  it("botão de limpar busca limpa o filtro e refaz a consulta", async () => {
    renderApp("/");
    const user = userEvent.setup();
    const input = await screen.findByLabelText("Buscar cliente");
    await user.type(input, "azul");
    await waitFor(() =>
      expect(partnersApi.portfolio).toHaveBeenLastCalledWith({
        search: "azul",
        limit: 50,
        offset: 0,
        sort: "health",
      })
    );
    await user.click(screen.getByRole("button", { name: "Limpar busca" }));
    expect(input).toHaveValue("");
    await waitFor(() =>
      expect(partnersApi.portfolio).toHaveBeenLastCalledWith({
        search: "",
        limit: 50,
        offset: 0,
        sort: "health",
      })
    );
  });
});

describe("cliente", () => {
  it("mostra uso, histórico e usuários", async () => {
    renderApp("/clientes/c1");
    expect(await screen.findByRole("heading", { name: "Loja Azul" })).toBeInTheDocument();
    expect(partnersApi.company).toHaveBeenCalledWith("c1");
    expect(screen.getByText("Plano Pro · Cliente desde 10/03/2026 às 09:00")).toBeInTheDocument();
    expect(screen.getByText("out/2026")).toBeInTheDocument();
    expect(screen.getByText("Ana Admin")).toBeInTheDocument();
    expect(screen.getByText("Inativo")).toBeInTheDocument();
    expect(screen.getByLabelText("Papel de Beto")).toHaveValue("operator"); // dono do parceiro: papel editável
  });

  it("cliente: custo de IA e voz e a coluna do histórico só com can_see_costs (adendo ok)", async () => {
    renderApp("/clientes/c1");
    expect(await screen.findByText("out/2026")).toBeInTheDocument();
    expect(screen.queryByText("Custo de IA e voz")).not.toBeInTheDocument();
    expect(screen.queryByText("IA e voz")).not.toBeInTheDocument();
  });

  it("cliente: quem vê o Financeiro vê o custo do mês e do histórico", async () => {
    vi.mocked(partnersApi.me).mockResolvedValue(staffPanel({ can_see_costs: true }));
    renderApp("/clientes/c1");
    expect(await screen.findByText("Custo de IA e voz")).toBeInTheDocument();
    expect(screen.getByText("IA e voz")).toBeInTheDocument();
  });

  it("dono suspende com motivo e a tela passa a mostrar o cliente suspenso", async () => {
    vi.mocked(partnersApi.setCompanyStatus).mockResolvedValue(
      loja({ plan: { status: "suspended" } })
    );
    renderApp("/clientes/c1");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Suspender cliente" }));
    const confirmar = screen.getByRole("button", { name: "Confirmar suspensão" });
    expect(confirmar).toBeDisabled(); // sem motivo, não suspende
    expect(screen.getByText(/Ao suspender: .*nada sai pelo WhatsApp/)).toBeInTheDocument();

    vi.mocked(partnersApi.company).mockResolvedValue(detalhe({ plan: { status: "suspended" } }));
    await user.type(screen.getByLabelText("Motivo da suspensão"), "contrato encerrado");
    await user.click(confirmar);

    await waitFor(() =>
      expect(partnersApi.setCompanyStatus).toHaveBeenCalledWith(
        "c1",
        "suspended",
        "contrato encerrado"
      )
    );
    expect(await screen.findByText("Cliente suspenso")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reativar cliente" })).toBeInTheDocument();
  });

  it("reativar cliente suspenso pela mensalidade mostra o caminho certo", async () => {
    vi.mocked(partnersApi.company).mockResolvedValue(detalhe({ plan: { status: "suspended" } }));
    vi.mocked(partnersApi.setCompanyStatus).mockRejectedValue(
      new ApiError(
        409,
        "Cliente com mensalidade em atraso: registre o pagamento ou adie a suspensão."
      )
    );
    renderApp("/clientes/c1");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Reativar cliente" }));
    await user.type(screen.getByLabelText("Motivo da reativação"), "pagou");
    await user.click(screen.getByRole("button", { name: "Confirmar reativação" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /registre o pagamento.*opções de mensalidade/
    );
  });

  it("quem não administra só vê a regra, sem botão", async () => {
    vi.mocked(partnersApi.me).mockResolvedValue(
      partnerPanel({ member_role: "viewer", can_admin_workspaces: false })
    );
    renderApp("/clientes/c1");
    expect(
      await screen.findByText(
        "Só o dono ou um administrador do parceiro suspende ou reativa o cliente."
      )
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Suspender cliente" })).not.toBeInTheDocument();
  });

  it("dono troca o plano por outro do contrato, com a explicação antes", async () => {
    const planos = [
      { key: "essentials", name: "Essentials" },
      { key: "pro", name: "Pro" },
      { key: "plus", name: "Plus" },
    ];
    vi.mocked(partnersApi.me).mockResolvedValue(partnerPanel({ allowed_plans: planos }));
    vi.mocked(partnersApi.company).mockResolvedValue(
      detalhe({
        plan: { key: "pro", name: "Pro", status: "active" },
        onboarding: { done: 2, total: 7 },
      })
    );
    vi.mocked(partnersApi.setCompanyPlan).mockResolvedValue(loja());
    renderApp("/clientes/c1");
    const user = userEvent.setup();
    expect(await screen.findByText(/2 de 7 passos iniciais feitos/)).toBeInTheDocument();
    const grupo = screen.getByRole("radiogroup", { name: "Novo plano" });
    expect(within(grupo).queryByLabelText("Pro")).not.toBeInTheDocument(); // o atual não é opção
    const trocar = screen.getByRole("button", { name: "Trocar plano" });
    expect(trocar).toBeDisabled();
    await user.click(within(grupo).getByLabelText("Plus"));
    expect(screen.getByText(/A troca vale na hora/)).toBeInTheDocument();
    await user.click(trocar);
    await waitFor(() => expect(partnersApi.setCompanyPlan).toHaveBeenCalledWith("c1", "plus"));
  });

  it("equipe AG3 e quem não administra não trocam o plano", async () => {
    vi.mocked(partnersApi.me).mockResolvedValue(staffPanel());
    renderApp("/clientes/c1");
    expect(
      await screen.findByText(
        "O plano dos clientes diretos é trocado pela equipe AG3 no Django Admin."
      )
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Trocar plano" })).not.toBeInTheDocument();
  });

  it("entrar no workspace abre o painel do cliente já na empresa (adendo kf)", async () => {
    const url = "https://app.ag3system.com/?workspace=c1";
    vi.mocked(partnersApi.company).mockResolvedValue(detalhe({ enter_url: url }));
    renderApp("/clientes/c1");
    const link = await screen.findByRole("link", { name: /Entrar no workspace/ });
    expect(link).toHaveAttribute("href", url);
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("sem enter_url (quem não entra como admin), sem botão", async () => {
    renderApp("/clientes/c1");
    expect(await screen.findByRole("heading", { name: "Loja Azul" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Entrar no workspace/ })).not.toBeInTheDocument();
  });

  it("cliente fora da carteira", async () => {
    vi.mocked(partnersApi.company).mockRejectedValue(new ApiError(404, "Empresa não encontrada"));
    renderApp("/clientes/outro");
    expect(await screen.findByRole("alert")).toHaveTextContent("não está na sua carteira");
  });

  it("mostra barra de seções e alertas agrupados por severidade e tipo", async () => {
    vi.mocked(partnersApi.company).mockResolvedValue(
      detalhe({
        health: { score: 60, alerts: 2, danger: 1 },
        alerts: [
          {
            id: "a1",
            company_id: "c1",
            company_name: "Loja Azul",
            kind: "channel_down",
            kind_label: "Canal desconectado",
            severity: "danger",
            state: "open",
            title: "Canal Comercial desconectado",
            opened_at: "2026-11-24T19:39:00Z",
            last_seen_at: "2026-11-24T19:39:00Z",
          },
          {
            id: "a2",
            company_id: "c1",
            company_name: "Loja Azul",
            kind: "volume_drop",
            kind_label: "Queda de uso",
            severity: "warning",
            state: "open",
            title: "Uso caiu 54%",
            opened_at: "2026-12-03T07:00:00Z",
            last_seen_at: "2026-12-03T07:00:00Z",
          },
        ],
      })
    );
    renderApp("/clientes/c1");
    const user = userEvent.setup();

    expect(
      await screen.findByRole("navigation", { name: "Seções do cliente" })
    ).toBeInTheDocument();
    const gravesToggle = screen.getByRole("button", { name: /Graves/ });
    expect(screen.getByRole("button", { name: /Atenção/ })).toBeInTheDocument();
    expect(screen.getByText("Canal Comercial desconectado")).toBeInTheDocument();
    expect(screen.getByText("Uso caiu 54%")).toBeInTheDocument();

    await user.click(gravesToggle);
    expect(screen.queryByText("Canal Comercial desconectado")).not.toBeInTheDocument();
    expect(screen.getByText("Uso caiu 54%")).toBeInTheDocument();
  });
});

describe("usuários do cliente pelo Painel (plano de papéis, onda 2)", () => {
  const comDono = () =>
    detalhe({
      owner_user_id: "u3",
      users: [
        {
          id: "u3",
          full_name: "Gil Gestor",
          email: "gil@loja.com",
          role: "manager",
          status: "active",
          is_owner: true,
        },
        {
          id: "u4",
          full_name: "Rita",
          email: "rita@loja.com",
          role: "manager",
          status: "active",
          is_owner: false,
        },
        {
          id: "u2",
          full_name: "Beto",
          email: "beto@loja.com",
          role: "operator",
          status: "inactive",
          is_owner: false,
        },
      ],
    });

  it("convida gestor por e-mail", async () => {
    vi.mocked(partnersApi.createCompanyUser).mockResolvedValue({
      id: "u5",
      full_name: "Nova",
      email: "nova@loja.com",
      role: "manager",
      pending_invite: true,
      is_owner: false,
    });
    renderApp("/clientes/c1");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Convidar pessoa" }));
    const form = screen.getByRole("form", { name: "Convidar pessoa do cliente" });
    await user.type(within(form).getByLabelText("Nome"), "Nova");
    await user.type(within(form).getByLabelText("E-mail"), "nova@loja.com");
    await user.selectOptions(within(form).getByLabelText("Papel"), "manager");
    await user.click(within(form).getByRole("button", { name: "Enviar convite" }));
    await waitFor(() =>
      expect(partnersApi.createCompanyUser).toHaveBeenCalledWith("c1", {
        full_name: "Nova",
        email: "nova@loja.com",
        role: "manager",
      })
    );
  });

  it("dono marcado e protegido; os outros mudam de papel, inativam e viram dono", async () => {
    vi.mocked(partnersApi.company).mockResolvedValue(comDono());
    vi.mocked(partnersApi.updateCompanyUser).mockResolvedValue(comDono().users[2]!);
    vi.mocked(partnersApi.setCompanyOwner).mockResolvedValue(comDono().users[1]!);
    renderApp("/clientes/c1");
    const user = userEvent.setup();
    const gil = (await screen.findByText("gil@loja.com")).closest("li") as HTMLElement;
    expect(within(gil).getByText("Dono")).toBeInTheDocument();
    expect(screen.queryByLabelText("Papel de Gil Gestor")).not.toBeInTheDocument(); // dono: papel travado
    expect(within(gil).queryByRole("button", { name: "Inativar" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Reativar" }));
    await waitFor(() =>
      expect(partnersApi.updateCompanyUser).toHaveBeenCalledWith("c1", "u2", { status: "active" })
    );
    await user.selectOptions(screen.getByLabelText("Papel de Rita"), "operator");
    await waitFor(() =>
      expect(partnersApi.updateCompanyUser).toHaveBeenCalledWith("c1", "u4", { role: "operator" })
    );
    const tornarDono = screen.getAllByRole("button", { name: "Tornar dono" });
    expect(tornarDono).toHaveLength(1); // só a gestora ativa que não é dona
    await user.click(tornarDono[0]!);
    await waitFor(() => expect(partnersApi.setCompanyOwner).toHaveBeenCalledWith("c1", "u4"));
  });

  it("inativar mostra o resumo e manda o destino escolhido", async () => {
    vi.mocked(partnersApi.company).mockResolvedValue(comDono());
    vi.mocked(partnersApi.deactivationPreview).mockResolvedValue({
      idle_days: 7,
      conversations: { recent: 2, idle: 3 },
      cards: { total: 4, by_pipeline: [{ pipeline_id: "p1", name: "Vendas", count: 4 }] },
      tasks: { total: 1, without_card: 1 },
      events: { total: 0, without_card: 0 },
      channels: [{ id: "i1", name: "Loja WhatsApp" }],
      flows: [{ id: "f1", name: "Boas-vindas" }],
    });
    vi.mocked(partnersApi.deactivateCompanyUser).mockResolvedValue({
      data: { ...comDono().users[1]!, status: "inactive" },
      deactivation: {
        conversations_queued: 0,
        conversations_transferred: 2,
        conversations_finished: 3,
        cards_moved: 4,
        cards_unassigned: 0,
        cards_kept: 0,
        tasks_moved: 0,
        events_moved: 0,
        channels: 1,
      },
    });
    renderApp("/clientes/c1");
    const user = userEvent.setup();
    const rita = (await screen.findByText("rita@loja.com")).closest("li") as HTMLElement;
    await user.click(within(rita).getByRole("button", { name: "Inativar" }));
    const painel = await within(rita).findByRole("group", { name: "Inativar Rita" });
    expect(await within(painel).findByText("2 conversas em andamento")).toBeInTheDocument();
    expect(
      within(painel).getByText(/3 conversas paradas \(sem mensagem há mais de 7 dias\)/)
    ).toBeInTheDocument();
    expect(within(painel).getByText(/Boas-vindas/)).toBeInTheDocument();
    expect(
      within(painel).getByText(
        "Voltam para a fila e são redistribuídas entre os operadores ativos."
      )
    ).toBeInTheDocument();

    await user.selectOptions(within(painel).getByLabelText("Conversas em andamento"), "u3");
    await user.selectOptions(within(painel).getByLabelText("Cards"), "transfer");
    const inativar = within(painel).getByRole("button", { name: "Inativar" });
    expect(inativar).toBeDisabled(); // transferir sem dizer para quem
    await user.selectOptions(within(painel).getByLabelText("Quem recebe os cards"), "u3");
    await user.click(inativar);
    await waitFor(() =>
      expect(partnersApi.deactivateCompanyUser).toHaveBeenCalledWith("c1", "u4", {
        idle_conversations: "finish",
        conversations_to: "u3",
        cards: "transfer",
        cards_to: "u3",
        channels_to: null,
      })
    );
    expect(await within(rita).findByRole("status")).toHaveTextContent(
      "Rita foi inativado. 2 conversas transferidas, 3 conversas paradas finalizadas, 4 cards transferidos, 1 canal atualizado."
    );
  });

  it("corrigir e-mail confirma o valor gravado pelo servidor", async () => {
    vi.mocked(partnersApi.company).mockResolvedValue(comDono());
    vi.mocked(partnersApi.changeCompanyUserEmail).mockResolvedValue({
      data: { ...comDono().users[1]!, email: "rita.certo@loja.com" },
      email_change: { email: "rita.certo@loja.com", changed: true, invite_resent: true },
    });
    renderApp("/clientes/c1");
    const user = userEvent.setup();
    const rita = (await screen.findByText("rita@loja.com")).closest("li") as HTMLElement;
    await user.click(within(rita).getByRole("button", { name: "Corrigir e-mail" }));
    const form = within(rita).getByRole("form", { name: "Corrigir e-mail de Rita" });
    const campo = within(form).getByLabelText("E-mail de acesso");
    await user.clear(campo);
    await user.type(campo, "Rita.Certo@loja.com");
    await user.click(within(form).getByRole("button", { name: "Salvar e-mail" }));
    await waitFor(() =>
      expect(partnersApi.changeCompanyUserEmail).toHaveBeenCalledWith(
        "c1",
        "u4",
        "Rita.Certo@loja.com"
      )
    );
    expect(await within(rita).findByRole("status")).toHaveTextContent(
      "E-mail alterado para rita.certo@loja.com. O convite foi reenviado para o novo e-mail."
    );
  });

  it("viewer do parceiro só olha", async () => {
    vi.mocked(partnersApi.me).mockResolvedValue(
      partnerPanel({ member_role: "viewer", can_admin_workspaces: false, can_manage_users: false })
    );
    vi.mocked(partnersApi.company).mockResolvedValue(comDono());
    renderApp("/clientes/c1");
    expect(await screen.findByText("Rita")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Convidar pessoa" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Inativar" })).not.toBeInTheDocument();
  });

  it("equipe AG3: o N3 suspende o cliente direto; o N1 só vê a regra", async () => {
    vi.mocked(partnersApi.me).mockResolvedValue(
      staffPanel({ support_level: "n3", can_manage_users: true, can_suspend: true })
    );
    const { unmount } = renderApp("/clientes/c1");
    expect(await screen.findByRole("button", { name: "Suspender cliente" })).toBeInTheDocument();
    unmount();

    vi.mocked(partnersApi.me).mockResolvedValue(
      staffPanel({ support_level: "n1", can_manage_users: true, can_suspend: false })
    );
    renderApp("/clientes/c1");
    expect(
      await screen.findByText(
        "Na equipe AG3, só o N3, o financeiro e o admin global suspendem ou reativam o cliente."
      )
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Convidar pessoa" })).toBeInTheDocument();
  });
});
