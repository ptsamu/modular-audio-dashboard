import "server-only";

import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { unstable_cache } from "next/cache";
import { getDatabase } from "@/server/db";
import { marketingConnections } from "@/server/db/schema";
import { ProviderError } from "./http";
import { instagram, metaAds } from "./meta";
import { marketingSettings, type MarketingPeriod, type MarketingSettings, type MarketingSource } from "./types";
import { xAds, xProfile } from "./x";

export type MarketingConnection = typeof marketingConnections.$inferSelect;

function key() {
  const value = process.env.STRIPE_ENCRYPTION_KEY?.trim();
  if (!value) throw new Error("Integration encryption is unavailable.");
  const root = Buffer.from(value, "base64");
  if (root.length !== 32 || root.toString("base64") !== value) throw new Error("Invalid encryption key.");
  return Buffer.from(hkdfSync("sha256", root, "", "modular-audio:marketing:encryption:v1", 32));
}

function aad(workspaceId: string, source: MarketingSource) {
  return Buffer.from(`modular-audio:marketing:v1:${workspaceId}:${source}`);
}

function seal(workspaceId: string, settings: MarketingSettings) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), nonce);
  cipher.setAAD(aad(workspaceId, settings.source));
  const body = Buffer.concat([cipher.update(JSON.stringify(settings)), cipher.final()]);
  return ["v1", ...[nonce, cipher.getAuthTag(), body].map((part) => part.toString("base64url"))].join(".");
}

function open(connection: MarketingConnection, source: MarketingSource) {
  const [version, nonce, tag, body] = connection.encryptedSettings.split(".");
  if (version !== "v1" || !nonce || !tag || !body) throw new Error("Invalid connection.");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(nonce, "base64url"));
  decipher.setAAD(aad(connection.workspaceId, source));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  const plain = Buffer.concat([decipher.update(Buffer.from(body, "base64url")), decipher.final()]).toString();
  const settings = marketingSettings.parse(JSON.parse(plain));
  if (settings.source !== source) throw new Error("Invalid provider settings.");
  return settings;
}

function runReport(settings: MarketingSettings, range: MarketingPeriod) {
  switch (settings.source) {
    case "meta-ads": return metaAds(settings, range);
    case "x-ads": return xAds(settings);
    case "instagram": return instagram(settings);
    case "x": return xProfile(settings);
  }
}

export function marketingProblem(error: unknown) {
  return error instanceof ProviderError ? error.message : "The report is unavailable. Check the connection and try again.";
}

export async function prepareMarketingConnection(workspaceId: string, settings: MarketingSettings) {
  const encryptedSettings = seal(workspaceId, settings);
  await runReport(settings, "7d");
  return encryptedSettings;
}

export async function listMarketingConnections(workspaceId: string) {
  return getDatabase().select().from(marketingConnections).where(eq(marketingConnections.workspaceId, workspaceId));
}

export function getMarketingReport(connection: MarketingConnection, source: MarketingSource, range: MarketingPeriod) {
  const period = source === "meta-ads" ? range : "7d";
  const cached = unstable_cache(
    () => runReport(open(connection, source), period),
    ["marketing-report-v1", connection.workspaceId, source, connection.updatedAt.toISOString(), period],
    { revalidate: 300 },
  );
  return cached();
}
