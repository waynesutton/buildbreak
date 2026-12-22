import {
  type ButtonHTMLAttributes,
  cloneElement,
  createContext,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowLeft,
  Ban,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  CircleDashed,
  Clock,
  type LucideIcon,
  Search,
  X,
} from "lucide-react";
import { ConvexError } from "convex/values";
import { PHONE, useMedia } from "../lib/useMedia";
import { Resizer } from "./AdminResizer";

// Shared parts for every /admin screen. The rules behind them are in DESIGN-ADMIN.md.

export type Tone = "neutral" | "ok" | "warn" | "bad";

export function cx(...names: Array<string | false | null | undefined>): string {
  return names.filter(Boolean).join(" ");
}

export function formatDate(ms: number, timeZone?: string): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: timeZone ? "short" : undefined,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(new Date(ms));
}

export function plural(count: number, one: string, many = one + "s"): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** The server's own words when it sent some, otherwise a line that says what to do. */
export function errorText(cause: unknown, fallback = "Couldn't save that change. Try again."): string {
  if (cause instanceof ConvexError) return String(cause.data);
  // Production hides plain errors behind "Server Error", which helps nobody.
  if (cause instanceof Error && !/server error|\[CONVEX/i.test(cause.message)) return cause.message;
  return fallback;
}

// ---------------------------------------------------------------------------
// Session: toasts and unsaved text, kept while moving between records
// ---------------------------------------------------------------------------

type Toast = { id: number; text: string; undo?: () => void };
type Session = {
  toast: (text: string, undo?: () => void) => void;
  drafts: Map<string, unknown>;
};

const SessionContext = createContext<Session | null>(null);

function useSession(): Session {
  const session = useContext(SessionContext);
  if (!session) throw new Error("Admin parts need AdminSession.");
  return session;
}

export function AdminSession({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const drafts = useRef(new Map<string, unknown>());
  const session = useMemo<Session>(
    () => ({
      toast: (text, undo) => setToast({ id: Date.now(), text, undo }),
      drafts: drafts.current,
    }),
    [],
  );

  // Waits while someone is reading it or reaching for Undo.
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!toast || held) return;
    const timer = setTimeout(() => setToast(null), toast.undo ? 7000 : 3500);
    return () => clearTimeout(timer);
  }, [toast, held]);

  // A closed tab would lose typed emails and notes.
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (drafts.current.size > 0) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);

  return (
    <SessionContext.Provider value={session}>
      {children}
      <div
        className="adm-toasts"
        role="status"
        onPointerEnter={() => setHeld(true)}
        onPointerLeave={() => setHeld(false)}
        onFocus={() => setHeld(true)}
        onBlur={() => setHeld(false)}
      >
        {toast ? (
          <p key={toast.id} className="adm-toast">
            <span>{toast.text}</span>
            {toast.undo ? (
              <button
                type="button"
                onClick={() => {
                  toast.undo?.();
                  setToast(null);
                  setHeld(false);
                }}
              >
                Undo
              </button>
            ) : null}
          </p>
        ) : null}
      </div>
    </SessionContext.Provider>
  );
}

export function useToast() {
  return useSession().toast;
}

/**
 * Unsaved text for one record. It survives picking another record, because the split view
 * unmounts the one you leave. Pass null to drop it. Give the owning component a matching key.
 */
export function useDraft<T>(key: string): [T | null, (next: T | null) => void] {
  const { drafts } = useSession();
  const [draft, setDraft] = useState<T | null>(() => (drafts.get(key) as T | undefined) ?? null);
  const set = useCallback(
    (next: T | null) => {
      if (next === null) drafts.delete(key);
      else drafts.set(key, next);
      setDraft(next);
    },
    [drafts, key],
  );
  return [draft, set];
}

/** Runs one change at a time, confirms it in a toast and keeps any error beside the control. */
export function useRun() {
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const run = useCallback(
    async (
      action: () => Promise<unknown>,
      options: { done?: string; undo?: () => void; fallback?: string } = {},
    ): Promise<boolean> => {
      setError(null);
      setBusy(true);
      try {
        await action();
        if (options.done) toast(options.done, options.undo);
        return true;
      } catch (cause) {
        console.error("Admin action failed:", cause);
        setError(errorText(cause, options.fallback));
        return false;
      } finally {
        setBusy(false);
      }
    },
    [toast],
  );
  return { run, error, busy, setError };
}

// ---------------------------------------------------------------------------
// Controls
// ---------------------------------------------------------------------------

export function Button({
  variant = "default",
  icon: Icon,
  iconOnly,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "default" | "primary" | "quiet" | "danger" | "on";
  icon?: LucideIcon;
  // Shows only the icon. The children become the accessible name.
  iconOnly?: boolean;
}) {
  return (
    <button
      type="button"
      {...rest}
      className={cx("adm-btn", variant !== "default" && `adm-btn-${variant}`, iconOnly && "adm-btn-icon", className)}
      title={iconOnly && typeof children === "string" ? children : rest.title}
    >
      {Icon ? <Icon aria-hidden="true" /> : null}
      {iconOnly ? <span className="adm-sr">{children}</span> : children}
    </button>
  );
}

export function LinkButton({ href, icon: Icon, children }: { href: string; icon?: LucideIcon; children: ReactNode }) {
  const external = /^https?:/.test(href);
  return (
    <a className="adm-btn" href={href} {...(external ? { target: "_blank", rel: "noreferrer" } : {})}>
      {Icon ? <Icon aria-hidden="true" /> : null}
      {children}
    </a>
  );
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string; count?: number }>;
  onChange: (value: T) => void;
}) {
  return (
    <div className="adm-seg" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
          {option.count !== undefined ? <span className="adm-count">{option.count}</span> : null}
        </button>
      ))}
    </div>
  );
}

/** Tabs for a whole screen. They sit directly under the title. */
export function PageTabs<T extends string>({ label, value, options, onChange }: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string; icon: LucideIcon }>;
  onChange: (value: T) => void;
}) {
  return (
    <nav className="adm-pagetabs" aria-label={label}>
      {options.map(({ value: target, label: text, icon: Icon }) => (
        <button
          key={target}
          type="button"
          aria-current={target === value ? "page" : undefined}
          onClick={() => onChange(target)}
        >
          <Icon aria-hidden="true" />
          {text}
        </button>
      ))}
    </nav>
  );
}

export function Switch({
  checked,
  disabled,
  onChange,
  children,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      className="adm-switch"
      onClick={() => onChange(!checked)}
    >
      <i aria-hidden="true" />
      <span>{children}</span>
    </button>
  );
}

export function Checkbox({
  checked,
  disabled,
  onChange,
  children,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="adm-check">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>{children}</span>
    </label>
  );
}

export function SearchField({
  label,
  value,
  onChange,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value"> & {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="adm-search">
      <span className="adm-sr">{label}</span>
      <Search aria-hidden="true" />
      <input
        {...rest}
        type="search"
        autoComplete="off"
        className="adm-input"
        placeholder={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

/** One labeled input. The hint is read as its description, not as part of its name. */
export function Field({ label, hint, children }: {
  label: string;
  hint?: string;
  children: ReactElement<{ id?: string; "aria-describedby"?: string }>;
}) {
  const id = useId();
  return (
    <div className="adm-field">
      <div>
        <label htmlFor={id}>{label}</label>
        {hint ? <small id={id + "hint"}>{hint}</small> : null}
      </div>
      {cloneElement(children, { id, "aria-describedby": hint ? id + "hint" : undefined })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Status, messages and empty states
// ---------------------------------------------------------------------------

const TONE_ICON: Record<Tone, LucideIcon> = {
  neutral: Clock,
  ok: CircleCheck,
  warn: CircleAlert,
  bad: Ban,
};

/** An icon and a word. Color never carries the meaning alone. */
export function Status({ tone = "neutral", icon, children }: { tone?: Tone; icon?: LucideIcon; children: ReactNode }) {
  const Icon = icon ?? TONE_ICON[tone];
  return (
    <span className={cx("adm-status", `adm-tone-${tone}`)}>
      <Icon aria-hidden="true" />
      <span>{children}</span>
    </span>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p className="adm-error" role="alert">
      <CircleAlert aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="adm-loading" role="status">
      <span className="adm-sr">{label}</span>
      <i /><i /><i /><i />
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="adm-empty" role="status">
      <strong>{title}</strong>
      {children ? <div>{children}</div> : null}
    </div>
  );
}

/** Second step for anything that can't be undone. Focus lands on the safe answer. */
export function Confirm({
  children,
  action,
  busy,
  danger,
  keepLabel = "Not yet",
  onConfirm,
  onCancel,
}: {
  children: ReactNode;
  action: string;
  busy?: boolean;
  danger?: boolean;
  keepLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const keep = useRef<HTMLButtonElement>(null);
  const textId = useId();
  useEffect(() => keep.current?.focus(), []);
  return (
    <div
      className="adm-confirm"
      role="group"
      aria-labelledby={textId}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        onCancel();
      }}
    >
      <p id={textId}>{children}</p>
      <div className="adm-row">
        <Button variant={danger ? "danger" : "primary"} disabled={busy} onClick={onConfirm}>
          {busy ? "Working…" : action}
        </Button>
        <button ref={keep} type="button" className="adm-btn" disabled={busy} onClick={onCancel}>
          {keepLabel}
        </button>
      </div>
    </div>
  );
}

export function Steps({ tested, approved }: { tested: boolean; approved: boolean }) {
  return (
    <div className="adm-row adm-steps">
      <Status tone={tested ? "ok" : "neutral"} icon={tested ? CircleCheck : CircleDashed}>
        {tested ? "Test sent" : "Test not sent"}
      </Status>
      <Status tone={approved ? "ok" : "neutral"} icon={approved ? CircleCheck : CircleDashed}>
        {approved ? "Approved" : "Not approved"}
      </Status>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page layout: header, grouped list and record
// ---------------------------------------------------------------------------

export function PageBar({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="adm-pagebar">
      <div className="adm-pagebar-main">{children}</div>
      {actions ? <div className="adm-row adm-pagebar-actions">{actions}</div> : null}
    </div>
  );
}

/** Folds a long row of actions into one button on phones, so none sit off the edge. */
export function PhoneTools({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="adm-tools">
      <summary className="adm-btn">{label}<ChevronDown aria-hidden="true" /></summary>
      <div>{children}</div>
    </details>
  );
}

/** List on the left, record on the right. On phones the record covers the list. */
export function Split({ label, open, list, children }: {
  label: string;
  open: boolean;
  list: ReactNode;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);
  const wasOpen = useRef(open);
  const phone = useMedia(PHONE);
  // On a phone the record replaces the list, so focus moves with it and comes back.
  useEffect(() => {
    if (wasOpen.current === open) return;
    wasOpen.current = open;
    if (!phone) return;
    if (open) {
      const active = document.activeElement;
      opener.current = active && root.current?.contains(active) ? active : null;
      root.current?.querySelector<HTMLElement>(".adm-detail h2")?.focus({ preventScroll: true });
    } else if (opener.current instanceof HTMLElement && opener.current.isConnected) {
      opener.current.focus({ preventScroll: true });
    }
  }, [open, phone]);
  return (
    <div ref={root} className={cx("adm-split", open && "adm-split-open")}>
      <section className="adm-list" aria-label={label}>{list}</section>
      <Resizer pane="list" label="List width" at="before" />
      <div className="adm-split-detail">{children}</div>
    </div>
  );
}

export function ListGroup({ label, icon: Icon, tone = "neutral", count, open: controlled, onToggle, children }: {
  label: string;
  icon: LucideIcon;
  tone?: Tone;
  count: number;
  open?: boolean;
  onToggle?: () => void;
  children: ReactNode;
}) {
  const id = useId();
  // Folds by itself unless the screen controls it.
  const [own, setOwn] = useState(true);
  const open = controlled ?? own;
  if (count === 0) return null;
  return (
    <section className="adm-group" aria-label={label}>
      <button type="button" className="adm-group-head" aria-expanded={open} aria-controls={id} onClick={onToggle ?? (() => setOwn(!own))}>
        <Icon aria-hidden="true" className={`adm-tone-${tone}`} />
        {label}
        <span className="adm-count">{count}</span>
        <ChevronDown aria-hidden="true" className="adm-group-chevron" />
      </button>
      <ul id={id} hidden={!open}>{children}</ul>
    </section>
  );
}

export function ListItem({ selected, icon, title, meta, right, onSelect }: {
  selected: boolean;
  icon?: ReactNode;
  title: ReactNode;
  meta?: ReactNode;
  right?: ReactNode;
  onSelect: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        className="adm-item"
        aria-current={selected ? "true" : undefined}
        onClick={onSelect}
      >
        {icon ? <span className="adm-item-icon">{icon}</span> : null}
        <span className="adm-item-text">
          <strong>{title}</strong>
          {meta ? <span>{meta}</span> : null}
        </span>
        {right ? <span className="adm-item-right">{right}</span> : null}
      </button>
    </li>
  );
}

/** One record: title, status and actions on top, evidence in the middle, any footer pinned below. */
export function Detail({ title, status, tools, actions, footer, onBack, onClose, children }: {
  title: string;
  status?: ReactNode;
  tools?: ReactNode;
  // Decisions on the record. Stays put above the scrolling body.
  actions?: ReactNode;
  footer?: ReactNode;
  // Phones only: returns to the list.
  onBack?: () => void;
  // Drawer only.
  onClose?: () => void;
  children: ReactNode;
}) {
  return (
    <article className="adm-detail" aria-label={title}>
      <header className="adm-detail-head">
        {onBack ? (
          <Button variant="quiet" icon={ArrowLeft} iconOnly className="adm-back" onClick={onBack}>Back to list</Button>
        ) : null}
        <h2 tabIndex={-1}>{title}</h2>
        <div className="adm-detail-status">{status}</div>
        {tools}
        {onClose ? <Button variant="quiet" icon={X} iconOnly onClick={onClose}>Close</Button> : null}
      </header>
      {actions ? <div className="adm-detail-actions">{actions}</div> : null}
      <div className="adm-detail-scroll" tabIndex={-1}>
        <div className="adm-detail-body">{children}</div>
      </div>
      {footer ? <footer className="adm-detail-foot">{footer}</footer> : null}
    </article>
  );
}

/** Opens over the table. The page behind stays usable, so this isn't a modal. */
export function Drawer({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const opener = document.activeElement;
    panel.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) close.current();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);
  return (
    <div ref={panel} className="adm-drawer" role="dialog" aria-label="Entry details" tabIndex={-1}>
      <Resizer pane="drawer" label="Entry details width" at="around" />
      {children}
    </div>
  );
}

/** A record's main column and side column, with a drag handle between them when both fit. */
export function Columns({ even, children }: { even?: boolean; children: [ReactNode, ReactNode] }) {
  return (
    <div className={cx("adm-cols", even && "adm-cols-even")}>
      <div className="adm-col">{children[0]}</div>
      <Resizer pane={even ? "preview" : "aside"} label={even ? "Preview width" : "Details width"} at="after" />
      <div className="adm-col">{children[1]}</div>
    </div>
  );
}

export function Section({ title, level: Heading = "h3", action, children }: {
  title: string;
  // h2 on pages without a record above them.
  level?: "h2" | "h3";
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="adm-section">
      <div className="adm-section-head">
        <Heading>{title}</Heading>
        {action}
      </div>
      {children}
    </section>
  );
}

/** Label and value pairs. Empty values are left out. */
export function Facts({ rows }: { rows: ReadonlyArray<readonly [string, ReactNode]> }) {
  return (
    <dl className="adm-facts">
      {rows.filter(([, value]) => value !== null && value !== undefined && value !== "").map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function External({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} target="_blank" rel="noreferrer">{children}</a>;
}
