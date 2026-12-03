import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { partnersApi } from "@/api/partners";
import { visibleNav } from "@/features/shell/navigation";
import { staffTeamApi, type StaffMember } from "@/api/staffTeam";
import { setToken } from "@/lib/session";
import { partnerPanel, renderApp, staffPanel } from "@/test/render";

vi.mock("@/api/partners", () => ({ partnersApi: { me: vi.fn() } }));
vi.mock("@/api/staffTeam", async (orig) => ({
  ...(await orig<typeof import("@/api/staffTeam")>()),
  staffTeamApi: { list: vi.fn(), add: vi.fn(), update: vi.fn(), resendInvite: vi.fn() },
}));

const pessoa = (overrides: Partial<StaffMember> = {}): StaffMember => ({
  user_id: "u2",
  full_name: "Bia N1",
  email: "bia@ag3system.com",
  level: "n1",
  is_active: true,
  is_global_admin: false,
  pending_invite: false,
  last_login: "2026-12-01T12:00:00Z",
  workspaces: [],
  ...overrides,
});

const eu = pessoa({
  user_id: "u9",
  full_name: "Chefe AG3",
  email: "chefe@ag3system.com",
  level: "n3",
  is_global_admin: true,
});

beforeEach(() => {
  vi.mocked(partnersApi.me)
    .mockReset()
    .mockResolvedValue(staffPanel({ can_manage_staff: true }));
  vi.mocked(staffTeamApi.list)
    .mockReset()
    .mockResolvedValue([
      eu,
      pessoa(),
      pessoa({
        user_id: "u3",
        full_name: "Conta Geon",
        email: "guilherme@geonai.com.br",
        pending_invite: true,
        last_login: undefined,
        workspaces: [{ company_id: "c1", company_name: "Lognex", role: "manager" }],
      }),
    ]);
  for (const fn of [staffTeamApi.add, staffTeamApi.update, staffTeamApi.resendInvite])
    vi.mocked(fn).mockReset();
  setToken("ag3s_teste");
});

describe("Equipe AG3 (adendo nj)", () => {
  it("o admin global vê a equipe, os papéis dentro de clientes e não mexe em si mesmo", async () => {
    renderApp("/equipe-ag3");
    const lista = await screen.findByRole("region", { name: "Pessoas da equipe AG3" });
    const minha = (await within(lista).findByText("Chefe AG3")).closest("li") as HTMLElement;
    expect(within(minha).getByText("Admin global")).toBeInTheDocument();
    expect(within(minha).queryByRole("button", { name: "Desativar" })).not.toBeInTheDocument();
    const geon = within(lista).getByText("Conta Geon").closest("li") as HTMLElement;
    expect(within(geon).getByText("Ainda não entrou")).toBeInTheDocument();
    expect(within(geon).getByText(/Lognex · gestor/)).toBeInTheDocument();
    expect(within(geon).getByRole("button", { name: "Reenviar convite" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Equipe AG3" })).toBeInTheDocument();
  });

  it("muda o nível, desativa e inclui pessoa", async () => {
    vi.mocked(staffTeamApi.update).mockResolvedValue(pessoa());
    vi.mocked(staffTeamApi.add).mockResolvedValue({ member: pessoa(), invited: true });
    const user = userEvent.setup();
    renderApp("/equipe-ag3");
    await user.selectOptions(await screen.findByLabelText("Nível de Bia N1"), "n2");
    expect(staffTeamApi.update).toHaveBeenCalledWith("u2", { level: "n2" });
    const bia = screen.getByText("Bia N1").closest("li") as HTMLElement;
    await user.click(within(bia).getByRole("button", { name: "Desativar" }));
    expect(staffTeamApi.update).toHaveBeenLastCalledWith("u2", { is_active: false });

    await user.click(screen.getByRole("button", { name: "Incluir pessoa" }));
    const form = screen.getByRole("form", { name: "Incluir pessoa na equipe AG3" });
    await user.type(within(form).getByLabelText("E-mail"), "nova@ag3system.com");
    await user.type(within(form).getByLabelText(/Nome/), "Nova Pessoa");
    await user.click(within(form).getByText("Financeiro — custos e cobrança"));
    await user.click(within(form).getByRole("button", { name: "Incluir" }));
    await waitFor(() =>
      expect(staffTeamApi.add).toHaveBeenCalledWith({
        email: "nova@ag3system.com",
        full_name: "Nova Pessoa",
        level: "financeiro",
      })
    );
  });

  it("só o admin global tem o item no menu", () => {
    const tem = (panel: Parameters<typeof visibleNav>[0]) =>
      visibleNav(panel).some((item) => item.to === "/equipe-ag3");
    expect(tem(staffPanel({ can_manage_staff: true }))).toBe(true);
    expect(tem(staffPanel({ support_level: "n3", can_manage_staff: false }))).toBe(false);
    expect(tem(staffPanel({ support_level: "n3" }))).toBe(false); // servidor antigo: sem o campo
    expect(tem(partnerPanel())).toBe(false);
  });
});
