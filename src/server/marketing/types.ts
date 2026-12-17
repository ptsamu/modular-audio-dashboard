import { z } from "zod";

export const marketingSource = z.enum(["meta-ads", "x-ads", "instagram", "x"]);
export type MarketingSource = z.infer<typeof marketingSource>;
export type MarketingPeriod = "7d" | "30d" | "90d";

export const marketingNames: Record<MarketingSource, string> = {
  "meta-ads": "Meta Ads",
  "x-ads": "X Ads",
  instagram: "Instagram",
  x: "X / Twitter",
};

const secret = z.string().trim().min(8).max(3000).regex(/^[\x21-\x7e]+$/);
const numericId = z.string().trim().regex(/^[0-9]{1,32}$/);

export const marketingSettings = z.discriminatedUnion("source", [
  z.object({ source: z.literal("meta-ads"), accountId: z.string().trim().regex(/^(act_)?[0-9]{1,32}$/), token: secret }),
  z.object({ source: z.literal("x-ads"), accountId: z.string().trim().regex(/^[a-zA-Z0-9]{1,30}$/), consumerKey: secret, consumerSecret: secret, accessToken: secret, accessTokenSecret: secret }),
  z.object({ source: z.literal("instagram"), accountId: numericId, token: secret }),
  z.object({ source: z.literal("x"), username: z.string().trim().regex(/^@?[A-Za-z0-9_]{1,15}$/), token: secret }),
]);

export type MarketingSettings = z.infer<typeof marketingSettings>;

export type AdMetrics = {
  spend: number | null;
  impressions: number | null;
  clicks: number | null;
  engagements: number | null;
};

export type AdReport = {
  kind: "ads";
  name: string;
  currency: string | null;
  totals: AdMetrics;
  campaigns: Array<{ id: string; name: string; metrics: AdMetrics; currency?: string }>;
  scope?: string;
};

export type Post = {
  id: string;
  text: string;
  url: string;
  publishedAt: string;
  metrics: Array<{ label: string; value: number }>;
};

export type SocialReport = {
  kind: "social";
  username: string;
  url: string;
  followers: number | null;
  following: number | null;
  postCount: number | null;
  posts: Post[];
};

export type MarketingReport = AdReport | SocialReport;
