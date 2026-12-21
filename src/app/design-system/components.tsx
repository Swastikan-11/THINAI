import React from "react";
import { AlertTriangle, CheckCircle2, Info, WifiOff, type LucideIcon } from "lucide-react";

export type DesignThemeId = "earth" | "bold" | "notebook";

export interface DsButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "outline" | "danger";
  loading?: boolean;
}

export function DsButton({
  variant = "primary",
  loading = false,
  disabled,
  className = "",
  children,
  ...rest
}: DsButtonProps) {
  const isDisabled = disabled || loading;
  const styles: React.CSSProperties =
    variant === "primary"
      ? {
          backgroundColor: isDisabled ? "var(--ds-disabled-bg)" : "var(--ds-primary)",
          color: isDisabled ? "var(--ds-disabled-ink)" : "var(--ds-primary-ink)",
          border: "var(--ds-border-width) solid transparent",
          borderRadius: "var(--ds-radius-md)",
          transitionDuration: "var(--ds-motion-fast)",
        }
      : variant === "danger"
      ? {
          backgroundColor: isDisabled ? "var(--ds-disabled-bg)" : "var(--ds-danger-bg)",
          color: isDisabled ? "var(--ds-disabled-ink)" : "var(--ds-danger-ink)",
          border: "var(--ds-border-width) solid var(--ds-danger-border)",
          borderRadius: "var(--ds-radius-md)",
          transitionDuration: "var(--ds-motion-fast)",
        }
      : {
          backgroundColor: isDisabled ? "var(--ds-disabled-bg)" : "var(--ds-surface-card)",
          color: isDisabled ? "var(--ds-disabled-ink)" : "var(--ds-primary)",
          border: "var(--ds-border-width) solid var(--ds-primary)",
          borderRadius: "var(--ds-radius-md)",
          transitionDuration: "var(--ds-motion-fast)",
        };

  return (
    <button
      type={rest.type || "button"}
      disabled={isDisabled}
      style={styles}
      className={`min-h-[48px] px-4 py-2.5 text-base font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed active:scale-[0.99] transition-colors ${className}`}
      {...rest}
    >
      {loading ? "Loading..." : children}
    </button>
  );
}

export function DsCard({
  className = "",
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      style={{
        backgroundColor: "var(--ds-surface-card)",
        color: "var(--ds-ink)",
        border: "var(--ds-border-width) solid var(--ds-border)",
        borderRadius: "var(--ds-radius-md)",
        boxShadow: "var(--ds-shadow-card)",
      }}
      className={`p-4 space-y-2 ${className}`}
    >
      {children}
    </div>
  );
}

export function DsTile({
  icon: Icon,
  label,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        backgroundColor: "var(--ds-surface-card)",
        color: "var(--ds-ink)",
        border: "var(--ds-border-width) solid var(--ds-border)",
        borderRadius: "var(--ds-radius-md)",
        boxShadow: "var(--ds-shadow-card)",
        transitionDuration: "var(--ds-motion-fast)",
      }}
      className="min-h-[84px] p-3 flex flex-col items-center justify-center gap-2 text-base font-bold cursor-pointer active:scale-[0.98] transition-transform"
    >
      <Icon size={24} />
      <span>{label}</span>
    </button>
  );
}

export function DsChip({
  tone = "info",
  children,
}: {
  tone?: "success" | "warning" | "danger" | "info";
  children: React.ReactNode;
}) {
  const map = {
    success: ["var(--ds-success-bg)", "var(--ds-success-ink)", "var(--ds-success-border)"],
    warning: ["var(--ds-warning-bg)", "var(--ds-warning-ink)", "var(--ds-warning-border)"],
    danger: ["var(--ds-danger-bg)", "var(--ds-danger-ink)", "var(--ds-danger-border)"],
    info: ["var(--ds-info-bg)", "var(--ds-info-ink)", "var(--ds-info-border)"],
  } as const;
  const [bg, ink, bd] = map[tone];
  return (
    <span
      style={{ backgroundColor: bg, color: ink, border: `1px solid ${bd}` }}
      className="inline-flex items-center px-3 py-1 rounded-full text-sm font-bold"
    >
      {children}
    </span>
  );
}

export function DsBanner({
  tone = "warning",
  children,
}: {
  tone?: "offline" | "warning" | "danger" | "info" | "success";
  children: React.ReactNode;
}) {
  const cfg = {
    offline: { bg: "var(--ds-warning-bg)", ink: "var(--ds-warning-ink)", bd: "var(--ds-warning-border)", Icon: WifiOff },
    warning: { bg: "var(--ds-warning-bg)", ink: "var(--ds-warning-ink)", bd: "var(--ds-warning-border)", Icon: AlertTriangle },
    danger: { bg: "var(--ds-danger-bg)", ink: "var(--ds-danger-ink)", bd: "var(--ds-danger-border)", Icon: AlertTriangle },
    info: { bg: "var(--ds-info-bg)", ink: "var(--ds-info-ink)", bd: "var(--ds-info-border)", Icon: Info },
    success: { bg: "var(--ds-success-bg)", ink: "var(--ds-success-ink)", bd: "var(--ds-success-border)", Icon: CheckCircle2 },
  }[tone];
  const IconC = cfg.Icon;
  return (
    <div
      role="status"
      style={{
        backgroundColor: cfg.bg,
        color: cfg.ink,
        border: `var(--ds-border-width) solid ${cfg.bd}`,
        borderRadius: "var(--ds-radius-sm)",
      }}
      className="px-3 py-2.5 text-sm font-bold flex items-start gap-2"
    >
      <IconC size={18} className="shrink-0 mt-0.5" />
      <span>{children}</span>
    </div>
  );
}

export function DsListRow({
  title,
  subtitle,
  trailing,
  onClick,
}: {
  title: string;
  subtitle?: string;
  trailing?: React.ReactNode;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        backgroundColor: "var(--ds-surface-card)",
        color: "var(--ds-ink)",
        borderBottom: "1px solid var(--ds-border)",
      }}
      className="w-full min-h-[52px] px-3 py-2.5 flex items-center justify-between gap-3 text-left cursor-pointer"
    >
      <div className="min-w-0">
        <div className="text-base font-bold truncate">{title}</div>
        {subtitle && (
          <div style={{ color: "var(--ds-ink-muted)" }} className="text-sm truncate">
            {subtitle}
          </div>
        )}
      </div>
      {trailing && <div className="shrink-0">{trailing}</div>}
    </button>
  );
}

export function DsToggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label className="min-h-[44px] flex items-center justify-between gap-3 cursor-pointer">
      <span className="text-base font-semibold" style={{ color: "var(--ds-ink)" }}>
        {label}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        style={{
          backgroundColor: checked ? "var(--ds-primary)" : "var(--ds-disabled-bg)",
          border: "1px solid var(--ds-border)",
        }}
        className="w-12 h-7 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 flex items-center"
      >
        <span
          className={`w-6 h-6 rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-5" : "translate-x-0"
          }`}
        />
      </button>
    </label>
  );
}

export function DsEmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <DsCard className="items-center text-center py-8 flex flex-col">
      <Icon size={32} style={{ color: "var(--ds-primary)" }} />
      <h3 className="text-base font-extrabold">{title}</h3>
      <p style={{ color: "var(--ds-ink-muted)" }} className="text-sm max-w-xs">
        {description}
      </p>
      {action}
    </DsCard>
  );
}

/** Reduced-motion-safe skeleton placeholder (Phase 4) */
export function DsSkeleton({
  height = 20,
  className = "",
}: {
  height?: number;
  className?: string;
}) {
  return (
    <div
      aria-hidden="true"
      style={{
        height,
        backgroundColor: "var(--ds-disabled-bg)",
        borderRadius: "var(--ds-radius-sm)",
      }}
      className={`w-full opacity-70 motion-safe:animate-pulse ${className}`}
    />
  );
}
