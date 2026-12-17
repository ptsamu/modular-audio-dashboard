import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FeedbackForm } from "@/components/management/feedback-form";
import management from "@/components/management/management.module.css";
import { WorkspaceShell } from "@/components/management/workspace-shell";
import { getStripeConnectionInfo, isStripeEncryptionConfigured } from "@/server/stripe";
import { getWorkspaceContext, requireUser } from "@/server/workspace-access";
import { connectStripe, disconnectStripe } from "./actions";
import styles from "./stripe-settings.module.css";

export const metadata: Metadata = { title: "Stripe settings" };

export default async function StripeSettingsPage({
  params,
}: Readonly<{ params: Promise<{ workspaceSlug: string }> }>) {
  const { workspaceSlug } = await params;
  const user = await requireUser();
  const workspace = await getWorkspaceContext(workspaceSlug, user.id);
  if (workspace?.role !== "ADMIN") notFound();

  const connection = await getStripeConnectionInfo(workspace.workspaceId);
  const configured = isStripeEncryptionConfigured();
  const connected = connection.status !== "unconfigured";
  const currency = connection.status === "unconfigured" ? "usd" : connection.currency;
  const connect = connectStripe.bind(null, workspace.slug);
  const disconnect = disconnectStripe.bind(null, workspace.slug);

  return (
    <WorkspaceShell user={user} workspace={workspace} page="Stripe">
      <section className={styles.settings} aria-labelledby="stripe-settings-title">
        <header className={management.pageHeading}>
          <div>
            <h1 id="stripe-settings-title">Stripe</h1>
            <p>Connect Stripe to show captured payments and gross revenue in your workspace.</p>
          </div>
        </header>
        <div className={management.formPanel}>
          <h2>Connection</h2>
          {connection.status === "ready" && (
            <p className={styles.status} data-state="ready">
              <span aria-hidden="true" />
              {connection.mode === "live" ? "Live" : "Sandbox"} connection · {connection.currency.toUpperCase()}
            </p>
          )}
          {connection.status === "unavailable" && (
            <p className={styles.status} data-state="unavailable">
              <span aria-hidden="true" /> Connection unavailable
            </p>
          )}
          {connection.status === "unconfigured" && <p className={styles.status}>Disconnected</p>}
          {configured ? (
            <FeedbackForm action={connect} submitLabel={connected ? "Replace connection" : "Connect Stripe"} pendingLabel="Verifying…">
              <label className={management.field}>
                <span>Restricted Stripe key</span>
                <input
                  type="password"
                  name="restrictedKey"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  aria-describedby="stripe-key-help"
                  required
                />
              </label>
              <p className={styles.help} id="stripe-key-help">
                Create a <a href="https://dashboard.stripe.com/apikeys" target="_blank" rel="noreferrer">restricted key in Stripe</a> with
                read access to Charges. Use your sandbox key to test the connection.
              </p>
              <label className={management.field}>
                <span>Reporting currency</span>
                <input name="currency" defaultValue={currency.toUpperCase()} pattern="[A-Za-z]{3}" maxLength={3} required />
              </label>
            </FeedbackForm>
          ) : (
            <p className={styles.help}>
              A deployment admin needs to configure Stripe connection encryption before a key can be saved.
            </p>
          )}
          {connected && (
            <FeedbackForm
              action={disconnect}
              submitLabel="Disconnect Stripe"
              pendingLabel="Disconnecting…"
              tone="danger"
              confirmation="Disconnect Stripe from this workspace?"
            />
          )}
        </div>
        <p className={styles.notes}>
          Reports use the chosen currency and group captured charges by creation date in UTC.
          Gross revenue is measured before refunds and fees.
        </p>
      </section>
    </WorkspaceShell>
  );
}
