import { CodeXml } from "lucide-react";
import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { isAuthConfigured, signIn } from "@/auth";
import { AuthShell } from "@/components/management/auth-shell";
import styles from "@/components/management/management.module.css";
import { getCurrentUser } from "@/server/workspace-access";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const ready = isAuthConfigured();
  if (ready && await getCurrentUser()) redirect("/");

  async function startGithub() {
    "use server";
    if (!isAuthConfigured()) redirect("/sign-in");
    try {
      await signIn("github", { redirectTo: "/" });
    } catch (error) {
      if (error instanceof AuthError) redirect(`/sign-in?error=${encodeURIComponent(error.type)}`);
      throw error;
    }
  }

  return (
    <AuthShell title="Sign in to Modular Audio" description="Private dashboard for the Modular Audio owner.">
      {error && (
        <p className={styles.feedback} data-ok="false" role="alert">
          {error === "AccessDenied" ? "This GitHub account does not have access." : "Sign-in couldn’t start. Try again in a moment."}
        </p>
      )}
      {!ready && <p className={styles.notice}>Sign-in is being configured.</p>}
      {ready && (
        <form action={startGithub} className={styles.authForm}>
          <button className={`${styles.button} ${styles.quiet}`} type="submit">
            <CodeXml size={17} aria-hidden="true" /> Continue with GitHub
          </button>
        </form>
      )}
    </AuthShell>
  );
}
