import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router";
import { useAction, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import {
  Activity as ActivityIcon,
  ArrowRight,
  BarChart3,
  Database,
  Github,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { Brand } from "@/components/Brand";
import { cn } from "@/lib/utils";

// Auto-refresh runs at most once per page session — after that the per-repo
// "Sync now" buttons and the cooldown inside syncAllRepos take over.
let autoSyncStarted = false;

const NAV = [
  { to: "/dashboard", label: "Overview", icon: BarChart3, end: true },
  { to: "/dashboard/activity", label: "Activity", icon: ActivityIcon, end: false },
  { to: "/dashboard/projects", label: "Repositories", icon: Database, end: false },
];

function NavItems({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="flex flex-col gap-1">
      {NAV.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              "flex items-center gap-2.5 border-2 px-3 py-2 text-sm font-medium transition-colors",
              isActive
                ? "border-foreground bg-primary font-semibold text-primary-foreground shadow-hard-sm"
                : "border-transparent text-muted-foreground hover:bg-accent hover:text-foreground",
            )
          }
        >
          <item.icon className="size-4" />
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}

function UserFooter() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  return (
    <div className="border-t-2 border-foreground/10 pt-4">
      <div className="flex items-center gap-2.5">
        <span className="grid size-8 shrink-0 place-items-center border-2 border-foreground/20 bg-secondary font-mono text-xs font-bold uppercase">
          {(user?.name ?? user?.email ?? "?").slice(0, 2)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold">
            {user?.name ?? "Developer"}
          </p>
          <p className="truncate font-mono text-[10px] text-muted-foreground">
            {user?.email ?? "guest account"}
          </p>
        </div>
        <button
          type="button"
          onClick={handleSignOut}
          title="Sign out"
          className="grid size-8 shrink-0 place-items-center border-2 border-foreground/15 text-muted-foreground transition-colors hover:border-foreground hover:text-foreground"
        >
          <LogOut className="size-4" />
        </button>
      </div>
    </div>
  );
}

/**
 * Authenticated app shell: fixed sidebar (desktop) with a sheet menu on
 * mobile, and a centered content column.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const projects = useQuery(api.projects.list);
  const connection = useQuery(api.sync.gitHubConnection);
  const gitHubProfile = useAction(api.sync.gitHubProfile);
  const syncAllRepos = useAction(api.sync.syncAllRepos);
  const [profile, setProfile] = useState<{
    login: string;
    avatarUrl?: string;
  } | null>(null);

  const connected = connection?.connected ?? false;
  // Reset the cached GitHub account when the link drops. Done as a guarded
  // render-time adjustment (the docs' "adjusting state when a prop changes"
  // pattern) so the effect never calls setState synchronously.
  const [prevConnected, setPrevConnected] = useState(connected);
  if (prevConnected !== connected) {
    setPrevConnected(connected);
    if (!connected) setProfile(null);
  }

  // When GitHub is linked, load the connected account for the sidebar chip.
  useEffect(() => {
    if (!connected) return;
    let cancelled = false;
    void gitHubProfile()
      .then((p) => {
        if (!cancelled && p) setProfile(p);
      })
      .catch(() => {
        // non-fatal — the workspace chip stays generic
      });
    return () => {
      cancelled = true;
    };
  }, [connected, gitHubProfile]);

  // Refresh live repositories once per session so activity stays current
  // without manual "Sync now" clicks. Repos synced within the cooldown
  // window are skipped server-side, and failures never abort the batch.
  useEffect(() => {
    if (autoSyncStarted) return;
    if (!(connection?.connected ?? false)) return;
    if (!(projects ?? []).some((p) => !p.isDemo)) return;
    autoSyncStarted = true;
    void syncAllRepos().catch(() => {
      // non-fatal — the user can sync manually from the repositories page
    });
  }, [connection?.connected, projects, syncAllRepos]);

  const hasLive = (projects ?? []).some((p) => !p.isDemo);
  const hasDemo = (projects ?? []).some((p) => p.isDemo);
  const workspaceLabel = hasLive
    ? { name: "Live workspace", sub: "GitHub sync · v1" }
    : hasDemo
      ? { name: "Sample workspace", sub: "demo data · v1" }
      : { name: "Empty workspace", sub: "connect a repository" };

  return (
    <div className="min-h-screen bg-background">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r-2 border-foreground/10 bg-sidebar px-4 py-5 lg:flex">
        <Brand className="px-1" />
        <div className="mt-7">
          <NavItems />
        </div>
        <div className="mt-6 border-t-2 border-foreground/10 pt-4">
          <p className="px-1 font-mono text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
            Workspace
          </p>
          {profile ? (
            <div className="mt-2 border-2 border-foreground/20 bg-card px-3 py-2.5 shadow-hard-sm">
              <div className="flex items-center gap-2">
                {profile.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt={profile.login}
                    className="size-6 shrink-0 border border-foreground/25"
                  />
                ) : (
                  <span className="grid size-6 shrink-0 place-items-center border border-foreground/25 bg-secondary">
                    <Github className="size-3.5" />
                  </span>
                )}
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold">
                    {profile.login}
                  </p>
                  <p className="font-mono text-[10px] text-muted-foreground">
                    GitHub · live sync
                  </p>
                </div>
              </div>
              <Link
                to="/dashboard/projects"
                className="mt-2 inline-flex items-center gap-1 font-mono text-[10px] font-medium text-primary hover:underline"
              >
                Manage repositories
                <ArrowRight className="size-3" />
              </Link>
            </div>
          ) : (
            <div className="mt-2 flex items-center gap-2 border-2 border-dashed border-foreground/20 px-3 py-2.5">
              <span
                className={cn(
                  "size-2 shrink-0",
                  hasLive ? "bg-primary" : "bg-foreground/30",
                )}
              />
              <p className="text-xs text-muted-foreground">
                {workspaceLabel.name}
                <span className="block font-mono text-[10px]">
                  {workspaceLabel.sub}
                </span>
              </p>
            </div>
          )}
        </div>
        <div className="mt-auto">
          <UserFooter />
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-40 flex items-center justify-between border-b-2 border-foreground/10 bg-sidebar px-4 py-3 lg:hidden">
        <Brand />
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          aria-label="Open menu"
          className="grid size-9 place-items-center border-2 border-foreground/15 text-foreground"
        >
          <Menu className="size-5" />
        </button>
      </header>

      {menuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/60"
            onClick={() => setMenuOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 flex w-64 flex-col border-r-2 border-foreground bg-sidebar px-4 py-5">
            <div className="flex items-center justify-between">
              <Brand />
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Close menu"
                className="grid size-9 place-items-center border-2 border-foreground/15 text-foreground"
              >
                <X className="size-5" />
              </button>
            </div>
            <div className="mt-7">
              <NavItems onNavigate={() => setMenuOpen(false)} />
            </div>
            <div className="mt-auto">
              <UserFooter />
            </div>
          </div>
        </div>
      )}

      {/* Content */}
      <main className="lg:pl-60">
        <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-8 sm:py-10">
          {children}
        </div>
      </main>
    </div>
  );
}
