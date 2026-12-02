"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutGrid,
  Cpu,
  BarChart3,
  SlidersHorizontal,
  Users,
  Info,
  LogOut,
  ChevronsUpDown,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { HalftoneWave } from "@/components/halftone-wave";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { Separator } from "@/components/ui/separator";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  matchPaths: string[];
}

const NAV_ITEMS: NavItem[] = [
  {
    label: "Overview",
    href: "/",
    icon: LayoutGrid,
    matchPaths: ["/", "/dashboard"],
  },
  {
    label: "Edge hardware",
    href: "/nodes",
    icon: Cpu,
    matchPaths: ["/nodes"],
  },
  {
    label: "Analytics & logs",
    href: "/analytics",
    icon: BarChart3,
    matchPaths: ["/analytics"],
  },
  {
    label: "System settings",
    href: "/settings",
    icon: SlidersHorizontal,
    matchPaths: ["/settings"],
  },
  {
    label: "User settings",
    href: "/users",
    icon: Users,
    matchPaths: ["/users"],
  },
  {
    label: "About",
    href: "/about",
    icon: Info,
    matchPaths: ["/about"],
  },
];

interface AppShellProps {
  breadcrumb: string;
  isOnline?: boolean;
  children: React.ReactNode;
}

function getInitials(name?: string): string {
  if (!name) return "U";
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export function AppShell({
  breadcrumb,
  isOnline = true,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen lg:h-screen w-full flex bg-background text-foreground lg:overflow-hidden">
      {/* Left Teal Sidebar */}
      <aside className="relative overflow-hidden w-56 shrink-0 bg-sidebar text-sidebar-foreground flex flex-col border-r border-sidebar-border">
        <div className="px-4 py-4 flex items-center gap-2.5">
          <div className="size-8 rounded-lg bg-white/95 p-1 flex items-center justify-center shrink-0 shadow-xs">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.png"
              alt="THERMOEDGEVISION Logo"
              className="size-full object-contain"
            />
          </div>
          <span className="font-bold tracking-wider text-sm truncate">
            THERMOEDGEVISION
          </span>
        </div>

        <div className="px-4 pt-1 pb-2">
          <span className="text-[11px] font-bold tracking-widest text-foreground/80 uppercase">
            Workspace
          </span>
        </div>

        <nav className="relative z-10 px-2.5 flex flex-col gap-1">
          {NAV_ITEMS.filter(
            (item) =>
              (item.href !== "/settings" && item.href !== "/users") ||
              user?.role === "admin"
          ).map((item) => {
            const Icon = item.icon;
            const isActive = item.matchPaths.includes(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
                  isActive
                    ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-sm"
                    : "text-sidebar-foreground/90 hover:bg-sidebar-foreground/10"
                )}
              >
                <Icon className="size-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Halftone Wave + Clean Shadcn-style Sidebar Footer */}
        <div className="relative mt-auto flex flex-col">
          <HalftoneWave className="w-full h-56 shrink-0" />

          {user && (
            <div className="relative z-10 p-2 border-t border-sidebar-border/50 bg-sidebar/85 backdrop-blur-xs">
              <DropdownMenu>
                <DropdownMenuTrigger className="w-full flex items-center gap-2.5 rounded-lg p-2 text-start text-sm transition-colors hover:bg-sidebar-foreground/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring cursor-pointer">
                  <Avatar className="size-8 rounded-lg shrink-0">
                    <AvatarFallback className="rounded-lg bg-sidebar-foreground/20 text-sidebar-foreground text-xs font-semibold">
                      {getInitials(user.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="grid flex-1 text-start text-sm leading-tight min-w-0">
                    <span className="truncate text-xs font-semibold text-sidebar-foreground">
                      {user.name}
                    </span>
                    <span className="truncate text-[11px] text-sidebar-foreground/75">
                      {user.email}
                    </span>
                  </div>
                  <ChevronsUpDown className="size-4 shrink-0 text-sidebar-foreground/75" />
                </DropdownMenuTrigger>

                <DropdownMenuContent
                  align="end"
                  side="right"
                  sideOffset={8}
                  className="min-w-56 rounded-lg"
                >
                  <DropdownMenuGroup>
                    <DropdownMenuLabel className="p-0 font-normal">
                      <div className="flex items-center gap-2 px-2 py-1.5 text-start text-sm">
                        <Avatar className="size-8 rounded-lg">
                          <AvatarFallback className="rounded-lg bg-secondary text-secondary-foreground text-xs font-semibold">
                            {getInitials(user.name)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="grid flex-1 text-start text-sm leading-tight min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-semibold text-foreground">
                              {user.name}
                            </span>
                            <Badge variant="secondary" className="text-[9px] px-1.5 py-0 capitalize">
                              {user.role}
                            </Badge>
                          </div>
                          <span className="truncate text-[11px] text-muted-foreground">
                            {user.email}
                          </span>
                        </div>
                      </div>
                    </DropdownMenuLabel>
                  </DropdownMenuGroup>

                  <DropdownMenuSeparator />

                  <DropdownMenuGroup>
                    {user.role === "admin" && (
                      <DropdownMenuItem onClick={() => router.push("/settings")}>
                        <ShieldCheck />
                        <span>System settings</span>
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem onClick={() => router.push("/about")}>
                      <Info />
                      <span>About workspace</span>
                    </DropdownMenuItem>
                  </DropdownMenuGroup>

                  <DropdownMenuSeparator />

                  <DropdownMenuGroup>
                    <DropdownMenuItem variant="destructive" onClick={logout}>
                      <LogOut />
                      <span>Log out</span>
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col">
        {/* Top Breadcrumb Bar */}
        <header className="h-11 px-5 bg-card flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted-foreground">Workspace</span>
            <span className="text-muted-foreground">/</span>
            <span className="font-medium text-foreground">{breadcrumb}</span>
          </div>

          <div className="flex items-center gap-2 text-xs font-medium">
            <span
              className={cn(
                "size-2 rounded-full",
                isOnline ? "bg-emerald-500" : "bg-destructive"
              )}
            />
            <span
              className={cn(
                isOnline ? "text-emerald-700" : "text-destructive"
              )}
            >
              {isOnline ? "System online" : "Backend offline"}
            </span>
          </div>
        </header>
        <Separator />

        <main className="flex-1 min-h-0 p-3.5 lg:p-4 overflow-y-auto lg:overflow-hidden flex flex-col">
          {children}
        </main>
      </div>
    </div>
  );
}
