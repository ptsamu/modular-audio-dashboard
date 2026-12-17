"use client";

import { useActionState, type ReactNode } from "react";
import styles from "./management.module.css";

export type FormFeedback = { ok: boolean; message: string };

type FeedbackFormProps = Readonly<{
  action: (previous: FormFeedback | null, fields: FormData) => Promise<FormFeedback>;
  children?: ReactNode;
  className?: string;
  submitLabel: string;
  pendingLabel?: string;
  tone?: "primary" | "quiet" | "danger";
  confirmation?: string;
}>;

export function FeedbackForm({
  action,
  children,
  className,
  submitLabel,
  pendingLabel = "Saving…",
  tone = "primary",
  confirmation,
}: FeedbackFormProps) {
  const [feedback, formAction, pending] = useActionState(action, null);

  return (
    <form
      action={formAction}
      className={className}
      onSubmit={confirmation ? (event) => {
        if (!window.confirm(confirmation)) event.preventDefault();
      } : undefined}
    >
      <fieldset className={styles.formFields} disabled={pending}>
        {children}
        <button className={`${styles.button} ${styles[tone]}`} type="submit">
          {pending ? pendingLabel : submitLabel}
        </button>
      </fieldset>
      {feedback && (
        <p className={styles.feedback} data-ok={feedback.ok} role={feedback.ok ? "status" : "alert"}>
          {feedback.message}
        </p>
      )}
    </form>
  );
}
