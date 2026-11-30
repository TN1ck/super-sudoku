import * as React from "react";
import Button from "src/components/Button";
import {X} from "src/components/Icons";
import {useTranslation} from "src/i18n";

export interface ConfirmDialogOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: "accent" | "danger";
}

export interface AlertDialogOptions {
  title: string;
  message: string;
  confirmLabel?: string;
}

export interface PromptDialogOptions {
  title: string;
  message: string;
  placeholder?: string;
  defaultValue?: string;
  confirmLabel?: string;
  cancelLabel?: string;
}

type ActiveDialog =
  | {type: "confirm"; options: ConfirmDialogOptions; resolve: (value: boolean) => void}
  | {type: "alert"; options: AlertDialogOptions; resolve: () => void}
  | {type: "prompt"; options: PromptDialogOptions; resolve: (value: string | null) => void};

interface DialogContextValue {
  isOpen: boolean;
  confirm: (options: ConfirmDialogOptions) => Promise<boolean>;
  alert: (options: AlertDialogOptions) => Promise<void>;
  prompt: (options: PromptDialogOptions) => Promise<string | null>;
  closeDialog: () => void;
}

const DialogContext = React.createContext<DialogContextValue | undefined>(undefined);

function resolveDismissed(dialog: ActiveDialog) {
  if (dialog.type === "confirm") {
    dialog.resolve(false);
  } else if (dialog.type === "prompt") {
    dialog.resolve(null);
  } else {
    dialog.resolve();
  }
}

export const DialogProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const {t} = useTranslation();
  const [active, setActive] = React.useState<ActiveDialog | null>(null);
  const [inputValue, setInputValue] = React.useState("");
  const activeRef = React.useRef<ActiveDialog | null>(null);
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const confirmButtonRef = React.useRef<HTMLButtonElement | null>(null);

  const replaceActive = React.useCallback((next: ActiveDialog | null) => {
    const previous = activeRef.current;
    activeRef.current = next;
    setActive(next);
    if (previous) {
      resolveDismissed(previous);
    }
  }, []);

  const closeDialog = React.useCallback(() => {
    replaceActive(null);
  }, [replaceActive]);

  const confirm = React.useCallback(
    (options: ConfirmDialogOptions) =>
      new Promise<boolean>((resolve) => {
        replaceActive({type: "confirm", options, resolve});
      }),
    [replaceActive],
  );

  const alert = React.useCallback(
    (options: AlertDialogOptions) =>
      new Promise<void>((resolve) => {
        replaceActive({type: "alert", options, resolve});
      }),
    [replaceActive],
  );

  const prompt = React.useCallback(
    (options: PromptDialogOptions) =>
      new Promise<string | null>((resolve) => {
        setInputValue(options.defaultValue ?? "");
        replaceActive({type: "prompt", options, resolve});
      }),
    [replaceActive],
  );

  React.useEffect(() => {
    return () => {
      if (activeRef.current) {
        const pending = activeRef.current;
        activeRef.current = null;
        resolveDismissed(pending);
      }
    };
  }, []);

  React.useEffect(() => {
    if (!active) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeDialog();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [active, closeDialog]);

  React.useEffect(() => {
    if (!active) {
      return;
    }
    if (active.type === "prompt") {
      inputRef.current?.focus();
      inputRef.current?.select();
    } else {
      confirmButtonRef.current?.focus();
    }
  }, [active]);

  const handleConfirm = React.useCallback(() => {
    const current = activeRef.current;
    if (!current) {
      return;
    }
    activeRef.current = null;
    setActive(null);
    if (current.type === "confirm") {
      current.resolve(true);
    } else if (current.type === "prompt") {
      current.resolve(inputValue);
    } else {
      current.resolve();
    }
  }, [inputValue]);

  const value = React.useMemo<DialogContextValue>(
    () => ({
      isOpen: active !== null,
      confirm,
      alert,
      prompt,
      closeDialog,
    }),
    [active, confirm, alert, prompt, closeDialog],
  );

  return (
    <DialogContext.Provider value={value}>
      {children}
      {active && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4 print:hidden"
          onClick={closeDialog}
          role="dialog"
          aria-modal="true"
          aria-labelledby="app-dialog-title"
          aria-describedby="app-dialog-message"
        >
          <div
            className="w-full max-w-md rounded-sm border border-border bg-surface p-5 text-ink shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-3 border-b border-border pb-3">
              <h2 id="app-dialog-title" className="text-lg font-bold sm:text-xl">
                {active.options.title}
              </h2>
              <Button
                aria-label={t("close")}
                size="none"
                className="flex h-8 w-8 shrink-0 items-center justify-center p-0"
                onClick={closeDialog}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>

            {active.type === "prompt" ? (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  if (inputValue.trim().length > 0) {
                    handleConfirm();
                  }
                }}
              >
                <p id="app-dialog-message" className="text-sm leading-relaxed text-ink">
                  {active.options.message}
                </p>
                <input
                  ref={inputRef}
                  type="text"
                  value={inputValue}
                  onChange={(event) => setInputValue(event.target.value)}
                  placeholder={active.options.placeholder}
                  aria-labelledby="app-dialog-title"
                  className="mt-3 w-full rounded-sm border border-border bg-canvas px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                />
                <div className="mt-5 flex justify-end gap-2">
                  <Button onClick={closeDialog}>{active.options.cancelLabel ?? t("cancel")}</Button>
                  <Button type="submit" variant="accent" disabled={inputValue.trim().length === 0}>
                    {active.options.confirmLabel ?? t("confirm")}
                  </Button>
                </div>
              </form>
            ) : (
              <>
                <p id="app-dialog-message" className="text-sm leading-relaxed text-ink">
                  {active.options.message}
                </p>
                <div className="mt-5 flex justify-end gap-2">
                  {active.type === "confirm" && (
                    <Button onClick={closeDialog}>{active.options.cancelLabel ?? t("cancel")}</Button>
                  )}
                  <Button
                    ref={confirmButtonRef}
                    variant={active.type === "confirm" ? (active.options.variant ?? "accent") : "accent"}
                    onClick={handleConfirm}
                  >
                    {active.options.confirmLabel ?? (active.type === "confirm" ? t("confirm") : t("ok"))}
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </DialogContext.Provider>
  );
};

export function useDialog(): DialogContextValue {
  const context = React.useContext(DialogContext);
  if (!context) {
    throw new Error("useDialog must be used within a DialogProvider");
  }
  return context;
}
