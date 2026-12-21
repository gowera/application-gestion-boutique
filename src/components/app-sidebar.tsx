import { Link, useRouterState } from "@tanstack/react-router";
import {
  LayoutDashboard, Package, ShoppingCart, Receipt, Users, Wallet, Settings as SettingsIcon,
  Inbox, UserCog, Zap, Boxes, Wrench, Home, FolderTree, ChartBar, ShoppingBag, Briefcase, Activity, FileText, Users2, History, RefreshCw,
} from "lucide-react";
import appIcon from "@/assets/brand/gestion-stock-icon.png";
import { useLogoUrl } from "@/lib/logo";
import { useSettings } from "@/lib/currency";
import { useAllowedMenus } from "@/lib/permissions";
import {
  Sidebar, SidebarContent, SidebarGroup, SidebarGroupContent, SidebarGroupLabel,
  SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar,
} from "@/components/ui/sidebar";

const groups: { label: string; items: { title: string; url: string; icon: typeof Zap }[] }[] = [
  {
    label: "Pilotage",
    items: [
      { title: "Tableau de bord", url: "/admin", icon: LayoutDashboard },
      { title: "Vente directe (POS)", url: "/admin/pos", icon: ShoppingCart },
    ],
  },
  {
    label: "Commercial",
    items: [
      { title: "Ventes", url: "/admin/sales", icon: Receipt },
      { title: "Documents", url: "/admin/documents", icon: FileText },
    ],
  },
  {
    label: "Stock & achats",
    items: [
      { title: "Produits & stock", url: "/admin/products", icon: Package },
      { title: "Traçabilité stock", url: "/admin/stock", icon: Activity },
      { title: "Catégories", url: "/admin/categories", icon: FolderTree },
    ],
  },
  {
    label: "Finance & RH",
    items: [
      { title: "Rapports de caisse", url: "/admin/reports", icon: ChartBar },
    ],
  },
  {
    label: "Configuration",
    items: [
      { title: "Espace équipe", url: "/admin/team", icon: Users2 },
      { title: "Rôles utilisateurs", url: "/admin/users", icon: UserCog },
      { title: "Historique & audit", url: "/admin/history", icon: History },
      { title: "Paramètres", url: "/admin/settings", icon: SettingsIcon },
    ],
  },
];

export function AppSidebar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { allowed } = useAllowedMenus();
  const logoUrl = useLogoUrl();
  const { data: settings } = useSettings();
  const visibleGroups = groups
    .map((g) => ({ ...g, items: g.items.filter((i) => allowed.includes(i.url)) }))
    .filter((g) => g.items.length > 0);
  const { isMobile, setOpenMobile } = useSidebar();
  const closeOnMobile = () => { if (isMobile) setOpenMobile(false); };
  const isActive = (url: string) =>
    url === "/admin" ? pathname === "/admin" : pathname === url || pathname.startsWith(url + "/");

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="border-b border-sidebar-border/50">
        <Link to="/admin" onClick={closeOnMobile} className="flex items-center gap-2 px-2 py-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-md bg-card p-1 text-primary shadow-sm">
            {logoUrl ? <img src={logoUrl} alt="Logo" className="h-7 w-7 object-contain" /> : <img src={appIcon} alt="Gestion Stock" className="h-7 w-7 object-contain" />}
          </div>
          <div className="flex flex-col leading-tight group-data-[collapsible=icon]:hidden">
            <span className="text-display text-sm font-bold text-sidebar-foreground">{settings?.shop_name || "Ma boutique"}</span>
            <span className="text-[10px] uppercase tracking-widest text-sidebar-foreground/60">Gestion</span>
          </div>
        </Link>
      </SidebarHeader>
      <SidebarContent>
        {visibleGroups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map((item) => (
                  <SidebarMenuItem key={item.url}>
                    <SidebarMenuButton asChild isActive={isActive(item.url)} tooltip={item.title}>
                      <Link to={item.url} onClick={closeOnMobile}>
                        <item.icon />
                        <span>{item.title}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
    </Sidebar>
  );
}
