import "server-only";

import { createHmac, randomBytes } from "node:crypto";
import { z } from "zod";
import { count, currencyCode, metric, readProvider } from "./http";
import type { AdMetrics, AdReport, MarketingSettings, SocialReport } from "./types";

const xOrigin = "https://api.x.com/2/";
const adsOrigin = "https://ads-api.x.com/12/";
type AdsSettings = Extract<MarketingSettings, { source: "x-ads" }>;

const userName = z.string().regex(/^[A-Za-z0-9_]{1,15}$/);
const entityId = z.string().regex(/^[A-Za-z0-9]{1,30}$/);
const userProfile = z.object({ data: z.object({
  id: z.string().regex(/^\d+$/),
  username: userName,
  public_metrics: z.object({ followers_count: count, following_count: count, tweet_count: count }),
}) });
const timeline = z.object({ data: z.array(z.object({
  id: z.string().regex(/^\d+$/),
  text: z.string(),
  created_at: z.iso.datetime(),
  public_metrics: z.object({
    like_count: count,
    reply_count: count,
    retweet_count: count,
    quote_count: count,
    impression_count: count,
  }),
})).optional(), meta: z.object({ result_count: z.number().nonnegative() }).optional() })
  .refine((response) => response.data !== undefined || response.meta?.result_count === 0);

export async function xProfile(settings: Extract<MarketingSettings, { source: "x" }>): Promise<SocialReport> {
  const auth = `Bearer ${settings.token}`;
  const profileUrl = new URL(`users/by/username/${settings.username.replace(/^@/, "")}`, xOrigin);
  profileUrl.searchParams.set("user.fields", "public_metrics");
  const { data: profile } = await readProvider(profileUrl, userProfile, auth);
  const postsUrl = new URL(`users/${profile.id}/tweets`, xOrigin);
  postsUrl.search = new URLSearchParams({ max_results: "10", "tweet.fields": "created_at,public_metrics" }).toString();
  const posts = await readProvider(postsUrl, timeline, auth);

  return {
    kind: "social",
    username: profile.username,
    url: `https://x.com/${profile.username}`,
    followers: profile.public_metrics.followers_count,
    following: profile.public_metrics.following_count,
    postCount: profile.public_metrics.tweet_count,
    posts: (posts.data ?? []).map(({ id, text, created_at, public_metrics }) => ({
      id,
      text,
      url: `https://x.com/${profile.username}/status/${id}`,
      publishedAt: created_at,
      metrics: [
        { label: "Likes", value: public_metrics.like_count },
        { label: "Replies", value: public_metrics.reply_count },
        { label: "Reposts", value: public_metrics.retweet_count },
        { label: "Quotes", value: public_metrics.quote_count },
        { label: "Views", value: public_metrics.impression_count },
      ].filter((entry): entry is { label: string; value: number } => entry.value !== null),
    })),
  };
}

function oauthEncode(value: string) {
  return encodeURIComponent(value).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

function oauthHeader(url: URL, settings: AdsSettings) {
  const parameters = {
    oauth_consumer_key: settings.consumerKey,
    oauth_nonce: randomBytes(16).toString("hex"),
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: String(Math.floor(Date.now() / 1000)),
    oauth_token: settings.accessToken,
    oauth_version: "1.0",
  };
  const sorted = [...url.searchParams.entries(), ...Object.entries(parameters)]
    .map(([name, value]) => `${oauthEncode(name)}=${oauthEncode(value)}`).sort().join("&");
  const base = ["GET", oauthEncode(url.origin + url.pathname), oauthEncode(sorted)].join("&");
  const signingKey = [settings.consumerSecret, settings.accessTokenSecret].map(oauthEncode).join("&");
  const signature = createHmac("sha1", signingKey).update(base).digest("base64");
  return "OAuth " + Object.entries({ ...parameters, oauth_signature: signature })
    .map(([name, value]) => `${name}="${oauthEncode(value)}"`).join(", ");
}

function ads<T>(settings: AdsSettings, path: string, params: Record<string, string>, schema: z.ZodType<T>) {
  const url = new URL(path, adsOrigin);
  url.search = new URLSearchParams(params).toString();
  return readProvider(url, schema, oauthHeader(url, settings));
}

const placements = ["ALL_ON_TWITTER", "SPOTLIGHT", "TREND"] as const;
const activeCampaigns = z.object({ data: z.array(z.object({ entity_id: entityId, placements: z.array(z.string()) })) });
const campaigns = z.object({ data: z.array(z.object({ id: entityId, name: z.string(), currency: currencyCode })) });
const metricList = z.array(metric.nullable()).nullish();
const metricSeries = z.object({
  billed_charge_local_micro: metricList,
  impressions: metricList,
  clicks: metricList,
  engagements: metricList,
});
const stats = z.object({ data: z.array(z.object({
  id: entityId,
  id_data: z.array(z.object({ metrics: metricSeries })).nullish(),
})) });

function sum(values: ReadonlyArray<number | null>): number | null {
  const available = values.filter((value): value is number => value !== null);
  return available.length ? available.reduce((total, value) => total + value, 0) : null;
}

function combine(metrics: AdMetrics[]): AdMetrics {
  return {
    spend: sum(metrics.map((item) => item.spend)),
    impressions: sum(metrics.map((item) => item.impressions)),
    clicks: sum(metrics.map((item) => item.clicks)),
    engagements: sum(metrics.map((item) => item.engagements)),
  };
}

function summarize(metrics: z.infer<typeof metricSeries>): AdMetrics {
  const micros = sum(metrics.billed_charge_local_micro ?? []);
  return {
    spend: micros === null ? null : micros / 1_000_000,
    impressions: sum(metrics.impressions ?? []),
    clicks: sum(metrics.clicks ?? []),
    engagements: sum(metrics.engagements ?? []),
  };
}

function chunks<T>(items: T[], count: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / count) }, (_, index) => items.slice(index * count, (index + 1) * count));
}

export async function xAds(settings: AdsSettings): Promise<AdReport> {
  const accountPath = `accounts/${settings.accountId}`;
  const statsPath = `stats/${accountPath}`;
  const hourMs = 3_600_000;
  const end = Math.floor(Date.now() / hourMs) * hourMs;
  const timeRange = {
    start_time: new Date(end - 7 * 24 * hourMs).toISOString().replace(".000", ""),
    end_time: new Date(end).toISOString().replace(".000", ""),
  };
  const [account, active] = await Promise.all([
    ads(settings, accountPath, {}, z.object({ data: z.object({ name: z.string() }) })),
    ads(settings, `${statsPath}/active_entities`, { entity: "CAMPAIGN", ...timeRange }, activeCampaigns),
  ]);

  // Active entity IDs keep the synchronous queries small for the rolling seven-day report.
  const applicable = active.data.filter((item) => placements.some((placement) => item.placements.includes(placement)));
  const ids = [...new Set(applicable.map((row) => row.entity_id))];
  const reports = ids.slice(0, 100);
  const campaignList = reports.length
    ? await ads(settings, `${accountPath}/campaigns`, {
      campaign_ids: reports.join(","), count: String(reports.length), with_deleted: "true",
    }, campaigns)
    : { data: [] };
  const names = new Map(campaignList.data.map((item) => [item.id, item]));
  const shownIds = new Set(reports);
  const requests = placements.flatMap((placement) => chunks([...new Set(applicable
    .filter((row) => shownIds.has(row.entity_id) && row.placements.includes(placement))
    .map((row) => row.entity_id))], 20).map((group) => ({ placement, group })));

  const byId = new Map<string, AdMetrics[]>();
  for (const batch of chunks(requests, 5)) {
    const results = await Promise.all(batch.map(({ placement, group }) => ads(settings, statsPath, {
      entity: "CAMPAIGN",
      entity_ids: group.join(","),
      ...timeRange,
      granularity: "TOTAL",
      metric_groups: "ENGAGEMENT,BILLING",
      placement,
    }, stats)));
    for (const result of results) {
      for (const row of result.data) {
        const current = byId.get(row.id) ?? [];
        byId.set(row.id, [...current, ...(row.id_data ?? []).map((entry) => summarize(entry.metrics))]);
      }
    }
  }

  const rows = reports.map((id) => ({
    id,
    name: names.get(id)?.name ?? id,
    currency: names.get(id)?.currency,
    metrics: combine(byId.get(id) ?? []),
  })).sort((left, right) => (right.metrics.impressions ?? 0) - (left.metrics.impressions ?? 0));
  const currency = rows[0]?.currency;
  const commonCurrency = currency && rows.every((row) => row.currency === currency) ? currency : null;
  const totals = rows.length ? combine(rows.map((row) => row.metrics)) : { spend: null, impressions: 0, clicks: 0, engagements: 0 };

  return {
    kind: "ads",
    name: account.data.name,
    currency: commonCurrency,
    totals: { ...totals, spend: commonCurrency ? totals.spend : null },
    campaigns: rows.slice(0, 10),
    scope: ids.length > reports.length
      ? `Last 7 days · ${reports.length} of ${ids.length} campaigns`
      : "Last 7 days · X placements",
  };
}
