import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { partnersApi } from "@/api/partners";
import { toursApi, type TourStep } from "@/api/tours";
import { setToken } from "@/lib/session";
import { renderApp, staffPanel } from "@/test/render";

vi.mock("@/api/partners", () => ({ partnersApi: { me: vi.fn() } }));
vi.mock("@/api/tours", () => ({
  toursApi: { list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn() },
}));

const step = (o: Partial<TourStep> = {}): TourStep => ({
  id: "t1",
  key: "boards.intro",
  screen: "boards",
  anchor: null,
  position: 0,
  title: "Boards",
  body: "O funil de vendas.",
  active: true,
  updated_at: "2026-12-07T10:00:00Z",
  ...o,
});

const SCREENS = [
  {
    key: "boards",
    label: "Boards",
    anchors: [
      { key: "boards.stages", label: "Etapas" },
      { key: "boards.card", label: "Card" },
    ],
  },
  { key: "lists", label: "Listas", anchors: [{ key: "lists.new", label: "Botão Nova lista" }] },
];

beforeEach(() => {
  setToken("ag3s_teste");
  vi.mocked(partnersApi.me).mockReset().mockResolvedValue(staffPanel());
  vi.mocked(toursApi.list)
    .mockReset()
    .mockResolvedValue({
      data: [
        step(),
        step({
          id: "t2",
          key: "boards.stages",
          anchor: "boards.stages",
          position: 1,
          title: "Etapas",
          active: false,
        }),
      ],
      screens: SCREENS,
      can_write: true,
    });
  vi.mocked(toursApi.create)
    .mockReset()
    .mockResolvedValue(step({ id: "t9" }));
  vi.mocked(toursApi.update).mockReset().mockResolvedValue(step());
  vi.mocked(toursApi.remove).mockReset().mockResolvedValue();
});

describe("balões explicativos (equipe AG3)", () => {
  it("lista por tela, com o ponto e o desligado", async () => {
    renderApp("/baloes");
    const boards = await screen.findByRole("region", { name: "Boards" });
    expect(within(boards).getByText("Centro da tela")).toBeInTheDocument();
    expect(within(boards).getByText("Etapas", { selector: "span.text-xs" })).toBeInTheDocument();
    expect(within(boards).getByText("Desligado")).toBeInTheDocument();
    const listas = screen.getByRole("region", { name: "Listas" });
    expect(within(listas).getByText("Sem balões")).toBeInTheDocument();
  });

  it("edita texto, ponto e liga o balão", async () => {
    renderApp("/baloes");
    await userEvent.click(await screen.findByRole("button", { name: /Etapas/ }));
    const titulo = screen.getByLabelText("Título");
    await userEvent.clear(titulo);
    await userEvent.type(titulo, "Suas etapas");
    await userEvent.selectOptions(screen.getByLabelText("Aponta para"), "boards.card");
    await userEvent.click(screen.getByLabelText("Ligado"));
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(toursApi.update).toHaveBeenCalledWith("t2", {
      anchor: "boards.card",
      position: 1,
      title: "Suas etapas",
      body: "O funil de vendas.",
      active: true,
    });
  });

  it("cria balão novo na tela, depois do último", async () => {
    renderApp("/baloes");
    await userEvent.click(await screen.findByRole("button", { name: "Novo balão em Boards" }));
    await userEvent.type(screen.getByLabelText("Título"), "Valor");
    await userEvent.type(screen.getByLabelText("Texto"), "O valor do card soma na etapa.");
    await userEvent.click(screen.getByRole("button", { name: "Criar balão" }));
    expect(toursApi.create).toHaveBeenCalledWith({
      screen: "boards",
      anchor: null,
      position: 2,
      title: "Valor",
      body: "O valor do card soma na etapa.",
      active: true,
    });
  });

  it("apaga com confirmação", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderApp("/baloes");
    await userEvent.click(await screen.findByRole("button", { name: /^1\.\s*Boards/ }));
    await userEvent.click(screen.getByRole("button", { name: "Apagar" }));
    expect(toursApi.remove).toHaveBeenCalledWith("t1");
  });
});
