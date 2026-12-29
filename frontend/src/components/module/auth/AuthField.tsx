"use client";

import { Eye, EyeOff, type LucideIcon } from "lucide-react";
import { useState, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n/I18nProvider";

interface AuthFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "name" | "value" | "onChange" | "onBlur"> {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  icon?: LucideIcon;
  error?: string;
  /** Render a show/hide toggle (for password inputs). */
  isPassword?: boolean;
  /** Extra element aligned to the right of the label (e.g. "Forgot?" link). */
  labelAction?: ReactNode;
}

/** Accessible input for the auth pages: label↔id, aria-invalid, error text, password toggle. */
export default function AuthField({
  id,
  name,
  label,
  value,
  onChange,
  onBlur,
  icon: Icon,
  error,
  isPassword = false,
  labelAction,
  type = "text",
  className,
  ...inputProps
}: AuthFieldProps) {
  const [visible, setVisible] = useState(false);
  const t = useT();
  const errorId = `${id}-error`;
  const inputType = isPassword ? (visible ? "text" : "password") : type;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between px-1">
        <label htmlFor={id} className="text-xs font-bold uppercase tracking-widest text-neutral-300">
          {label}
        </label>
        {labelAction}
      </div>
      <div className="group relative">
        {Icon && (
          <Icon
            aria-hidden="true"
            size={18}
            className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400 transition-colors group-focus-within:text-primary"
          />
        )}
        <input
          id={id}
          name={name}
          type={inputType}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={cn(
            "w-full rounded-2xl border border-white/15 bg-white/5 py-3.5 text-sm font-medium text-white placeholder:text-white/40 transition-all focus:border-primary/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
            Icon ? "pl-12" : "pl-4",
            isPassword ? "pr-12" : "pr-4",
            error && "border-red-400/60",
            className,
          )}
          {...inputProps}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setVisible((prev) => !prev)}
            aria-label={visible ? t("auth.hidePassword") : t("auth.showPassword")}
            aria-pressed={visible}
            aria-controls={id}
            className="absolute right-3 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-white/60 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
          >
            {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        )}
      </div>
      {error && (
        <p id={errorId} role="alert" className="ml-1 text-xs font-semibold text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
