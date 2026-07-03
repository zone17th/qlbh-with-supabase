import { Bell, LogOut, Menu, X } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { LogoIcon } from "../components/LogoIcon";
import { getFirstAllowedPath, getVisibleRoutes } from "../routes/routes";
import { queryClient } from "../shared/api/query";
import { useAuth } from "../shared/auth/useAuth";

interface Props {
  activePath: string;
  children: ReactNode;
}

export function AppLayout({ activePath, children }: Props) {
  const location = useLocation();
  const navigate = useNavigate();
  const { logout, profile, user } = useAuth();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const currentPath = activePath || location.pathname;
  const visibleRoutes = getVisibleRoutes(profile);
  const homePath = getFirstAllowedPath(profile);
  const email = user?.email ?? "";
  const initials = email
    .split("@")[0]
    .split(/[._-]+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "US";

  async function handleLogout() {
    await logout();
    queryClient.clear();
    navigate("/login", { replace: true });
  }

  return (
    <div className="min-h-screen bg-canvas font-sans text-ink">
      <header className="fixed top-0 left-0 right-0 z-50 h-[calc(64px+env(safe-area-inset-top))] md:h-[72px] pt-safe bg-white border-b border-divider shadow-sm">
        <div className="h-full px-4 md:px-6 flex items-center gap-3">
          <Link className="flex items-center gap-3 shrink-0" to={homePath} onClick={() => setIsMenuOpen(false)}>
            <LogoIcon size={36} className="md:w-10 md:h-10 shrink-0 drop-shadow-md" />
            <div>
              <strong className="block text-base md:text-lg text-ink leading-tight">MiniSello</strong>
              <small className="block text-muted text-[10px] md:text-xs">Quản lý bán hàng</small>
            </div>
          </Link>

          <nav aria-label="Điều hướng chính" className="hidden lg:flex items-center gap-1 ml-3 min-w-0 flex-1">
            {visibleRoutes.map((route) => {
              const Icon = route.icon;
              const isActive = currentPath === route.path;
              return (
                <Link
                  aria-current={isActive ? "page" : undefined}
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-brand-50 text-brand-700 border border-brand-100/60"
                      : "text-muted hover:bg-canvas hover:text-ink"
                  }`}
                  key={route.path}
                  to={route.path}
                >
                  <Icon size={18} className={isActive ? "text-brand-600" : "text-disabled"} />
                  <span className="whitespace-nowrap">{route.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-2 md:gap-3">
            <button
              aria-label="Thông báo"
              className="hidden sm:inline-flex p-2 text-muted hover:text-ink hover:bg-brand-100/40 rounded-full transition-colors relative"
              type="button"
            >
              <Bell size={20} />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 rounded-full border-2 border-white" />
            </button>
            <button
              aria-label="Hồ sơ cá nhân"
              className="w-8 h-8 md:w-9 md:h-9 rounded-full bg-gradient-to-br from-brand-400 to-brand-600 flex items-center justify-center text-white font-medium text-sm shadow-md"
              onClick={() => {
                setIsMenuOpen(false);
                navigate("/profile");
              }}
              title={email}
              type="button"
            >
              {initials}
            </button>
            <button
              aria-label="Đăng xuất"
              className="p-2 text-muted hover:text-red-600 hover:bg-red-50 rounded-full transition-colors"
              onClick={() => void handleLogout()}
              type="button"
            >
              <LogOut size={20} />
            </button>
            <button
              aria-expanded={isMenuOpen}
              aria-label={isMenuOpen ? "Đóng menu điều hướng" : "Mở menu điều hướng"}
              className="lg:hidden p-2 text-muted hover:text-ink hover:bg-canvas rounded-full transition-colors"
              onClick={() => setIsMenuOpen((value) => !value)}
              type="button"
            >
              {isMenuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>

        {isMenuOpen && (
          <nav
            aria-label="Điều hướng di động"
            className="lg:hidden border-t border-divider bg-white shadow-lg px-3 py-3 space-y-1 max-h-[calc(100vh-72px)] overflow-y-auto"
          >
            {visibleRoutes.map((route) => {
              const Icon = route.icon;
              const isActive = currentPath === route.path;
              return (
                <Link
                  aria-current={isActive ? "page" : undefined}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive ? "bg-brand-50 text-brand-700" : "text-muted hover:bg-canvas hover:text-ink"
                  }`}
                  key={route.path}
                  onClick={() => setIsMenuOpen(false)}
                  to={route.path}
                >
                  <Icon size={20} className={isActive ? "text-brand-600" : "text-disabled"} />
                  {route.label}
                </Link>
              );
            })}
          </nav>
        )}
      </header>

      <main className="w-full min-w-0 pt-[calc(64px+env(safe-area-inset-top))] md:pt-[72px]">
        <div className="p-4 md:p-8 max-w-7xl mx-auto w-full animate-fade-in">{children}</div>
      </main>
    </div>
  );
}
