import type { ComponentProps, ReactNode } from "react";
import { useId } from "react";
import { cx } from "./cx";

export const inputClass =
  "block w-full min-h-11 border border-ink-blue bg-card px-3 py-2.5 text-sm text-ink placeholder:text-ink/60 disabled:opacity-60";
export const labelClass = "block text-[0.6875rem] uppercase tracking-[0.14em] text-ink-blue";

export function TextField({
  label,
  hint,
  error,
  className,
  ...props
}: ComponentProps<"input"> & { label: ReactNode; hint?: ReactNode; error?: ReactNode }) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-err` : undefined;
  return (
    <div className={className}>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <input
        id={id}
        aria-describedby={cx(hintId, errId) || undefined}
        aria-invalid={error ? true : undefined}
        className={cx(inputClass, "mt-1.5")}
        {...props}
      />
      {hint && (
        <p id={hintId} className="mt-1.5 text-[0.6875rem] text-ink">
          {hint}
        </p>
      )}
      {error && <FieldError id={errId}>{error}</FieldError>}
    </div>
  );
}

/** Error text: red, with a bar, never color alone. */
export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="mt-3 border-l-[3px] border-stamp pl-2 text-xs text-stamp">
      {children}
    </p>
  );
}

export function Checkbox({ label, className, ...props }: ComponentProps<"input"> & { label: ReactNode }) {
  return (
    <label className={cx("flex cursor-pointer items-center gap-2.5 py-1 text-[0.8125rem] text-ink", className)}>
      <input type="checkbox" className="m-0 size-[18px] shrink-0 accent-ink-blue" {...props} />
      <span className="min-w-0 flex-1">{label}</span>
    </label>
  );
}
