import { CodeXml, Mail } from "lucide-react";
import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { getEnabledAuthProviders, isAuthConfigured, signIn } from "@/auth";
import { AuthShell } from "@/components/management/auth-shell";
import styles from "@/components/management/management.module.css";
import { getCurrentUser } from "@/server/workspace-access";

type SignInSearch = {
  returnTo?: string;
  sent?: string;
  error?: string;
};

function invitePath(value: unknown): string {
  return typeof value === "string" && /^\/invite\/[A-Za-z0-9_-]{1,150}\.[A-Za-z0-9_-]{43}$/.test(value)
    ? value
    : "/";
}

function signInPath(destination: string, feedback: Record<string, string>) {
  const query = new URLSearchParams(feedback);
  if (destination !== "/") query.set("returnTo", destination);
  return `/sign-in?${query.toString()}`;
}

function errorMessage(error: string) {
  if (error === "OAuthAccountNotLinked") return "Use the sign-in method you originally used for this email.";
  if (error === "Verification") return "This sign-in link is invalid or expired. Request a fresh link.";
  if (error === "email") return "Enter a valid email address and try again.";
  return "Sign-in couldn’t start. Try again in a moment.";
}

export default async function SignInPage({ searchParams }: { searchParams: Promise<SignInSearch> }) {
  const query = await searchParams;
  const destination = invitePath(query.returnTo);
  const providers = getEnabledAuthProviders();
  const ready = isAuthConfigured();
  if (ready && await getCurrentUser()) redirect(destination);

  async function startGithub() {
    "use server";
    try {
      await signIn("github", { redirectTo: destination });
    } catch (error) {
      if (error instanceof AuthError) redirect(signInPath(destination, { error: error.type }));
      throw error;
    }
  }

  async function requestEmail(fields: FormData) {
    "use server";
    const rawEmail = fields.get("email");
    const email = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : "";
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      redirect(signInPath(destination, { error: "email" }));
    }
    try {
      await signIn("resend", { email, redirectTo: destination, redirect: false });
    } catch (error) {
      if (error instanceof AuthError) redirect(signInPath(destination, { error: error.type }));
      throw error;
    }
    redirect(signInPath(destination, { sent: "1" }));
  }

  return (
    <AuthShell title="Sign in to Modular Audio" description="Access your workspace dashboards.">
      {query.sent === "1" && (
        <p className={styles.feedback} data-ok="true" role="status">
          Check your email for a one-time sign-in link.
        </p>
      )}
      {query.error && <p className={styles.feedback} data-ok="false" role="alert">{errorMessage(query.error)}</p>}
      {!ready && <p className={styles.notice}>Sign-in is being configured. The sample dashboard is available below.</p>}
      {ready && providers.github && (
        <form action={startGithub} className={styles.authForm}>
          <button className={`${styles.button} ${styles.quiet}`} type="submit"><CodeXml size={17} /> Continue with GitHub</button>
        </form>
      )}
      {ready && providers.github && providers.email && <div className={styles.divider}>or</div>}
      {ready && providers.email && (
        <form action={requestEmail} className={styles.authForm}>
          <label className={styles.field}>
            <span>Email address</span>
            <input type="email" name="email" autoComplete="email" placeholder="you@example.com" required maxLength={254} />
          </label>
          <button className={`${styles.button} ${styles.primary}`} type="submit"><Mail size={17} /> Send sign-in link</button>
        </form>
      )}
    </AuthShell>
  );
}
