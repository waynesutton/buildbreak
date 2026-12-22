import { type CSSProperties, type ReactNode, useEffect, useMemo, useRef } from "react";
import {
  ChartColumn,
  ExternalLink,
  Gift,
  Images,
  Inbox,
  LogOut,
  type LucideIcon,
  Mail,
  Moon,
  Palette,
  PanelLeft,
  Sun,
  Trophy,
  UserRound,
  Users,
} from "lucide-react";
import { useAuthActions } from "@convex-dev/auth/react";
import type { Me } from "../lib/convexApi";
import type { AdminView } from "../lib/useAdminLocation";
import { useKeepFocus } from "../lib/useKeepFocus";
import { useMedia } from "../lib/useMedia";
import { useStored } from "../lib/useStored";
import { PaneSizeProvider, readSizes, Resizer } from "./AdminResizer";
import { AdminSession, Button, cx } from "./AdminUi";

type NavItem = { view: AdminView; label: string; short?: string; icon: LucideIcon; superOnly?: boolean };

// Add a feature here first. superOnly hides it from judges; the server still checks every call.
export const ADMIN_NAV: ReadonlyArray<{ label: string; items: ReadonlyArray<NavItem> }> = [
  {
    label: "Judging",
    items: [
      { view: "submissions", label: "Submissions", short: "Entries", icon: Inbox },
      { view: "winners", label: "Winners", icon: Trophy },
    ],
  },
  {
    label: "Event",
    items: [
      { view: "prizes", label: "Prizes", icon: Gift, superOnly: true },
      { view: "email", label: "Email", icon: Mail, superOnly: true },
      { view: "stats", label: "Site stats", short: "Stats", icon: ChartColumn },
    ],
  },
  { label: "People", items: [{ view: "users", label: "Users", icon: Users }] },
];

export function AdminShell({ me, view, onNavigate, children }: {
  me: Me;
  view: AdminView;
  onNavigate: (view: AdminView) => void;
  children: ReactNode;
}) {
  const [theme, setTheme] = useStored("bb-admin-theme", "light");
  // Until someone chooses, the sidebar shows icons only on narrow laptops and tablets.
  const [railChoice, setRailChoice] = useStored("bb-admin-rail", "");
  const narrow = useMedia("(max-width: 1100px)");
  const rail = railChoice ? railChoice === "1" : narrow;
  const setRail = (on: boolean) => setRailChoice(on ? "1" : "0");
  const [storedSizes, setStoredSizes] = useStored("bb-admin-sizes", "{}");
  const sizes = useMemo(() => readSizes(storedSizes), [storedSizes]);
  const panes = {
    sizes,
    resize: (pane: keyof typeof sizes, size: number | null) =>
      setStoredSizes(JSON.stringify({ ...sizes, [pane]: size ?? undefined })),
  };
  const root = useRef<HTMLDivElement>(null);
  useKeepFocus(root);
  const dark = theme === "dark";
  const groups = ADMIN_NAV.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.superOnly || me.isSuperAdmin),
  })).filter((group) => group.items.length > 0);
  const items = groups.flatMap((group) => group.items);
  const current = items.find((item) => item.view === view);

  const themeButton = (
    <Button variant="quiet" icon={dark ? Sun : Moon} iconOnly onClick={() => setTheme(dark ? "light" : "dark")}>
      {dark ? "Switch to light mode" : "Switch to dark mode"}
    </Button>
  );

  return (
    <div
      ref={root}
      className={cx("adm", rail && "adm-rail")}
      data-theme={dark ? "dark" : "light"}
      style={Object.fromEntries(Object.entries(sizes).map(([pane, size]) => [`--${pane}`, `${size}px`])) as CSSProperties}
    >
      <title>{(current?.label ?? "Admin") + " | Build Break admin"}</title>
      <a className="adm-skip" href="#adm-main">Skip to content</a>
      <PaneSizeProvider value={panes}>
      <AdminSession>
        <aside className="adm-side">
          <div className="adm-brand">
            <a href="/" aria-label="Build Break homepage">
              <img src="/favicon.svg" alt="" width={26} height={26} />
              <span>Build Break</span>
            </a>
            <Button
              variant="quiet"
              icon={PanelLeft}
              iconOnly
              aria-expanded={!rail}
              onClick={() => setRail(!rail)}
            >
              {rail ? "Expand navigation" : "Collapse navigation"}
            </Button>
          </div>
          <nav aria-label="Admin sections">
            {groups.map((group) => (
              <div key={group.label} className="adm-nav-group">
                <h2>{group.label}</h2>
                {group.items.map(({ view: target, label, icon: Icon }) => (
                  <button
                    key={target}
                    type="button"
                    className="adm-nav"
                    title={label}
                    aria-current={target === view ? "page" : undefined}
                    onClick={() => onNavigate(target)}
                  >
                    <Icon aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            ))}
          </nav>
          <div className="adm-side-foot">
            <a className="adm-nav" href="/gallery" title="Gallery"><Images aria-hidden="true" /><span>Gallery</span></a>
            <a className="adm-nav" href="/brand" title="Brand"><Palette aria-hidden="true" /><span>Brand</span></a>
            <Account me={me} />
          </div>
        </aside>
        <Resizer pane="side" label="Navigation width" at="before" folded={rail} onFold={setRail} />

        <div className="adm-main">
          <header className="adm-top">
            <h1>{current?.label ?? "Admin"}</h1>
            <div className="adm-top-end">
              {themeButton}
              <span className="adm-top-account"><Account me={me} /></span>
            </div>
          </header>
          <main id="adm-main" className="adm-content" tabIndex={-1}>{children}</main>
        </div>

        <nav className="adm-tabs" aria-label="Admin sections" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
          {items.map(({ view: target, label, short, icon: Icon }) => (
            <button
              key={target}
              type="button"
              aria-current={target === view ? "page" : undefined}
              onClick={() => onNavigate(target)}
            >
              <Icon aria-hidden="true" />
              {short ?? label}
            </button>
          ))}
        </nav>
      </AdminSession>
      </PaneSizeProvider>
    </div>
  );
}

function Account({ me }: { me: Me }) {
  const { signOut } = useAuthActions();
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const close = (event: Event) => {
      const node = menu.current;
      if (!node?.open) return;
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        node.querySelector("summary")?.focus();
      } else if (node.contains(event.target as Node)) return;
      node.open = false;
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, []);

  return (
    <details ref={menu} className="adm-account">
      <summary className="adm-nav" aria-label={`Account: ${me.name}`}>
        <img src={me.avatarUrl ?? "/favicon.svg"} alt="" width={22} height={22} referrerPolicy="no-referrer" />
        <span>{me.name}</span>
      </summary>
      <div className="adm-menu">
        <p>{me.isSuperAdmin ? "Super admin" : "Admin"}</p>
        <a href="/"><ExternalLink aria-hidden="true" />View site</a>
        <a href="/gallery"><Images aria-hidden="true" />Gallery</a>
        <a href="/brand"><Palette aria-hidden="true" />Brand</a>
        <a href="/profile"><UserRound aria-hidden="true" />Profile</a>
        <button type="button" onClick={() => void signOut()}><LogOut aria-hidden="true" />Sign out</button>
      </div>
    </details>
  );
}
