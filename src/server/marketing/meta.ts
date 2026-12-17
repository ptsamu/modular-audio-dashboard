import "server-only";

import { z } from "zod";
import { count, currencyCode, days, readProvider } from "./http";
import type { AdMetrics, AdReport, MarketingPeriod, MarketingSettings, SocialReport } from "./types";

const graphVersion = "v24.0";
const graphOrigin = `https://graph.facebook.com/${graphVersion}/`;

function graph<T>(path: string, params: Record<string, string>, schema: z.ZodType<T>, token: string) {
  const url = new URL(path, graphOrigin);
  url.search = new URLSearchParams(params).toString();
  return readProvider(url, schema, `Bearer ${token}`);
}

const metaInsights = z.object({
  spend: count,
  impressions: count,
  clicks: count,
  actions: z.array(z.object({ action_type: z.string(), value: count })).optional(),
  campaign_id: z.string().optional(),
  campaign_name: z.string().optional(),
});

function metaMetrics(row: z.infer<typeof metaInsights> | undefined): AdMetrics {
  return {
    spend: row ? row.spend : 0,
    impressions: row ? row.impressions : 0,
    clicks: row ? row.clicks : 0,
    engagements: row?.actions?.find((action) => action.action_type === "post_engagement")?.value ?? null,
  };
}

export async function metaAds(
  settings: Extract<MarketingSettings, { source: "meta-ads" }>,
  range: MarketingPeriod,
): Promise<AdReport> {
  const id = `act_${settings.accountId.replace(/^act_/, "")}`;
  const filters = { date_preset: `last_${days[range]}d` };
  const metrics = "spend,impressions,clicks,actions";
  const rows = z.object({ data: z.array(metaInsights) });
  const [account, summary, campaigns] = await Promise.all([
    graph(id, { fields: "name,currency" }, z.object({ name: z.string(), currency: currencyCode }), settings.token),
    graph(`${id}/insights`, { ...filters, level: "account", fields: metrics }, rows, settings.token),
    graph(`${id}/insights`, { ...filters, level: "campaign", fields: `campaign_id,campaign_name,${metrics}`, sort: "spend_descending", limit: "10" }, rows, settings.token),
  ]);
  return {
    kind: "ads",
    name: account.name,
    currency: account.currency,
    totals: metaMetrics(summary.data[0]),
    campaigns: campaigns.data.flatMap((row) => row.campaign_id
      ? [{ id: row.campaign_id, name: row.campaign_name ?? row.campaign_id, metrics: metaMetrics(row) }]
      : []),
  };
}

const instagramLink = z.url().refine((value) => {
  const url = new URL(value);
  return url.protocol === "https:" && ["instagram.com", "www.instagram.com"].includes(url.hostname);
});

const instagramProfile = z.object({ username: z.string().regex(/^[A-Za-z0-9_.]+$/), followers_count: count, follows_count: count, media_count: count });
const instagramPosts = z.object({ data: z.array(z.object({
  id: z.string(),
  caption: z.string().optional(),
  media_type: z.string(),
  timestamp: z.string().refine((value) => Number.isFinite(Date.parse(value))).transform((value) => new Date(value).toISOString()),
  permalink: instagramLink,
  like_count: count,
  comments_count: count,
})) });

export async function instagram(
  settings: Extract<MarketingSettings, { source: "instagram" }>,
): Promise<SocialReport> {
  const [profile, media] = await Promise.all([
    graph(settings.accountId, { fields: "username,followers_count,follows_count,media_count" }, instagramProfile, settings.token),
    graph(`${settings.accountId}/media`, { fields: "id,caption,media_type,timestamp,permalink,like_count,comments_count", limit: "10" }, instagramPosts, settings.token),
  ]);
  return {
    kind: "social",
    username: profile.username,
    url: `https://www.instagram.com/${profile.username}/`,
    followers: profile.followers_count,
    following: profile.follows_count,
    postCount: profile.media_count,
    posts: media.data.map((post) => ({
      id: post.id,
      text: post.caption ?? post.media_type.toLowerCase().replaceAll("_", " "),
      url: post.permalink,
      publishedAt: post.timestamp,
      metrics: [
        { label: "Likes", value: post.like_count },
        { label: "Comments", value: post.comments_count },
      ].filter((entry): entry is { label: string; value: number } => entry.value !== null),
    })),
  };
}
