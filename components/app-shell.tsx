"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Award,
  BookOpen,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  ShieldCheck,
  X,
} from "lucide-react";
import { BrandLogo } from "./brand-logo";
import { LiveClock } from "./live-clock";
import { Button } from "./ui/button";
import type { User } from "@/lib/types";
import { cn } from "@/lib/utils";
const adminMenus = [
  { href: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/bank-soal", label: "Bank Soal", icon: BookOpen },
  {
    href: "/admin/paket-ujian",
    label: "Pengaturan Paket Ujian",
    icon: ClipboardList,
  },
  { href: "/admin/hasil-ujian", label: "Pengecekan Hasil Ujian", icon: Award },
  { href: "/admin/pengawasan", label: "Modul Pengawasan", icon: Monitor },
];
const participantMenus = [
  { href: "/dashboard", label: "Daftar Ujian", icon: ClipboardList },
  { href: "/hasil-ujian", label: "Hasil Ujian Saya", icon: Award },
];
export function AppShell({
  user,
  children,
}: {
  user: User;
  children: React.ReactNode;
}) {
  const pathname = usePathname(),
    router = useRouter();
  const [desktopOpen, setDesktopOpen] = useState(true),
    [mobile, setMobile] = useState(false),
    [mobileOpen, setMobileOpen] = useState(false);
  const [logoutError, setLogoutError] = useState(""),
    [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    try {
      setDesktopOpen(localStorage.getItem("cat-sidebar") !== "closed");
    } catch {}
    const media = matchMedia("(max-width: 767px)");
    const update = () => {
      setMobile(media.matches);
      if (!media.matches) setMobileOpen(false);
    };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);
  useEffect(() => {
    if (mobileOpen && mobile) {
      dialog.current?.showModal();
      document.body.style.overflow = "hidden";
    } else {
      if (dialog.current?.open) {
        dialog.current.close();
        trigger.current?.focus();
      }
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen, mobile]);
  const toggle = () => {
    if (mobile) setMobileOpen((v) => !v);
    else
      setDesktopOpen((v) => {
        try {
          localStorage.setItem("cat-sidebar", v ? "closed" : "open");
        } catch {}
        return !v;
      });
  };
  async function logout() {
    setBusy(true);
    setLogoutError("");
    try {
      const response = await fetch("/api/logout", { method: "POST" });
      if (!response.ok) throw new Error();
      router.replace("/login");
      router.refresh();
    } catch {
      setLogoutError("Logout gagal. Coba lagi.");
      setBusy(false);
    }
  }
  const navigation = (
    <>
      <div className="mb-7 rounded-xl bg-secondary p-4">
        <ShieldCheck className="mb-2 size-6 text-primary" />
        <p className="text-sm font-bold">
          {user.role === "admin" ? "Ruang Administrator" : "Portal Peserta"}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          CAT SIM Jabatan Fungsional
        </p>
      </div>
      <p className="mb-3 px-3 text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
        Menu utama
      </p>
      <nav
        aria-label={`Navigasi ${user.role}`}
        className="flex flex-col gap-1.5"
      >
        {(user.role === "admin" ? adminMenus : participantMenus).map(
          ({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(href + "/");
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition-colors hover:bg-secondary",
                  active && "bg-primary text-white hover:bg-primary",
                )}
              >
                <Icon className="size-4 shrink-0" />
                {label}
              </Link>
            );
          },
        )}
      </nav>
      <div className="mt-10 border-t px-3 pt-4 text-xs leading-relaxed text-muted-foreground">
        Penyelenggaraan ujian yang terintegrasi, terukur, dan terpercaya.
      </div>
    </>
  );
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b bg-card">
        <div className="flex h-16 items-center justify-between gap-4 px-4 md:px-6">
          <div className="flex items-center gap-2">
            <Button
              ref={trigger}
              variant="ghost"
              size="icon-lg"
              aria-label={
                (mobile ? mobileOpen : desktopOpen) ? "Tutup menu" : "Buka menu"
              }
              aria-expanded={mobile ? mobileOpen : desktopOpen}
              aria-controls={mobile ? "mobile-sidebar" : "app-sidebar"}
              onClick={toggle}
            >
              <Menu className="size-5" />
            </Button>
            <Link
              href={user.role === "admin" ? "/admin/dashboard" : "/dashboard"}
              aria-label="CAT SIM JF Dashboard"
            >
              <BrandLogo showSubtitle={false} />
            </Link>
          </div>
          <div className="flex items-center gap-3 md:gap-5">
            <div className="hidden lg:block">
              <LiveClock />
            </div>
            <span className="flex size-9 items-center justify-center rounded-full bg-secondary text-xs font-bold text-primary">
              {user.name
                .split(" ")
                .slice(0, 2)
                .map((p) => p[0])
                .join("")}
            </span>
            <div className="hidden sm:block">
              <p className="max-w-48 truncate text-sm font-semibold">
                {user.name}
              </p>
              <p className="text-xs capitalize text-muted-foreground">
                {user.role}
              </p>
            </div>
            <Button variant="outline" onClick={logout} disabled={busy}>
              <LogOut />
              <span className="hidden sm:inline">Logout</span>
            </Button>
            {logoutError && (
              <p role="alert" className="text-xs text-destructive">
                {logoutError}
              </p>
            )}
          </div>
        </div>
      </header>
      {/* <div className="border-b bg-amber-50 px-4 py-2 text-center text-xs text-amber-900">
        Mode demo · Data Vercel bersifat sementara dan dapat kembali ke data
        awal.
      </div> */}
      <div className="flex">
        <aside
          id="app-sidebar"
          aria-label="Sidebar"
          className={cn(
            "sticky top-16 hidden h-[calc(100dvh-4rem)] w-64 shrink-0 overflow-y-auto border-r bg-card p-4 md:block",
            !desktopOpen && "md:hidden",
          )}
        >
          {navigation}
        </aside>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
      <dialog
        ref={dialog}
        id="mobile-sidebar"
        aria-label="Menu navigasi"
        onCancel={(e) => {
          e.preventDefault();
          setMobileOpen(false);
        }}
        onClick={(e) => {
          if (e.target === dialog.current) setMobileOpen(false);
        }}
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-80 max-w-[85vw] border-0 bg-card p-0 text-foreground shadow-2xl backdrop:bg-black/45"
      >
        <div className="flex items-center justify-between border-b p-4">
          <span className="font-bold">Menu navigasi</span>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMobileOpen(false)}
            aria-label="Tutup menu"
          >
            <X />
          </Button>
        </div>
        <div className="p-4">{navigation}</div>
      </dialog>
    </div>
  );
}
