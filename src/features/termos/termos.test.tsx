import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { partnersApi } from "@/api/partners";
import { setToken } from "@/lib/session";
import { partnerPanel, renderApp } from "@/test/render";

vi.mock("@/api/partners", () => ({
  alertsApi: { list: vi.fn(async () => []), acknowledge: vi.fn() },
  partnersApi: {
    me: vi.fn(),
    portfolio: vi.fn(async () => ({ data: [], count: 0 })),
    terms: vi.fn(),
    acceptTerm: vi.fn(),
  },
}));

const termo = {
  document_id: "d1",
  kind: "partners",
  kind_label: "Termo do Painel de Parcerias",
  version: 2,
  title: "Termo de uso para parceiros",
  url: "https://ag3system.com/termos/parceiros",
};

describe("Termo do Painel de Parcerias (adendo mi)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setToken("tok");
  });

  it("com termo pendente, só abre o painel depois do aceite", async () => {
    vi.mocked(partnersApi.me)
      .mockResolvedValueOnce(partnerPanel({ pending_terms: [termo] }))
      .mockResolvedValue(partnerPanel());
    vi.mocked(partnersApi.terms).mockResolvedValue([{ ...termo, body: "Cláusula 1." }]);
    vi.mocked(partnersApi.acceptTerm).mockResolvedValue({ data: { document_id: "d1" } });
    renderApp("/");
    expect(
      await screen.findByRole("heading", { name: "Termo de uso para parceiros" })
    ).toBeInTheDocument();
    expect(screen.getByText("Cláusula 1.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Ler o termo completo/ })).toHaveAttribute(
      "href",
      "https://ag3system.com/termos/parceiros"
    );
    expect(screen.queryByRole("navigation", { name: "Menu" })).not.toBeInTheDocument();
    const aceitar = screen.getByRole("button", { name: "Aceitar e continuar" });
    expect(aceitar).toBeDisabled();
    await userEvent.click(screen.getByLabelText(/Li e aceito/));
    await userEvent.click(aceitar);
    await waitFor(() => expect(partnersApi.acceptTerm).toHaveBeenCalledWith("d1"));
    expect(await screen.findByRole("navigation", { name: "Menu" })).toBeInTheDocument();
  });

  it("sem termo pendente, nem pergunta", async () => {
    vi.mocked(partnersApi.me).mockResolvedValue(partnerPanel());
    renderApp("/");
    expect(await screen.findByRole("navigation", { name: "Menu" })).toBeInTheDocument();
    expect(partnersApi.terms).not.toHaveBeenCalled();
  });

  it("se a rota dos termos falhar, não bloqueia", async () => {
    vi.mocked(partnersApi.me).mockResolvedValue(partnerPanel({ pending_terms: [termo] }));
    vi.mocked(partnersApi.terms).mockRejectedValue(new Error("fora do ar"));
    renderApp("/");
    expect(await screen.findByRole("navigation", { name: "Menu" })).toBeInTheDocument();
  });
});
