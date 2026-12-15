import type { ComponentProps } from "react";
import { Link } from "@/i18n/navigation";
import { cx } from "./cx";

export type ButtonVariant = "primary" | "buy" | "ghost" | "deep" | "sky";

const base =
  "inline-flex items-center justify-center gap-2.5 min-h-11 px-[1.125rem] py-3 text-xs font-medium uppercase tracking-[0.12em] border no-underline cursor-pointer transition-colors disabled:cursor-not-allowed disabled:border-dashed disabled:bg-transparent disabled:text-ink-blue/60";

const variants: Record<ButtonVariant, string> = {
  // One blue primary per view; red only for Buy now and sale moments.
  primary: "bg-ink-blue text-paper border-ink-blue hover:bg-deep hover:text-paper",
  buy: "bg-stamp text-paper border-stamp hover:brightness-95 hover:text-paper",
  ghost: "bg-transparent text-ink-blue border-ink-blue hover:bg-paper",
  deep: "bg-deep text-paper border-deep hover:text-paper",
  sky: "bg-sky text-deep border-sky hover:text-deep",
};

export function buttonClass(variant: ButtonVariant = "primary", extra?: string) {
  return cx(base, variants[variant], extra);
}

export function Button({
  variant = "primary",
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & { variant?: ButtonVariant }) {
  return <button type={type} className={buttonClass(variant, className)} {...props} />;
}

export function ButtonLink({
  variant = "primary",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: ButtonVariant }) {
  return <Link className={buttonClass(variant, className)} {...props} />;
}
