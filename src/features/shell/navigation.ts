import {
  AlarmClock,
  BarChart3,
  BellRing,
  BookOpen,
  Building2,
  CirclePlus,
  CircleSlash,
  DollarSign,
  Gauge,
  ScrollText,
  LifeBuoy,
  MessageSquareText,
  Palette,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Panel } from "@/api/partners";
import { canHandleTickets } from "@/lib/support";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Quem vê o item. A regra de verdade é do servidor; aqui só se organiza a tela. */
  visible: (panel: Panel) => boolean;
}

const always = () => true;
/** Financeiro da AG3 (D19, adendo mu): no Painel, só custos, mensalidade e a situação dos clientes. */
export const isFinance = (p: Panel) => p.kind === "ag3" && p.support_level === "financeiro";
const notFinance = (p: Panel) => !isFinance(p);
/** D27: o dono e os administradores do parceiro, e a equipe AG3. */
export const canSeeAudit = (p: Panel) =>
  p.kind === "ag3" || p.member_role === "owner" || p.member_role === "admin";

export const NAV_ITEMS: NavItem[] = [
  { to: "/", label: "Carteira", icon: Building2, visible: always },
  // o dashboard do Django Admin, só para a equipe AG3 (adendo lz)
  { to: "/visao-ag3", label: "Visão AG3", icon: Gauge, visible: (p) => p.kind === "ag3" },
  // canais que o fornecedor recusou excluir, de todos os clientes: N2 em diante e o admin global (adendo pd)
  {
    to: "/exclusoes-recusadas",
    label: "Exclusões recusadas",
    icon: CircleSlash,
    visible: (p) => p.can_force_channel_removal === true,
  },
  {
    to: "/chamados",
    label: "Chamados",
    icon: LifeBuoy,
    visible: (p) => notFinance(p) && canHandleTickets(p),
  },
  { to: "/relatorios-sla", label: "Relatórios de SLA", icon: BarChart3, visible: notFinance },
  { to: "/alertas", label: "Alertas", icon: BellRing, visible: notFinance },
  { to: "/atrasados", label: "Mensalidades em atraso", icon: AlarmClock, visible: always },
  // custos de todos os clientes: N3, financeiro e admin global (onda 7, adendo mu)
  // Financeiro (adendo of): só o admin global e o financeiro da AG3 (`can_see_costs`; o servidor confere)
  {
    to: "/custos",
    label: "Financeiro",
    icon: DollarSign,
    visible: (p) => p.can_see_costs === true,
  },
  {
    to: "/novo-workspace",
    label: "Novo workspace",
    icon: CirclePlus,
    // servidor antigo não manda `can_create_workspaces`: vale o `can_admin_workspaces` de antes
    visible: (p) => p.can_create_workspaces ?? p.can_admin_workspaces,
  },
  { to: "/equipe", label: "Equipe", icon: Users, visible: (p) => p.kind === "partner" },
  // equipe AG3 pelo Painel: só o admin global (adendo nj)
  {
    to: "/equipe-ag3",
    label: "Equipe AG3",
    icon: Users,
    visible: (p) => p.can_manage_staff === true,
  },
  { to: "/marca", label: "Marca", icon: Palette, visible: (p) => p.kind === "partner" },
  {
    to: "/auditoria",
    label: "Auditoria",
    icon: ScrollText,
    visible: (p) => notFinance(p) && canSeeAudit(p),
  },
  { to: "/artigos", label: "Artigos de ajuda", icon: BookOpen, visible: notFinance },
  // balões explicativos do app (adendo og): textos gerais, só a equipe AG3 edita
  {
    to: "/baloes",
    label: "Balões explicativos",
    icon: MessageSquareText,
    visible: (p) => p.kind === "ag3" && notFinance(p),
  },
  { to: "/conta", label: "Minha conta", icon: UserRound, visible: always },
];

export const visibleNav = (panel: Panel) => NAV_ITEMS.filter((item) => item.visible(panel));

export const canSee = (panel: Panel, path: string) =>
  NAV_ITEMS.find((item) => item.to === path)?.visible(panel) ?? true;
