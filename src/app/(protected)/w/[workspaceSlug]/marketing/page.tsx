import { ChartNoAxesCombined, ExternalLink, Camera, Plug, Radio } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FeedbackForm } from "@/components/management/feedback-form";
import management from "@/components/management/management.module.css";
import { WorkspaceShell } from "@/components/management/workspace-shell";
import { getMarketingReport, listMarketingConnections, marketingProblem, type MarketingConnection } from "@/server/marketing/connections";
import { marketingNames, type AdReport, type MarketingPeriod, type MarketingSource, type SocialReport } from "@/server/marketing/types";
import { getWorkspaceContext, requireUser } from "@/server/workspace-access";
import { connectMarketing, disconnectMarketing } from "./actions";
import styles from "./marketing.module.css";

export const metadata: Metadata = { title: "Marketing · Modular Audio" };
export const maxDuration = 60;

const sources = [
  {
    id: "meta-ads", icon: ChartNoAxesCombined, description: "Spend, impressions, clicks and campaign performance.",
    instructions: "Use a Meta Marketing API token with ads_read and access to the ad account.",
    docs: "https://developers.facebook.com/docs/marketing-api/get-started/",
    fields: [{ name: "accountId", label: "Ad account ID" }, { name: "token", label: "Meta access token", secret: true }],
  },
  {
    id: "x-ads", icon: ChartNoAxesCombined, description: "Spend, impressions, clicks and engagement for the last seven days.",
    instructions: "Use an X developer app with Ads API access and read-only OAuth 1.0a credentials for a user on the ad account.",
    docs: "https://docs.x.com/x-ads-api/fundamentals/accessing-ads-accounts",
    fields: [
      { name: "accountId", label: "Ads API account ID" }, { name: "consumerKey", label: "API key", secret: true },
      { name: "consumerSecret", label: "API key secret", secret: true }, { name: "accessToken", label: "Access token", secret: true },
      { name: "accessTokenSecret", label: "Access token secret", secret: true },
    ],
  },
  {
    id: "instagram", icon: Camera, description: "Follower count, following, recent posts, likes and comments.",
    instructions: "Use a Business or Creator account linked to a Facebook Page, its Instagram business account ID, and a Meta Graph token with Instagram Basic access.",
    docs: "https://developers.facebook.com/docs/instagram-platform/instagram-api-with-facebook-login/",
    fields: [{ name: "accountId", label: "Instagram business account ID" }, { name: "token", label: "Meta access token", secret: true }],
  },
  {
    id: "x", icon: Radio, description: "Followers, following, recent posts, replies, likes, reposts and views.",
    instructions: "Use the handle of a public X account and an X API Bearer Token with access to profile and timeline reads.",
    docs: "https://docs.x.com/x-api/getting-started/getting-access",
    fields: [{ name: "username", label: "X handle" }, { name: "token", label: "X API Bearer Token", secret: true }],
  },
] satisfies Array<{
  id: MarketingSource;
  icon: typeof Radio;
  description: string;
  instructions: string;
  docs: string;
  fields: Array<{ name: string; label: string; secret?: boolean }>;
}>;

const periods = { "7d": "7 days", "30d": "30 days", "90d": "90 days" } as const;
const numberFormat = new Intl.NumberFormat("en");
const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

function number(value: number | null) {
  return value === null ? "—" : numberFormat.format(value);
}

function money(value: number | null, currency?: string | null) {
  return value === null || !currency ? "—" : new Intl.NumberFormat("en", { style: "currency", currency }).format(value);
}

function MetricList({ metrics }: { metrics: { label: string; value: string }[] }) {
  return (
    <dl className={styles.metrics}>
      {metrics.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
  );
}

function AdsReport({ report }: { report: AdReport }) {
  const { spend, clicks, impressions, engagements } = report.totals;
  const ctr = impressions && clicks !== null ? `${(clicks / impressions * 100).toFixed(2)}%` : "—";
  const cpc = clicks && spend !== null ? money(spend / clicks, report.currency) : "—";
  return (
    <>
      <p className={styles.account}>{report.name}{report.scope && ` · ${report.scope}`}</p>
      <MetricList metrics={[
        { label: "Spend", value: money(spend, report.currency) },
        { label: "Impressions", value: number(impressions) },
        { label: "Clicks", value: number(clicks) },
        { label: "Engagements", value: number(engagements) },
        { label: "Click rate", value: ctr },
        { label: "Cost per click", value: cpc },
      ]} />
      {report.campaigns.length > 0 ? (
        <div className={styles.tableWrap} tabIndex={0} aria-label="Campaign performance">
          <table className={styles.campaigns}>
            <caption>Top campaigns</caption>
            <thead><tr><th scope="col">Campaign</th><th scope="col">Spend</th><th scope="col">Impressions</th><th scope="col">Clicks</th></tr></thead>
            <tbody>
              {report.campaigns.map(({ id, name, metrics, currency }) => (
                <tr key={id}><th scope="row">{name}</th><td>{money(metrics.spend, currency ?? report.currency)}</td>
                  <td>{number(metrics.impressions)}</td><td>{number(metrics.clicks)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className={styles.account}>No campaign activity in this period.</p>}
    </>
  );
}

function PostsReport({ report }: { report: SocialReport }) {
  return (
    <>
      <a href={report.url} className={styles.profile} target="_blank" rel="noreferrer">@{report.username} <ExternalLink size={13} aria-hidden="true" /></a>
      <MetricList metrics={[
        { label: "Followers", value: number(report.followers) },
        { label: "Following", value: number(report.following) },
        { label: "Posts", value: number(report.postCount) },
      ]} />
      <h3 className={styles.latest}>Latest posts</h3>
      {report.posts.length ? (
        <ul className={styles.posts}>
          {report.posts.map((post) => (
            <li key={post.id}>
              <time dateTime={post.publishedAt}>{dateFormat.format(new Date(post.publishedAt))}</time>
              <a href={post.url} className={styles.postLink} target="_blank" rel="noreferrer">
                <span>{post.text.length > 260 ? `${post.text.slice(0, 257)}…` : post.text}</span>
                <ExternalLink size={13} aria-label="Open post" />
              </a>
              <ul className={styles.postMetrics}>
                {post.metrics.map(({ label, value }) => <li key={label}>{number(value)} {label.toLowerCase()}</li>)}
              </ul>
            </li>
          ))}
        </ul>
      ) : <p className={styles.account}>No recent posts.</p>}
    </>
  );
}

async function Report({ connection, source, period }: {
  connection: MarketingConnection;
  source: MarketingSource;
  period: MarketingPeriod;
}) {
  try {
    const report = await getMarketingReport(connection, source, period);
    return report.kind === "ads" ? <AdsReport report={report} /> : <PostsReport report={report} />;
  } catch (error) {
    return <p className={styles.problem} role="status">{marketingProblem(error)}</p>;
  }
}

function SourcePanel({ item, connection, slug, period }: {
  item: typeof sources[number];
  connection: MarketingConnection | undefined;
  slug: string;
  period: MarketingPeriod;
}) {
  const { id, icon: Icon, description } = item;
  const name = marketingNames[id];
  return (
    <section className={styles.panel} id={id} aria-labelledby={`${id}-heading`}>
      <header className={styles.panelHeader}>
        <span className={styles.icon}><Icon size={19} aria-hidden="true" /></span>
        <div><h2 id={`${id}-heading`}>{name}</h2><p>{description}</p></div>
        <span className={styles.status} data-connected={Boolean(connection)}>{connection ? "Connected" : "Not connected"}</span>
      </header>
      {connection && (
        <div className={styles.report}>
          <Suspense fallback={<div className={styles.skeleton} role="status" aria-label={`Loading ${name} report`} />}>
            <Report connection={connection} source={id} period={period} />
          </Suspense>
        </div>
      )}
      <details className={styles.credentials} open={connection ? undefined : true}>
        <summary><Plug size={14} aria-hidden="true" />{connection ? "Manage connection" : `Connect ${name}`}</summary>
        <p>{item.instructions} <a href={item.docs} target="_blank" rel="noreferrer">Provider setup</a></p>
        <FeedbackForm action={connectMarketing.bind(null, slug, id)}
          submitLabel={connection ? "Verify and replace" : `Connect ${name}`} pendingLabel="Verifying access…">
          <div className={styles.fields}>
            {item.fields.map((field) => (
              <label className={management.field} key={field.name}>
                <span>{field.label}</span>
                <input name={field.name} required type={field.secret ? "password" : "text"} autoComplete="off" spellCheck={false} maxLength={field.secret ? 3000 : 36} />
              </label>
            ))}
          </div>
        </FeedbackForm>
        {connection && (
          <FeedbackForm action={disconnectMarketing.bind(null, slug, id)} tone="danger"
            confirmation={`Disconnect ${name} from this dashboard?`} submitLabel={`Disconnect ${name}`} />
        )}
      </details>
    </section>
  );
}

export default async function MarketingPage({ params, searchParams }: {
  params: Promise<{ workspaceSlug: string }>;
  searchParams: Promise<{ period?: string }>;
}) {
  const [{ workspaceSlug }, query, user] = await Promise.all([params, searchParams, requireUser()]);
  const workspace = await getWorkspaceContext(workspaceSlug, user.id);
  if (workspace?.role !== "ADMIN") notFound();
  const period = query.period === "7d" || query.period === "90d" ? query.period : "30d";
  const connections = await listMarketingConnections(workspace.workspaceId);
  const grouped = new Map(connections.map((connection) => [connection.source, connection]));

  return (
    <WorkspaceShell user={user} workspace={workspace} page="Marketing">
      <header className={management.pageHeading}>
        <div><h1>Marketing</h1><p>Track ads, followers and recent posts across your accounts.</p></div>
      </header>
      <nav className={styles.periods} aria-label="Meta Ads reporting period">
        <span>Meta Ads period</span>
        {(Object.keys(periods) as MarketingPeriod[]).map((value) => (
          <Link key={value} href={`?period=${value}`} className="button button-subtle" aria-current={period === value ? "page" : undefined}>
            {periods[value]}
          </Link>
        ))}
      </nav>
      <div className={styles.grid}>
        {sources.map((item) => (
          <SourcePanel key={item.id} item={item} connection={grouped.get(item.id)} slug={workspace.slug} period={period} />
        ))}
      </div>
    </WorkspaceShell>
  );
}
