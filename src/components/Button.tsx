import clsx from "src/utils/clsx";
import React from "react";

type ButtonVariant = "default" | "accent" | "note" | "note-subtle" | "muted" | "danger";
type ButtonSize = "default" | "header" | "none";

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  active?: boolean;
  variant?: ButtonVariant;
  size?: ButtonSize;
};

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  default: "border-border bg-button text-button-text hover:bg-button-hover",
  accent: "border-accent bg-accent text-accent-text hover:border-accent-hover hover:bg-accent-hover",
  note: "border-note bg-note text-accent-text hover:brightness-95",
  "note-subtle": "border-note/40 bg-note-subtle text-note-subtle-text hover:bg-note-subtle",
  muted: "border-transparent bg-button-muted text-button-muted-text hover:bg-button-muted",
  danger: "border-danger bg-danger text-accent-text hover:brightness-95",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  default: "px-2 py-1 md:px-4 md:py-2",
  header: "inline-flex h-8 items-center justify-center whitespace-nowrap px-2.5 text-sm md:h-10 md:px-4 md:text-base",
  none: "",
};

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {children, className, disabled, active, variant = "default", size = "default", onClick, type = "button", ...props},
    ref,
  ) => {
    return (
      <button
        ref={ref}
        onClick={onClick}
        type={type}
        className={clsx(
          "rounded-sm border shadow-sm transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50",
          SIZE_CLASSES[size],
          VARIANT_CLASSES[variant],
          className,
          {
            "scale-110 brightness-95": active,
          },
        )}
        disabled={disabled}
        {...props}
      >
        {children}
      </button>
    );
  },
);

Button.displayName = "Button";

export default Button;
