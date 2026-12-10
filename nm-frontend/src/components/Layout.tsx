import clsx from "clsx";
import {
  BarChart3,
  Bell,
  ChevronRight,
  FolderTree,
  HeartPulse,
  LayoutDashboard,
  Mail,
  ShieldCheck,
  Tag,
} from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/events", label: "Events", icon: Mail },
  { to: "/event-types", label: "Event types", icon: Tag },
  { to: "/event-categories", label: "Event categories", icon: FolderTree },
  { to: "/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/assessments/lookup", label: "Request and layer lookup", icon: ShieldCheck },
  { to: "/health", label: "Health", icon: HeartPulse },
];

export function Layout() {
  return (
    <div className="min-h-screen bg-[#f7f9f8]">
      <aside className="fixed inset-y-0 left-0 z-40 flex w-[260px] flex-col border-r border-emerald-950/10 bg-[#102c25] text-white shadow-[4px_0_24px_rgba(15,45,35,0.06)]">
        {/* Brand */}
        <div className="border-b border-white/[0.08] px-6 py-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 shadow-lg shadow-emerald-950/30 ring-1 ring-white/10">
              <Bell
                className="h-[19px] w-[19px] text-white"
                strokeWidth={2.2}
              />
            </div>

            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-400">
                Secuscope
              </p>
              <h1 className="mt-1 text-[13px] font-semibold leading-5 tracking-tight text-white">
                Notification
                <span className="block text-slate-300">Management</span>
              </h1>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <div className="px-4 pb-2 pt-7">
          <p className="px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-emerald-500/80">
            Workspace
          </p>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-2">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) =>
                clsx(
                  "group relative flex items-center gap-3 rounded-lg px-3 py-[11px] text-[13px] font-medium transition-all duration-200",
                  isActive
                    ? "bg-emerald-600 text-white shadow-md shadow-emerald-950/20"
                    : "text-slate-300 hover:bg-white/[0.06] hover:text-white",
                )
              }
            >
              {({ isActive }) => (
                <>
                  <item.icon
                    className={clsx(
                      "h-[17px] w-[17px] shrink-0 transition-colors",
                      isActive
                        ? "text-white"
                        : "text-slate-400 group-hover:text-emerald-300",
                    )}
                    strokeWidth={isActive ? 2.2 : 1.8}
                  />

                  <span className="flex-1">{item.label}</span>

                  {isActive && (
                    <ChevronRight
                      className="h-4 w-4 text-emerald-100"
                      strokeWidth={2}
                    />
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Bottom section */}
        <div className="px-4 pb-4">
          <div className="mb-4 rounded-xl border border-white/[0.08] bg-white/[0.04] p-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
              </div>

              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-200">
                  System status
                </p>
                <div className="mt-1 flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_7px_rgba(52,211,153,0.6)]" />
                  <span className="text-[10px] text-slate-400">
                    Monitoring enabled
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-white/[0.08] px-2 pt-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                  Environment
                </p>
                <p className="mt-1 text-[11px] font-medium text-slate-300">
                  secuscope.net
                </p>
              </div>

              <span className="rounded-md border border-emerald-400/20 bg-emerald-400/10 px-2 py-1 text-[9px] font-bold uppercase tracking-wider text-emerald-300">
                Live API
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <main className="ml-[260px] min-h-screen min-w-0">
        <Outlet />
      </main>
    </div>
  );
}
