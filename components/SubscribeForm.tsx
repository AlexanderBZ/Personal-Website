"use client";

import { useId, useRef, useState, type FormEvent } from "react";

type Status = "idle" | "submitting" | "success" | "error";

interface SubscribeFormProps {
  /**
   * `block`: end-of-post prompt with a visible email field.
   * `inline`: a quiet text link that reveals a short note + email field below it.
   */
  variant?: "block" | "inline";
  /** Text for the inline trigger link. */
  label?: string;
  className?: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const BLOCK_PROMPT =
  "Get new posts by email. Occasional, no spam, unsubscribe anytime.";
const INLINE_PROMPT =
  "Get an email when I publish something new. Unsubscribe anytime.";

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
  const errorId = useId();
  const panelId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const successRef = useRef<HTMLParagraphElement>(null);
  const isInline = variant === "inline";
  const [open, setOpen] = useState(!isInline);
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = email.trim();
    if (!EMAIL_PATTERN.test(value)) {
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
      requestAnimationFrame(() => successRef.current?.focus());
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

  const classes = ["subscribe", `subscribe-${variant}`, className]
    .filter(Boolean)
    .join(" ");

  if (status === "success") {
    return (
      <div className={classes} data-status="success">
        <p
          ref={successRef}
          className="subscribe-success"
          role="status"
          tabIndex={-1}
        >
          You&rsquo;re subscribed. Thanks for reading.
        </p>
      </div>
    );
  }

  const hasError = status === "error";
  const panel = open ? (
    <div
      className="subscribe-panel"
      id={panelId}
      data-status={status}
      onKeyDown={(event) => {
        if (isInline && event.key === "Escape") close();
      }}
    >
      <p className="subscribe-prompt" id={messageId}>
        {isInline ? INLINE_PROMPT : BLOCK_PROMPT}
      </p>
      <form className="subscribe-form" onSubmit={handleSubmit} noValidate>
        <label htmlFor={inputId} className="sr-only">
          Email address
        </label>
        <input
          ref={inputRef}
          id={inputId}
          className="subscribe-input"
          type="email"
          name="email"
          inputMode="email"
          autoComplete="email"
          placeholder={isInline ? "Email address" : "you@email.com"}
          value={email}
          aria-invalid={hasError || undefined}
          aria-describedby={hasError ? `${messageId} ${errorId}` : messageId}
          disabled={status === "submitting"}
          onChange={(event) => {
            setEmail(event.target.value);
            if (hasError) setStatus("idle");
          }}
        />
        <button
          type="submit"
          className="subscribe-submit"
          disabled={status === "submitting"}
          aria-busy={status === "submitting" || undefined}
        >
          Subscribe
        </button>
      </form>
      {hasError ? (
        <p id={errorId} className="subscribe-error" role="alert">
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
        className="subscribe-trigger"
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
