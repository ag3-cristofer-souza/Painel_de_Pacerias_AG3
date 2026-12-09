import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { partnersApi } from "@/api/partners";
import { workspaceConfigApi, type ChannelRefusal, type ForcedRemoval } from "@/api/workspaceConfig";
import { setToken } from "@/lib/session";
import { renderApp, staffPanel } from "@/test/render";

vi.mock("@/api/partners", () => ({ partnersApi: { me: vi.fn() } }));
vi.mock("@/api/workspaceConfig", () => ({
  workspaceConfigApi: { channelRefusals: vi.fn(), forcedRemoval: vi.fn(), forceRemoval: vi.fn() },
}));

const recusa = (overrides: Partial<ChannelRefusal> = {}): ChannelRefusal => ({
  empresa: { id: "c9", nome: "Loja do Parceiro", parceiro: "Parceiro Alfa" },
  canal: {
    id: "ch9",
    nome: "Loja (5511900000099)",
    display_name: "Loja",
    numero: "5511900000099",
    provider: "wafly",
    status: "connected",
  },
  recusas: 3,
  ultima_em: "2026-12-09T13:00:00Z",
  suporte: true,
  ref: "AB12CD34",
  ...overrides,
});

const info: ForcedRemoval = {
  canal: {
    id: "ch9",
    nome: "Loja (5511900000099)",
    numero: "5511900000099",
    provider: "wafly",
    id_no_fornecedor: "W999",
    nome_no_fornecedor: "loja-parceiro",
    status: "connected",
  },
  empresa: { id: "c9", nome: "Loja do Parceiro" },
  fornecedor: { consultado: true, existe: false },
  recusas: [],
  uso: {
    bloqueios: [],
    conversas: { total: 0, abertas: 0, grupos: 0 },
    operadores: 0,
    destinos: [],
  },
};

beforeEach(() => {
  setToken("ag3s_teste");
  vi.mocked(partnersApi.me)
    .mockReset()
    .mockResolvedValue(staffPanel({ can_force_channel_removal: true }));
  vi.mocked(workspaceConfigApi.channelRefusals).mockReset().mockResolvedValue([recusa()]);
  vi.mocked(workspaceConfigApi.forcedRemoval).mockReset().mockResolvedValue(info);
  vi.mocked(workspaceConfigApi.forceRemoval).mockReset();
});

describe("exclusões recusadas (equipe AG3, adendo pd)", () => {
  it("lista os canais recusados de todos os clientes e abre a exclusão forçada no cliente de parceiro", async () => {
    const user = userEvent.setup();
    renderApp("/exclusoes-recusadas");
    const canal = await screen.findByRole("region", { name: "Loja (5511900000099)" });
    expect(within(canal).getByText(/cliente do parceiro Parceiro Alfa/)).toBeInTheDocument();
    expect(within(canal).getByText("Cliente encaminhado ao suporte")).toBeInTheDocument();
    expect(
      within(canal).getByText(/3 recusas · última em 09\/12\/2026 às 10:00 · ref\. AB12CD34/)
    ).toBeInTheDocument();

    await user.click(within(canal).getByRole("button", { name: "Excluir canal (equipe AG3)" }));
    await waitFor(() => expect(workspaceConfigApi.forcedRemoval).toHaveBeenCalledWith("c9", "ch9"));
    expect(await screen.findByText("W999")).toBeInTheDocument();
  });

  it("sem recusa, diz que não há nada a fazer", async () => {
    vi.mocked(workspaceConfigApi.channelRefusals).mockResolvedValue([]);
    renderApp("/exclusoes-recusadas");
    expect(await screen.findByText("Nenhuma exclusão recusada")).toBeInTheDocument();
  });

  it("N1 e parceiro não veem o item no menu nem a página", async () => {
    vi.mocked(partnersApi.me).mockResolvedValue(staffPanel({ support_level: "n1" }));
    renderApp("/exclusoes-recusadas");
    await waitFor(() => expect(partnersApi.me).toHaveBeenCalled());
    expect(screen.queryByRole("link", { name: /Exclusões recusadas/ })).not.toBeInTheDocument();
    expect(workspaceConfigApi.channelRefusals).not.toHaveBeenCalled();
  });
});
