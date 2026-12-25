"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { EMAIL_REGEX } from "@/lib/format";

type Status = "idle" | "submitting" | "success" | "error";

interface SubscribeFormProps {
  /**
   * `block`: end-of-post prompt with a visible email field.
   * `inline`: a quiet text link that reveals the same signup card.
   */
  variant?: "block" | "inline";
  /** Text for the inline trigger link. */
  label?: string;
  className?: string;
}

/** Sends the email address to `/api/subscribe` (backed by Resend). */
async function requestSubscription(email: string): Promise<void> {
  const response = await fetch("/api/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });

  if (!response.ok) {
    let message = "Something went wrong. Please try again.";
    try {
      const data = (await response.json()) as { error?: unknown };
      if (typeof data.error === "string" && data.error.trim()) {
        message = data.error;
      }
    } catch {
      // Ignore non-JSON error responses.
    }
    throw new Error(message);
  }
}

/** Email subscribe UI: end-of-post block or Sam Altman–style expanding link. */
export default function SubscribeForm({
  variant = "block",
  label = "Subscribe",
  className,
}: SubscribeFormProps) {
  const inputId = useId();
  const messageId = useId();
  const panelId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const isInline = variant === "inline";
  const [open, setOpen] = useState(!isInline);
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = email.trim();
    if (!EMAIL_REGEX.test(value)) {
      setErrorMessage("Please enter a valid email.");
      setStatus("error");
      inputRef.current?.focus();
      return;
    }
    setErrorMessage("");
    setStatus("submitting");
    try {
      await requestSubscription(value);
      setStatus("success");
    } catch (error) {
      setErrorMessage(
        error instanceof Error && error.message
          ? error.message
          : "Something went wrong. Please try again.",
      );
      setStatus("error");
    }
  }

  function close() {
    setOpen(false);
    setStatus("idle");
    setErrorMessage("");
    requestAnimationFrame(() => triggerRef.current?.focus());
  }

  const classes = ["text-ds-ui leading-normal", className]
    .filter(Boolean)
    .join(" ");

  const blockCardClass = `subscribe-block rounded-[0.875rem] bg-hover shadow-hairline px-5 py-[1.125rem] ${
    isInline ? "min-w-0 basis-full mt-3.5" : "mt-8"
  }`;

  if (status === "success") {
    return (
      <div className={classes} data-status="success">
        <div className={blockCardClass}>
          <p className="text-muted text-ds-sm" role="status">
            Check your inbox to confirm your subscription.
          </p>
        </div>
      </div>
    );
  }

  const hasError = status === "error";
  const panel = open ? (
    <div
      className={blockCardClass}
      id={panelId}
      data-status={status}
      onKeyDown={(event) => {
        if (isInline && event.key === "Escape") close();
      }}
    >
      <p className="text-muted text-ds-ui mb-3" id={messageId}>
        Get new posts by email. Occasional, no spam, unsubscribe anytime.
      </p>
      <form
        className="flex items-center gap-2"
        onSubmit={handleSubmit}
        noValidate
      >
        <label htmlFor={inputId} className="sr-only">
          Email address
        </label>
        <input
          ref={inputRef}
          id={inputId}
          className={`flex-1 min-w-0 h-9 px-3 border-0 rounded-[0.625rem] bg-elev text-ink text-ds-ui shadow-hairline outline-none placeholder:text-muted-subtle transition-shadow duration-200 ease-editorial focus-visible:shadow-input-focus disabled:opacity-40 disabled:cursor-default ${
            hasError ? "ring-1 ring-error" : ""
          }`}
          type="email"
          name="email"
          inputMode="email"
          autoComplete="email"
          placeholder="you@email.com"
          value={email}
          aria-invalid={hasError || undefined}
          aria-describedby={messageId}
          disabled={status === "submitting"}
          onChange={(event) => {
            setEmail(event.target.value);
            if (hasError) setStatus("idle");
          }}
        />
        <button
          type="submit"
          className="flex-none inline-flex items-center justify-center gap-1 h-9 px-3.5 rounded-[0.625rem] border-0 bg-ink text-paper font-medium text-ds-ui cursor-pointer transition-opacity duration-200 ease-editorial hover:enabled:opacity-[0.88] disabled:opacity-40 disabled:cursor-default"
          disabled={status === "submitting"}
        >
          Subscribe
        </button>
      </form>
      {hasError ? (
        <p className="pt-1.5 text-error text-ds-sm" role="alert">
          {errorMessage || "Please enter a valid email."}
        </p>
      ) : null}
    </div>
  ) : null;

  if (!isInline) {
    return <div className={classes}>{panel}</div>;
  }

  return (
    <div className={classes} data-open={open || undefined}>
      <button
        ref={triggerRef}
        type="button"
        className="basic-link p-0 bg-transparent border-0 text-muted text-ds-base cursor-pointer hover:text-ink aria-expanded:text-ink aria-expanded:before:bg-underline-hover"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => {
          if (open) {
            close();
            return;
          }
          setOpen(true);
          requestAnimationFrame(() => inputRef.current?.focus());
        }}
      >
        {label}
      </button>
      {panel}
    </div>
  );
}
