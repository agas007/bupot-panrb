"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { 
  LayoutDashboard, 
  FileSpreadsheet, 
  Users, 
  Settings, 
  X,
  Shield,
  User as UserIcon,
  Sparkles,
  Info,
  Check,
  Sun,
  Moon,
  Languages,
  History,
  LogOut,
  FileText,
  PanelLeftClose,
  PanelLeftOpen,
  Settings2,
  Bell,
  CheckCircle2,
  AlertCircle,
  Scale,
  Archive,
  ReceiptText,
  Database,
  Building2
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { clearSession, readSession, touchSession, SESSION_MAX_AGE_MS, getSessionUser } from "@/lib/auth-session";
import { canAccessArchive, isAdminRole } from "@/lib/roles";
import { MigrationNotice } from "@/components/MigrationNotice";
import { MigrationLandingPage } from "@/components/MigrationLandingPage";

interface Colleague {
  id: number;
  name: string;
  role: string;
  username: string;
}

interface Notification {
  id: number;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  createdAt: string;
}

const INACTIVITY_LIMIT = SESSION_MAX_AGE_MS;

export function Layout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { language, setLanguage, t } = useLanguage();
  const [mounted, setMounted] = useState(false);
  const [showAnnouncement, setShowAnnouncement] = useState(false);
  const [announcementTab, setAnnouncementTab] = useState<"v1.6.1" | "v1.6.0">("v1.6.1");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [currentUser, setCurrentUser] = useState<Colleague | null>(null);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  
  // 🔥 NEW: Notifications State
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const unreadCount = notifications.filter(n => !n.isRead).length;
  const desktopNotifRef = useRef<HTMLDivElement>(null);
  const mobileNotifRef = useRef<HTMLDivElement>(null);

  const MODAL_VERSION = "1.6.1";

  const fetchNotifications = useCallback(async () => {
    if (!currentUser) return;
    try {
      const res = await fetch("/api/notifications", {
        headers: {
          "x-simulated-username": currentUser.username
        }
      });
      if (res.ok) {
        const data = await res.json();
        setNotifications(data);
      }
    } catch (err) {
      console.error("Failed to fetch notifications:", err);
    }
  }, [currentUser]);

  const markAsRead = async (id?: number, all: boolean = false) => {
    if (!currentUser) return;
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: {
          "x-simulated-username": currentUser.username,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ id, all })
      });
      if (res.ok) fetchNotifications();
    } catch (err) {
      console.error("Failed to mark notification as read:", err);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
    
    if (typeof window !== "undefined") {
      const lastSeen = localStorage.getItem("bupot_announcement_seen");
      if (lastSeen !== MODAL_VERSION) {
        setTimeout(() => setShowAnnouncement(true), 1000);
      }

      const savedTheme = localStorage.getItem("bupot_theme") as "light" | "dark" | null;
      if (savedTheme) {
        setTheme(savedTheme);
        document.documentElement.setAttribute("data-theme", savedTheme);
      } else if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
        setTheme("dark");
        document.documentElement.setAttribute("data-theme", "dark");
      }

      const savedCollapsed = localStorage.getItem("bupot_sidebar_collapsed");
      if (savedCollapsed === "true") {
        setIsSidebarCollapsed(true);
      }
    }
  }, []);

  useEffect(() => {
    const isPublicRoute = pathname === "/login" || pathname === "/api-docs";

    const initialize = window.setTimeout(() => {
      const session = readSession();
      if (session) {
        setCurrentUser(session.user);
        return;
      }

      void getSessionUser()
        .then((sessionUser) => {
          if (sessionUser) {
            setCurrentUser(sessionUser);
            return;
          }

          if (mounted && !isPublicRoute) {
            setCurrentUser(null);
            router.push("/login");
          }
        })
        .catch(() => {
          if (mounted && !isPublicRoute) {
            setCurrentUser(null);
            router.push("/login");
          }
        });
    }, 0);

    return () => window.clearTimeout(initialize);
  }, [mounted, pathname, router]);

  // Periodic notifications fetch
  useEffect(() => {
    if (currentUser) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      fetchNotifications();
      const intervalMs = 5 * 60 * 1000;
      let interval: number | null = null;

      const schedule = () => {
        if (interval !== null) window.clearTimeout(interval);
        if (document.visibilityState !== "visible") return;
        interval = window.setTimeout(async () => {
          await fetchNotifications();
          schedule();
        }, intervalMs);
      };

      const handleVisibilityChange = () => {
        if (document.visibilityState === "visible") {
          void fetchNotifications();
          schedule();
          return;
        }

        if (interval !== null) {
          window.clearTimeout(interval);
          interval = null;
        }
      };

      document.addEventListener("visibilitychange", handleVisibilityChange);
      schedule();

      return () => {
        if (interval !== null) window.clearTimeout(interval);
        document.removeEventListener("visibilitychange", handleVisibilityChange);
      };
    }
  }, [currentUser, fetchNotifications]);

  const handleLogout = useCallback(async () => {
    try {
      if (currentUser) {
        await fetch("/api/auth/logout", {
          method: "POST",
          body: JSON.stringify({ username: currentUser.username }),
        });
      }
    } catch (err) {
      console.error("Logout log error:", err);
    }
    clearSession();
    setCurrentUser(null);
    router.push("/login");
  }, [currentUser, router]);

  useEffect(() => {
    if (!currentUser) return;

    let logoutTimer: NodeJS.Timeout;
    const isPublicRoute = pathname === "/login" || pathname === "/api-docs";

    const scheduleLogout = () => {
      if (logoutTimer) clearTimeout(logoutTimer);
      logoutTimer = setTimeout(() => {
        console.log("[Security] User inactive for 30 minutes. Logging out...");
        handleLogout();
      }, INACTIVITY_LIMIT);
    };

    const resetTimer = () => {
      touchSession();
      scheduleLogout();
    };

    const syncFromStorage = () => {
      const session = readSession();
      if (session) {
        setCurrentUser(session.user);
        resetTimer();
        return;
      }

      if (logoutTimer) clearTimeout(logoutTimer);
      setCurrentUser(null);
      if (!isPublicRoute) {
        router.push("/login");
      }
    };

    // Events to track activity
    const events = ["mousedown", "keydown", "scroll", "touchstart"];
    events.forEach(event => window.addEventListener(event, resetTimer));
    window.addEventListener("storage", syncFromStorage);

    resetTimer();

    return () => {
      if (logoutTimer) clearTimeout(logoutTimer);
      events.forEach(event => window.removeEventListener(event, resetTimer));
      window.removeEventListener("storage", syncFromStorage);
    };
  }, [currentUser, pathname, router, handleLogout]);

  const toggleSidebar = () => {
    if (window.innerWidth < 1024) {
      setIsMobileMenuOpen(!isMobileMenuOpen);
    } else {
      const newState = !isSidebarCollapsed;
      setIsSidebarCollapsed(newState);
      localStorage.setItem("bupot_sidebar_collapsed", String(newState));
    }
  };

  const toggleTheme = () => {
    const newTheme = theme === "light" ? "dark" : "light";
    setTheme(newTheme);
    localStorage.setItem("bupot_theme", newTheme);
    document.documentElement.setAttribute("data-theme", newTheme);
  };

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (!showNotifications) return;
      const target = event.target as Node;
      const insideDesktop = desktopNotifRef.current?.contains(target);
      const insideMobile = mobileNotifRef.current?.contains(target);
      if (!insideDesktop && !insideMobile) {
        setShowNotifications(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (showNotifications) setShowNotifications(false);
      if (isMobileMenuOpen) setIsMobileMenuOpen(false);
      if (showAnnouncement) setShowAnnouncement(false);
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showNotifications, isMobileMenuOpen, showAnnouncement]);

  useEffect(() => {
    const protectedRoutes = ["/colleagues", "/admin", "/logs"];
    if (mounted && currentUser?.role === "USER" && protectedRoutes.includes(pathname)) {
      router.push("/");
    }
  }, [pathname, currentUser, mounted, router]);

  if (process.env.NEXT_PUBLIC_MIGRATION_NOTICE === "true") {
    return <MigrationLandingPage />;
  }

  type NavSection = "operational" | "master" | "admin" | "account";
  type NavItem = {
    href: string;
    label: string;
    icon: typeof LayoutDashboard;
    minRole?: "USER" | "ADMIN" | "ARCHIVIST";
    section: NavSection;
  };

  const allNavItems: NavItem[] = [
    { href: "/", label: t.nav.beranda, icon: LayoutDashboard, minRole: "USER", section: "operational" },
    { href: "/records", label: t.nav.lembar_kerja, icon: FileSpreadsheet, minRole: "USER", section: "operational" },
    { href: "/reconciliation", label: t.nav.rekonsiliasi_spt, icon: Scale, minRole: "USER", section: "operational" },
    { href: "/admin/archive", label: t.nav.arsip, icon: Archive, minRole: "ARCHIVIST", section: "operational" },
    { href: "/master-penerima-pph21", label: t.nav.master_penerima_pph21, icon: ReceiptText, minRole: "USER", section: "master" },
    { href: "/master-rekanan-bpu", label: language === "ID" ? "Master Rekanan BPU" : "BPU Vendors", icon: Building2, minRole: "USER", section: "master" },
    { href: "/colleagues", label: t.nav.daftar_rekan, icon: Users, minRole: "ADMIN", section: "admin" },
    { href: "/logs", label: t.nav.log_aktivitas, icon: History, minRole: "ADMIN", section: "admin" },
    { href: "/admin", label: t.nav.panel_admin, icon: Settings, minRole: "ADMIN", section: "admin" },
    { href: "/admin/storage", label: t.nav.storage_minio, icon: Database, minRole: "ADMIN", section: "admin" },
    { href: "/api-docs", label: t.nav.dokumentasi_api, icon: FileText, section: "account" },
    { href: "/settings", label: t.nav.pengaturan, icon: Settings2, minRole: "USER", section: "account" },
  ];

  const filteredNavItems = allNavItems.filter(item => {
    if (item.minRole === "ADMIN") return isAdminRole(currentUser?.role);
    if (item.minRole === "ARCHIVIST") return canAccessArchive(currentUser?.role);
    if (item.minRole === "USER") return currentUser !== null;
    return true;
  });

  const allNavSections: Array<{ key: NavSection; title: string; items: NavItem[] }> = [
    {
      key: "operational",
      title: language === "ID" ? "Operasional" : "Operations",
      items: filteredNavItems.filter(item => item.section === "operational"),
    },
    {
      key: "master",
      title: language === "ID" ? "Master Data" : "Master Data",
      items: filteredNavItems.filter(item => item.section === "master"),
    },
    {
      key: "admin",
      title: language === "ID" ? "Sistem & Admin" : "System & Admin",
      items: filteredNavItems.filter(item => item.section === "admin"),
    },
    {
      key: "account",
      title: language === "ID" ? "Akun & Referensi" : "Account & Docs",
      items: filteredNavItems.filter(item => item.section === "account"),
    },
  ];

  const navSections = allNavSections.filter(section => section.items.length > 0);

  const renderNotificationPanel = () => (
    <div className="absolute right-0 mt-3 w-[min(24rem,calc(100vw-2rem))] glass-card bg-card/95! p-5 z-200 shadow-2xl animate-in fade-in slide-in-from-top-4 border border-border flex flex-col gap-4 max-h-[80vh]">
      <div className="flex justify-between items-center bg-accent/8 p-2 rounded-2xl border border-accent/15">
        <div className="flex items-center gap-3 px-2">
          <div className="p-2 bg-accent/15 text-accent rounded-xl"><Bell size={18} /></div>
          <h3 className="font-black text-xs uppercase tracking-widest text-foreground">
            {language === "ID" ? "Notifikasi" : "Notifications"}
          </h3>
        </div>
        <button
          type="button"
          onClick={() => setShowNotifications(false)}
          aria-label={language === "ID" ? "Tutup notifikasi" : "Close notifications"}
          className="p-2 hover:bg-muted/80 rounded-xl transition-colors text-muted-foreground hover:text-foreground cursor-pointer"
        >
          <X size={18} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto pr-1 custom-scrollbar flex flex-col gap-2.5 min-h-[100px] max-h-[400px]">
        {notifications.length === 0 ? (
          <div className="py-16 flex flex-col items-center justify-center text-muted-foreground gap-3 opacity-60">
            <CheckCircle2 size={36} />
            <p className="text-[10px] font-black uppercase tracking-widest">
              {language === "ID" ? "Tidak ada notifikasi" : "No Notifications"}
            </p>
          </div>
        ) : (
          notifications.map(n => (
            <button
              type="button"
              key={n.id}
              className={`w-full p-3.5 rounded-2xl border transition-all text-left flex gap-3.5 cursor-pointer ${
                n.isRead
                  ? "bg-muted/40 border-border/60 opacity-75 hover:opacity-100"
                  : "bg-accent/8 border-accent/25 hover:bg-accent/12 hover:-translate-y-0.5"
              }`}
              onClick={() => markAsRead(n.id)}
            >
              <div className={`p-2 rounded-xl mt-0.5 shrink-0 ${n.type === "WARNING" ? "bg-amber-500/15 text-amber-600 dark:text-amber-400" : "bg-accent/15 text-accent"}`}>
                {n.type === "WARNING" ? <AlertCircle size={16} /> : <Info size={16} />}
              </div>
              <div className="flex flex-col gap-1 flex-1 min-w-0">
                <div className="flex justify-between items-start gap-2">
                  <span className="text-xs font-black tracking-tight leading-snug text-foreground uppercase">{n.title}</span>
                  <span className="text-[10px] font-bold text-muted-foreground whitespace-nowrap">
                    {new Date(n.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground line-clamp-3">{n.message}</p>
                {!n.isRead && (
                  <span className="text-[10px] font-black uppercase tracking-widest text-accent mt-0.5">
                    {language === "ID" ? "Tandai dibaca" : "Mark as read"}
                  </span>
                )}
              </div>
            </button>
          ))
        )}
      </div>

      {unreadCount > 0 && (
        <button
          type="button"
          onClick={() => markAsRead(undefined, true)}
          className="premium-button py-3 text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 group shadow-xl"
        >
          <Check size={16} className="group-hover:scale-110 transition-transform" />
          {language === "ID" ? "Baca Semua" : "Read All"}
        </button>
      )}
    </div>
  );

  if (pathname === "/login") return <><MigrationNotice />{children}</>;

  const shellSurfaceClass = theme === "light"
    ? "bg-gradient-to-b from-white/98 via-white/96 to-white/92 border-border/70 shadow-[0_28px_90px_-36px_rgba(15,23,42,0.22)]"
    : "bg-gradient-to-b from-card/95 via-card/92 to-card/88 border-white/10 shadow-[0_24px_84px_-34px_rgba(0,0,0,0.5)]";

  const shellSurfaceSoftClass = theme === "light"
    ? "bg-white/92 border-border/70"
    : "bg-card/85 border-white/10";

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Mobile Top Bar */}
      <div className={`lg:hidden fixed top-0 left-0 right-0 h-16 rounded-none! z-100 flex items-center justify-between px-6 border-b ${shellSurfaceSoftClass}`}>
        <div className="flex items-center gap-3">
          <div className="bg-accent text-accent-foreground p-2 rounded-xl">
            <FileSpreadsheet size={20} />
          </div>
          <span className="font-bold text-sm tracking-tight">Bupot PANRB</span>
        </div>
        
        <div className="flex items-center gap-2">
           <div ref={mobileNotifRef} className="relative">
             <button
               type="button"
               onClick={() => setShowNotifications(!showNotifications)}
               aria-label={language === "ID" ? "Notifikasi" : "Notifications"}
               className="p-3 bg-muted/70 text-foreground rounded-2xl relative border border-border/60 cursor-pointer"
             >
                <Bell size={20} />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-5 h-5 bg-rose-500 text-white text-[10px] font-black rounded-full flex items-center justify-center border-2 border-background animate-bounce shadow-lg">
                    {unreadCount}
                  </span>
                )}
             </button>
             {showNotifications && renderNotificationPanel()}
           </div>
           <button
             type="button"
             onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
             aria-label={isMobileMenuOpen ? (language === "ID" ? "Tutup menu" : "Close menu") : (language === "ID" ? "Buka menu" : "Open menu")}
             className="p-3 bg-accent text-accent-foreground rounded-2xl shadow-lg active:scale-95 transition-all cursor-pointer"
           >
             {isMobileMenuOpen ? <X size={20} /> : <PanelLeftOpen size={20} />}
           </button>
        </div>
      </div>

      {/* Sidebar Overlay */}
      {isMobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 bg-black/60 backdrop-blur-sm z-110" onClick={() => setIsMobileMenuOpen(false)} />
      )}

      {/* 🔥 NEW: Global Header Toolbar (Only for Desktop) */}
      <div className="hidden lg:flex fixed top-4 right-4 z-100 items-center gap-4">
          <div ref={desktopNotifRef} className="relative">
             <button
               type="button"
               onClick={() => setShowNotifications(!showNotifications)}
               aria-label={language === "ID" ? "Notifikasi" : "Notifications"}
               className={`p-3 glass-card rounded-2xl relative transition-all hover:scale-105 active:scale-95 overflow-visible! cursor-pointer ${showNotifications ? "bg-accent/15 border-accent/40 text-accent" : "hover:bg-muted/80"}`}
             >
                <Bell size={20} className={unreadCount > 0 ? "animate-swing origin-top" : ""} />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-5 h-5 bg-rose-500 text-white text-[10px] font-black rounded-full flex items-center justify-center border-2 border-background shadow-lg">
                    {unreadCount}
                  </span>
                )}
             </button>

             {showNotifications && renderNotificationPanel()}
          </div>
      </div>

      <aside className={`
        fixed left-0 top-0 h-full z-120 lg:z-50 transition-all duration-500 ease-in-out flex flex-col p-4 gap-6
        ${isMobileMenuOpen ? "translate-x-0 w-[280px]" : "-translate-x-full w-[280px] lg:translate-x-0"} 
        ${isSidebarCollapsed ? "lg:w-22" : "lg:w-60"}
        overflow-visible! lg:h-screen lg:rounded-r-[1.75rem] lg:rounded-l-none lg:border-l-0 ${shellSurfaceClass}
      `}>
        <button 
          onClick={toggleSidebar}
          className="hidden lg:flex absolute -right-4 top-1/2 -translate-y-1/2 bg-accent text-accent-foreground p-2 rounded-full shadow-xl hover:scale-110 transition-all z-60 border-2 border-background"
        >
          {isSidebarCollapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
        </button>

        <div className={`flex items-center gap-3 px-2 py-2 overflow-hidden ${isSidebarCollapsed ? "justify-center" : ""}`}>
          <div className="bg-accent text-accent-foreground p-2 rounded-xl shrink-0">
            <FileSpreadsheet size={24} />
          </div>
              {!isSidebarCollapsed && (
                <div className="flex flex-col animate-in fade-in slide-in-from-left-4 text-left">
                  <span className="font-bold text-lg tracking-tight leading-none mb-1">Bupot PANRB</span>
                  <span className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground">{t.nav.internal_system}</span>
                </div>
              )}
        </div>

        <Link 
          href="/settings"
          onClick={() => setIsMobileMenuOpen(false)}
          className={`bg-muted/70 p-3 rounded-xl flex items-center gap-3 overflow-hidden transition-all hover:bg-accent/10 active:scale-95 group border border-transparent hover:border-accent/20 ${isSidebarCollapsed ? "justify-center" : ""}`}
        >
          <div className={`p-2 rounded-lg shrink-0 transition-transform group-hover:scale-110 ${currentUser?.role === "ADMIN" ? "bg-accent/10 text-accent" : currentUser?.role === "ARCHIVIST" ? "bg-sky-500/10 text-sky-500" : "bg-primary/10 text-primary"}`}>
            {currentUser?.role === "ADMIN" ? <Shield size={18} /> : currentUser?.role === "ARCHIVIST" ? <Archive size={18} /> : <UserIcon size={18} />}
          </div>
              {!isSidebarCollapsed && (
                <div className="flex flex-col min-w-0 animate-in fade-in slide-in-from-left-4 text-left">
                  <span className="text-xs font-bold truncate group-hover:text-accent transition-colors">{currentUser?.name || "Visitor"}</span>
                  <span className="text-[10px] text-muted-foreground uppercase">{currentUser?.role || "GUEST"} MODE</span>
                </div>
              )}
        </Link>

        <nav className="flex flex-col gap-1 flex-1 overflow-y-auto pr-1 custom-scrollbar min-h-0">
          {navSections.map((section, sectionIdx) => (
            <div key={section.key} className="flex flex-col gap-1">
              {!isSidebarCollapsed ? (
                <span className={`px-3 text-[10px] font-bold uppercase tracking-widest text-muted-foreground/70 ${sectionIdx > 0 ? "pt-3 pb-1" : "pb-1"}`}>
                  {section.title}
                </span>
              ) : (
                sectionIdx > 0 && <div className="border-t border-border/60 my-1.5 mx-2" />
              )}
              {section.items.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setIsMobileMenuOpen(false)}
                    title={isSidebarCollapsed ? item.label : undefined}
                    className={`flex items-center gap-3 px-4 py-2.5 rounded-xl transition-all ${
                      isActive 
                        ? (theme === "dark" 
                            ? "bg-primary text-primary-foreground shadow-lg" 
                            : "bg-accent/10 text-accent shadow-sm ring-1 ring-accent/20") 
                        : theme === "light"
                          ? "text-foreground/72 hover:bg-muted/80 hover:text-foreground"
                          : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                    } ${isSidebarCollapsed ? "justify-center" : ""}`}
                  >
                    <Icon size={20} className="shrink-0" />
                    {!isSidebarCollapsed && <span className="font-medium text-sm truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="mt-auto border-t border-border pt-4 px-2 flex flex-col gap-1 overflow-hidden">
          <div className={`flex flex-wrap items-center gap-1 ${isSidebarCollapsed ? "flex-col" : "flex-row"}`}>
            <button onClick={() => setShowAnnouncement(true)} className="flex-1 flex items-center gap-2 text-foreground/75 hover:text-accent p-2 rounded-lg hover:bg-accent/8 justify-center transition-colors" title={t.nav.fitur_baru}>
              <Sparkles size={16} />
              {!isSidebarCollapsed && <span className="font-medium text-[11px] uppercase tracking-wider">{t.nav.fitur_baru}</span>}
            </button>
            <button onClick={toggleTheme} className="flex-1 flex items-center gap-2 text-foreground/75 hover:text-foreground p-2 rounded-lg hover:bg-muted/80 justify-center transition-colors">
              {theme === "light" ? <Moon size={16} /> : <Sun size={16} />}
              {!isSidebarCollapsed && <span className="font-medium text-[11px] uppercase tracking-wider">{theme === "light" ? t.nav.mode_gelap : t.nav.mode_terang}</span>}
            </button>
            <button onClick={() => setLanguage(language === "ID" ? "EN" : "ID")} className="flex-1 flex items-center gap-2 text-foreground/75 hover:text-foreground p-2 rounded-lg hover:bg-muted/80 justify-center transition-colors" title={t.nav.ganti_bahasa}>
              <Languages size={16} />
              {!isSidebarCollapsed && <span className="font-medium text-[11px] uppercase tracking-wider">{language}</span>}
            </button>
          </div>
          
          <button onClick={handleLogout} className={`w-full flex items-center gap-3 text-foreground/70 hover:text-rose-500 cursor-pointer transition-colors p-2 rounded-lg hover:bg-rose-500/8 group ${isSidebarCollapsed ? "justify-center" : ""}`}>
             <LogOut size={20} className="group-hover:translate-x-1 transition-transform" />
             {!isSidebarCollapsed && <span className="font-medium text-sm">{t.nav.keluar}</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className={`min-w-0 flex-1 p-4 pt-24 lg:pt-12 transition-all duration-500 ${isSidebarCollapsed ? "lg:ml-[5.5rem]" : "lg:ml-[15rem]"}`}>
        <MigrationNotice />
        <div className="container min-w-0 max-w-full">{children}</div>
      </main>

      {/* Modern Announcement Modal v1.6.1 */}
      {showAnnouncement && mounted && (
         <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-9999 flex items-center justify-center p-4">
            <div className="glass-card bg-slate-900/95! border-white/10! w-full max-w-2xl p-8 flex flex-col gap-6 shadow-2xl animate-in zoom-in duration-300">
               <div className="flex justify-between items-start text-left gap-4">
                  <div className="flex items-center gap-4">
                     <div className="bg-accent/20 text-accent p-3 rounded-2xl animate-pulse">
                        <Sparkles size={32} />
                     </div>
                     <div className="flex flex-col gap-1">
                        <h2 className="text-2xl font-black uppercase tracking-tight text-white">Rilis v1.6.1 Stabil</h2>
                        <span className="text-accent text-[10px] font-bold uppercase tracking-[0.2em]">Perapian UI/UX, Navigasi Sidebar & Filter Cepat</span>
                     </div>
                  </div>
                  <button onClick={() => setShowAnnouncement(false)} className="p-2 hover:bg-white/10 rounded-full transition-all text-white/40 hover:text-white"><X size={24}/></button>
               </div>

               <div className="flex gap-2 bg-white/5 p-1 rounded-xl">
                  <button onClick={() => setAnnouncementTab("v1.6.1")} className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${announcementTab === "v1.6.1" ? "bg-accent text-white shadow-lg shadow-accent/20" : "text-white/40"}`}>LATEST v1.6.1</button>
                  <button onClick={() => setAnnouncementTab("v1.6.0")} className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${announcementTab === "v1.6.0" ? "bg-white/20 text-white" : "text-white/40"}`}>PREVIOUS v1.6.0</button>
               </div>

               <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-[0.25em] text-white/30">
                  <span>Sebelum</span>
                  <span>Sesudah</span>
               </div>

               {announcementTab === "v1.6.1" ? (
                 <div className="overflow-hidden rounded-3xl border border-white/10 bg-white/5">
                    <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-white/10">
                       <div className="p-6 md:p-7">
                          <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-white/35">Sebelum</p>
                          <h3 className="mt-2 text-lg font-black text-white">Navigasi & filter masih manual</h3>
                          <ul className="mt-4 space-y-3 text-sm leading-relaxed text-white/65">
                             <li className="flex gap-3">
                                <span className="text-white/25">•</span>
                                <span>Menu sidebar belum terkelompok & dropdown Light Mode kurang kontras.</span>
                             </li>
                             <li className="flex gap-3">
                                <span className="text-white/25">•</span>
                                <span>Kartu kendala/unassigned di Beranda belum bisa diklik langsung ke filter.</span>
                             </li>
                             <li className="flex gap-3">
                                <span className="text-white/25">•</span>
                                <span>Modal & dropdown belum mendukung tombol Esc maupun toast konfirmasi.</span>
                             </li>
                          </ul>
                       </div>

                       <div className="p-6 md:p-7 bg-accent/10">
                          <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-accent/80">Sesudah</p>
                          <h3 className="mt-2 text-lg font-black text-white">Workflow lebih cepat & rapi</h3>
                          <ul className="mt-4 space-y-3 text-sm leading-relaxed text-white/80">
                             <li className="flex gap-3">
                                <span className="text-accent">•</span>
                                <span>Sidebar dikelompokkan per kategori + panel notifikasi & Light Mode diperjelas.</span>
                             </li>
                             <li className="flex gap-3">
                                <span className="text-accent">•</span>
                                <span>Kartu Beranda langsung membuka Lembar Kerja terfilter + Active Filter Chips.</span>
                             </li>
                             <li className="flex gap-3">
                                <span className="text-accent">•</span>
                                <span>Dukungan tombol Esc untuk tutup modal/pilihan + toast feedback aksi sukses.</span>
                             </li>
                          </ul>
                       </div>
                    </div>

                    <div className="border-t border-white/10 px-6 py-4 flex flex-wrap gap-2 bg-black/10">
                       <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-white/70">Sidebar Polish</span>
                       <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-white/70">Quick Filter</span>
                       <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-white/70">Esc &amp; Toast</span>
                       <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-white/70">v1.6.1 Patch</span>
                    </div>
                 </div>
               ) : (
                 <div className="overflow-hidden rounded-3xl border border-white/10 bg-white/5">
                    <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-white/10">
                       <div className="p-6 md:p-7">
                          <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-white/35">Sebelum</p>
                          <h3 className="mt-2 text-lg font-black text-white">Non-21 belum bisa ekspor XML</h3>
                          <ul className="mt-4 space-y-3 text-sm leading-relaxed text-white/65">
                             <li className="flex gap-3">
                                <span className="text-white/25">•</span>
                                <span>PPh 22, 23, dan Final 4(2) masih harus input manual satu per satu di Coretax.</span>
                             </li>
                             <li className="flex gap-3">
                                <span className="text-white/25">•</span>
                                <span>Belum ada Master Rekanan untuk menyimpan NPWP/NIK vendor.</span>
                             </li>
                             <li className="flex gap-3">
                                <span className="text-white/25">•</span>
                                <span>Nama rekanan dari SPANExt masih sering menyisakan tanda strip (-) di belakang.</span>
                             </li>
                          </ul>
                       </div>

                       <div className="p-6 md:p-7 bg-accent/10">
                          <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-accent/80">Sesudah</p>
                          <h3 className="mt-2 text-lg font-black text-white">Ekspor Bulk XML BPU Coretax</h3>
                          <ul className="mt-4 space-y-3 text-sm leading-relaxed text-white/80">
                             <li className="flex gap-3">
                                <span className="text-accent">•</span>
                                <span>Ekspor XML &lt;BpuBulk&gt; satuan maupun bulk untuk PPh 22, 23, & 4(2) dengan referensi DJP.</span>
                             </li>
                             <li className="flex gap-3">
                                <span className="text-accent">•</span>
                                <span>Master Rekanan BPU menyimpan NPWP agar transaksi berikutnya siap ekspor otomatis.</span>
                             </li>
                             <li className="flex gap-3">
                                <span className="text-accent">•</span>
                                <span>Kelola BPU menyatu di modal Selesaikan + nama rekanan otomatis bersih dari strip.</span>
                             </li>
                          </ul>
                       </div>
                    </div>

                    <div className="border-t border-white/10 px-6 py-4 flex flex-wrap gap-2 bg-black/10">
                       <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-white/70">BpuBulk XML</span>
                       <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-white/70">PPh 22 / 23 / 4(2)</span>
                       <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-white/70">Master Rekanan</span>
                       <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-white/70">v1.6.0 Release</span>
                    </div>
                 </div>
               )}

               <button onClick={() => { setShowAnnouncement(false); localStorage.setItem("bupot_announcement_seen", MODAL_VERSION); }} className="premium-button py-4 font-black text-sm uppercase tracking-widest flex items-center justify-center gap-3">
                  SIAP, GUNAKAN SEKARANG! <Check size={20} />
               </button>
            </div>
         </div>
      )}
    </div>
  );
}
