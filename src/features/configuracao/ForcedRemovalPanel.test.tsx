import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { workspaceConfigApi, type Channel, type ForcedRemoval } from "@/api/workspaceConfig";
import { ChannelsTab } from "./CanaisTab";

vi.mock("@/api/workspaceConfig", () => ({
  workspaceConfigApi: {
    channels: vi.fn(),
    setCredentials: vi.fn(),
    webhooks: vi.fn(),
    reconfigureWebhooks: vi.fn(),
    forcedRemoval: vi.fn(),
    forceRemoval: vi.fn(),
  },
}));

const canal = (pode: boolean): Channel => ({
  id: "ch1",
  display_name: "Vendas",
  provider: "wafly",
  status: "connected",
  number: "5511900000011",
  official: false,
  credentials: { instance_token: "••••1234", client_token: null },
  recusa: { total: 3, ultima_em: "2026-12-09T12:00:00Z", pode_forcar: pode },
});

const info = (bloqueios: ForcedRemoval["uso"]["bloqueios"] = []): ForcedRemoval => ({
  canal: {
    id: "ch1",
    nome: "Vendas (5511900000011)",
    numero: "5511900000011",
    provider: "wafly",
    id_no_fornecedor: "W123",
    nome_no_fornecedor: "vendas-lo",
    status: "connected",
  },
  empresa: { id: "c1", nome: "Loja X" },
  fornecedor: {
    consultado: true,
    existe: true,
    conectado: true,
    cobranca: "active",
    teste: false,
    vence_em: "2030-01-01",
  },
  recusas: [
    {
      em: "2026-12-09T12:00:00Z",
      tipo: "recusou",
      status: 422,
      mensagem: "em uso",
      ref: "AB12CD34",
      por: "Gestor",
    },
  ],
  uso: {
    bloqueios,
    conversas: { total: 4, abertas: 1, grupos: 0 },
    operadores: 2,
    destinos: [{ id: "d1", nome: "Atendimento", provider: "wafly", oficial: false }],
  },
});

function abrir() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ChannelsTab companyId="c1" />
    </QueryClientProvider>
  );
}

beforeEach(() => vi.clearAllMocks());

describe("Excluir canal recusado pelo fornecedor (equipe AG3, adendo pa)", () => {
  it("selo para todos; o botão só para quem pode forçar", async () => {
    vi.mocked(workspaceConfigApi.channels).mockResolvedValue([canal(false)]);
    abrir();
    expect(await screen.findByText("O fornecedor recusou a exclusão")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Excluir canal (equipe AG3)" })
    ).not.toBeInTheDocument();
  });

  it("mostra os dados para o financeiro, o aviso de não fechar e força com as escolhas do cliente", async () => {
    const user = userEvent.setup();
    vi.mocked(workspaceConfigApi.channels).mockResolvedValue([canal(true)]);
    vi.mocked(workspaceConfigApi.forcedRemoval).mockResolvedValue(info());
    vi.mocked(workspaceConfigApi.forceRemoval).mockResolvedValue({
      deleted: true,
      id: "ch1",
      conversas: { transferidas: 4, arquivadas: 0, grupos: 0 },
      avisados: { bell: 1, emails: 3 },
    });
    abrir();
    await user.click(await screen.findByRole("button", { name: "Excluir canal (equipe AG3)" }));

    expect(
      await screen.findByText(/só pode ser excluído depois de removido no fornecedor/)
    ).toBeInTheDocument();
    expect(screen.getByText(/Não feche nem recarregue esta tela/)).toBeInTheDocument();
    const dados = screen.getByRole("region", { name: "Dados da instância" });
    expect(within(dados).getByText("W123")).toBeInTheDocument();
    expect(within(dados).getByText("vendas-lo")).toBeInTheDocument();
    expect(within(dados).getByText("AB12CD34")).toBeInTheDocument();
    expect(screen.getByText(/Ainda existe na conta do fornecedor/)).toBeInTheDocument();

    const forcar = screen.getByRole("button", { name: "Forçar exclusão" });
    expect(forcar).toBeDisabled();
    await user.click(screen.getByRole("radio", { name: /Transferir para outro canal/ }));
    await user.selectOptions(screen.getByRole("combobox"), "d1");
    await user.type(screen.getByLabelText(/digite o nome do canal/), "Vendas");
    await user.click(forcar);
    expect(workspaceConfigApi.forceRemoval).toHaveBeenCalledWith("c1", "ch1", {
      conversas: "transferir",
      destino_id: "d1",
      confirmacao: "Vendas",
    });
    expect(await screen.findByText("Canal excluído.")).toBeInTheDocument();
  });

  it("mostra o acerto da mensalidade antes e depois de forçar (adendo pf)", async () => {
    const user = userEvent.setup();
    vi.mocked(workspaceConfigApi.channels).mockResolvedValue([canal(true)]);
    vi.mocked(workspaceConfigApi.forcedRemoval).mockResolvedValue({
      ...info(),
      cobranca: { automatica: true, mensalidade_cents: 6990, credit_cents: 4660, charge_cents: 0 },
    });
    vi.mocked(workspaceConfigApi.forceRemoval).mockResolvedValue({
      deleted: true,
      id: "ch1",
      conversas: { transferidas: 0, arquivadas: 4, grupos: 0 },
      avisados: { bell: 1, emails: 3 },
      cobranca: {
        automatica: true,
        credito_cents: 4660,
        descontado_cents: 4660,
        fatura_vencimento: "2026-12-15",
      },
    });
    abrir();
    await user.click(await screen.findByRole("button", { name: "Excluir canal (equipe AG3)" }));
    const mensalidade = await screen.findByRole("region", { name: "Mensalidade do canal" });
    expect(mensalidade).toHaveTextContent(/R\$\s46,60 de desconto na próxima fatura do plano/);

    await user.click(screen.getByRole("radio", { name: /Arquivar/ }));
    await user.type(screen.getByLabelText(/digite o nome do canal/), "Vendas");
    await user.click(screen.getByRole("button", { name: "Forçar exclusão" }));
    expect(
      await screen.findByText(
        /Desconto de R\$\s46,60 aplicado na fatura do plano que vence em 15\/12\/2026/
      )
    ).toBeInTheDocument();
  });

  it("com bloqueio, lista e não deixa forçar", async () => {
    const user = userEvent.setup();
    vi.mocked(workspaceConfigApi.channels).mockResolvedValue([canal(true)]);
    vi.mocked(workspaceConfigApi.forcedRemoval).mockResolvedValue(
      info([{ tipo: "assistente", id: "a1", nome: "Atendente", pausado: false }])
    );
    abrir();
    await user.click(await screen.findByRole("button", { name: "Excluir canal (equipe AG3)" }));
    expect(await screen.findByText("Assistente de IA: Atendente")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Forçar exclusão" })).toBeDisabled();
  });
});
