"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Toaster } from "sonner";
import {
  FileText,
  History,
  LayoutDashboard,
  LayoutTemplate,
  Layers,
  Menu,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useSettings } from "@/lib/store/settings";
import { useTemplates } from "@/lib/store/templates";
import { useWorkspace } from "@/lib/store/workspace";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/format", label: "Format Document", icon: FileText },
  { href: "/format/batch", label: "Batch Processing", icon: Layers },
  { href: "/templates", label: "My Templates", icon: LayoutTemplate },
  { href: "/recent", label: "Recent Documents", icon: History },
  { href: "/settings", label: "Settings", icon: Settings },
];

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="relative grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground shadow-sm">
        <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M5 6h14M5 10h9M5 14h14M5 18h7" />
        </svg>
        <span className="absolute -right-1 -bottom-1 size-3 rounded-full border-2 border-sidebar bg-success" />
      </div>
      <div className="leading-tight">
        <div className="text-[14px] font-semibold tracking-tight">Smart Word Formatter</div>
        <div className="text-[11px] text-muted-foreground">Document Styling Studio</div>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const theme = useSettings((s) => s.theme);
  const update = useSettings((s) => s.update);
  const loadTemplates = useTemplates((s) => s.load);
  const file = useWorkspace((s) => s.file);

  useEffect(() => {
    loadTemplates();
  }, [loadTemplates]);

  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
      root.classList.toggle("dark", dark);
    };
    apply();
    if (theme === "system") {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      mq.addEventListener("change", apply);
      return () => mq.removeEventListener("change", apply);
    }
  }, [theme]);

  useEffect(() => setOpen(false), [pathname]);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : href === "/format" ? pathname === "/format" : pathname.startsWith(href);
  const isDark = theme === "dark";

  const nav = (
    <nav className="flex flex-1 flex-col gap-0.5 px-3">
      {NAV.map((n) => (
        <Link
          key={n.href}
          href={n.href}
          className={cn(
            "group flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13.5px] font-medium text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground",
            isActive(n.href) && "bg-card text-foreground shadow-xs ring-1 ring-border",
          )}
        >
          <n.icon className={cn("size-4", isActive(n.href) && "text-primary")} />
          <span className="flex-1">{n.label}</span>
          {n.href === "/format" && file && <span className="size-1.5 rounded-full bg-primary" title="Document open" />}
        </Link>
      ))}
    </nav>
  );

  return (
    <TooltipProvider>
      <div className="flex h-dvh overflow-hidden">
        {/* Desktop sidebar */}
        <aside className="hidden w-60 shrink-0 flex-col border-r bg-sidebar lg:flex">
          <div className="px-5 pt-5 pb-6">
            <Logo />
          </div>
          {nav}
          <div className="m-3 rounded-lg border bg-card p-3 text-[12px] text-muted-foreground">
            <div className="mb-1 flex items-center gap-1.5 font-medium text-foreground">
              <ShieldCheck className="size-3.5 text-success" /> Processed in your browser
            </div>
            Documents never leave this device unless you use the API.
          </div>
          <button
            onClick={() => update({ theme: isDark ? "light" : "dark" })}
            className="mx-3 mb-4 flex items-center gap-2 rounded-md px-2.5 py-2 text-[13px] text-muted-foreground hover:bg-accent/60 hover:text-foreground cursor-pointer"
          >
            {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
            {isDark ? "Light mode" : "Dark mode"}
          </button>
        </aside>

        {/* Mobile top bar + drawer */}
        <div className="fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between border-b bg-sidebar/95 px-4 backdrop-blur lg:hidden">
          <Logo />
          <button onClick={() => setOpen(!open)} className="rounded-md p-2 hover:bg-accent cursor-pointer" aria-label="Menu">
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
        {open && (
          <div className="fixed inset-0 top-14 z-30 bg-sidebar pt-3 lg:hidden">
            {nav}
          </div>
        )}

        <main className="flex min-w-0 flex-1 flex-col overflow-hidden pt-14 lg:pt-0">{children}</main>
      </div>
      <Toaster position="bottom-right" richColors closeButton />
    </TooltipProvider>
  );
}
