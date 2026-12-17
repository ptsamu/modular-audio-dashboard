import "server-only";

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import Stripe from "stripe";
import type { StripeDashboardData } from "@/widgets/stripe-data";
import type { Range } from "@/widgets/types";
import { getDatabase } from "@/server/db";
import { stripeConnections } from "@/server/db/schema";

const day = 24 * 60 * 60;
const periodDays: Record<Range, number> = { "7d": 7, "30d": 30, "90d": 90 };
const zeroDecimalCurrencies = new Set([
  "bif", "clp", "djf", "gnf", "jpy", "kmf", "krw", "mga",
  "pyg", "rwf", "vnd", "vuv", "xaf", "xof", "xpf",
]);
const threeDecimalCurrencies = new Set(["bhd", "jod", "kwd", "omr", "tnd"]);
const supportedCurrencies = new Set(Intl.supportedValuesOf("currency").map((code) => code.toLowerCase()));

type StripeMode = "live" | "test";
type StripeReport = Extract<StripeDashboardData, { status: "ready" }>;

function encryptionKey() {
  const value = process.env.STRIPE_ENCRYPTION_KEY?.trim();
  if (!value) return null;
  const key = Buffer.from(value, "base64");
  return key.length === 32 && key.toString("base64") === value ? key : null;
}

function associatedData(workspaceId: string) {
  return Buffer.from(`modular-audio:stripe:v1:${workspaceId}`);
}

function keyMode(key: string): StripeMode | null {
  const mode = /^rk_(live|test)_[A-Za-z0-9_-]{10,500}$/.exec(key)?.[1];
  return mode === "live" || mode === "test" ? mode : null;
}

function openKey(workspaceId: string, encryptedKey: string) {
  const key = encryptionKey();
  if (!key) throw new Error("Stripe connection encryption is unavailable");

  const [version, nonce, tag, ciphertext] = encryptedKey.split(".");
  if (version !== "v1" || !nonce || !tag || !ciphertext) {
    throw new Error("Stripe connection ciphertext is invalid");
  }
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(nonce, "base64url"));
  decipher.setAAD(associatedData(workspaceId));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  const plain = Buffer.concat([
    decipher.update(Buffer.from(ciphertext, "base64url")),
    decipher.final(),
  ]).toString("utf8");
  const mode = keyMode(plain);
  if (!mode) throw new Error("Stripe connection credentials are invalid");
  return { mode, plain };
}

export function isStripeCurrency(currency: string) {
  return supportedCurrencies.has(currency);
}

export function isStripeEncryptionConfigured() {
  return encryptionKey() !== null;
}

function clientFor(key: string) {
  return new Stripe(key, { timeout: 5_000, maxNetworkRetries: 0, telemetry: false });
}

export async function verifyAndEncryptStripeKey(workspaceId: string, restrictedKey: string) {
  if (!keyMode(restrictedKey)) {
    return { ok: false, message: "Enter a restricted Stripe key beginning with rk_live_ or rk_test_." } as const;
  }
  const key = encryptionKey();
  if (!key) {
    return { ok: false, message: "Stripe connection encryption needs to be configured in the deployment." } as const;
  }

  try {
    await clientFor(restrictedKey).charges.list({ limit: 1 });
  } catch {
    return { ok: false, message: "Stripe couldn’t read charges with this key. Check its Charges read permission." } as const;
  }

  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(associatedData(workspaceId));
  const ciphertext = Buffer.concat([cipher.update(restrictedKey, "utf8"), cipher.final()]);
  const parts = [nonce, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64url"));
  return { ok: true, encryptedKey: ["v1", ...parts].join(".") } as const;
}

async function readConnection(workspaceId: string) {
  const [connection] = await getDatabase()
    .select({ encryptedKey: stripeConnections.encryptedKey, currency: stripeConnections.currency })
    .from(stripeConnections)
    .where(eq(stripeConnections.workspaceId, workspaceId))
    .limit(1);
  return connection;
}

export async function getStripeConnectionInfo(workspaceId: string) {
  const connection = await readConnection(workspaceId);
  if (!connection) return { status: "unconfigured" } as const;

  try {
    const { mode } = openKey(workspaceId, connection.encryptedKey);
    return { status: "ready", mode, currency: connection.currency } as const;
  } catch {
    return { status: "unavailable", currency: connection.currency } as const;
  }
}

function timestamp(seconds: number) {
  return new Date(seconds * 1_000).toISOString();
}

function currencyFactor(currency: string) {
  if (zeroDecimalCurrencies.has(currency)) return 1;
  if (threeDecimalCurrencies.has(currency)) return 1_000;
  return 100;
}

async function fetchStripeReport(key: string, mode: StripeMode, currency: string, range: Range): Promise<StripeReport> {
  const asOf = Math.floor(Date.now() / 1_000);
  const days = periodDays[range];
  const currentStart = Math.floor(asOf / day) * day - (days - 1) * day;
  const previousStart = currentStart - days * day;
  const previousEnd = asOf - days * day;
  const factor = currencyFactor(currency);
  const series = Array.from({ length: days }, (_, index) => ({
    date: timestamp(currentStart + index * day).slice(0, 10),
    current: 0,
    previous: 0,
  }));
  const transactions: StripeReport["transactions"] = [];
  let currentMinorUnits = 0;
  let previousMinorUnits = 0;
  let paymentCount = 0;
  let previousPaymentCount = 0;
  let processed = 0;
  const deadline = Date.now() + 20_000;

  for await (const charge of clientFor(key).charges.list({ created: { gte: previousStart, lt: asOf }, limit: 100 })) {
    if (++processed > 20_000 || Date.now() > deadline) {
      throw new Error("Stripe reporting interval exceeded the request budget");
    }
    if (charge.currency !== currency || charge.status !== "succeeded" || charge.amount_captured <= 0) continue;

    const amount = charge.amount_captured;
    if (charge.created >= currentStart) {
      const index = Math.floor((charge.created - currentStart) / day);
      series[index].current += amount;
      currentMinorUnits += amount;
      paymentCount++;
      if (transactions.length < 20) {
        const status = charge.refunded ? "Refunded" : charge.amount_refunded > 0 ? "Partially refunded" : "Paid";
        transactions.push({ id: charge.id, date: timestamp(charge.created), status, amount: amount / factor });
      }
    } else if (charge.created < previousEnd) {
      const index = Math.floor((charge.created - previousStart) / day);
      series[index].previous += amount;
      previousMinorUnits += amount;
      previousPaymentCount++;
    }
  }

  return {
    status: "ready",
    mode,
    range,
    currency,
    asOf: timestamp(asOf),
    grossRevenue: currentMinorUnits / factor,
    previousGrossRevenue: previousMinorUnits / factor,
    paymentCount,
    previousPaymentCount,
    series: series.map((point) => ({
      date: point.date,
      current: point.current / factor,
      previous: point.previous / factor,
    })),
    transactions,
  };
}

export async function getStripeDashboardData(workspaceId: string, range: Range): Promise<StripeDashboardData> {
  try {
    const connection = await readConnection(workspaceId);
    if (!connection) return { status: "unconfigured" };
    const { mode, plain } = openKey(workspaceId, connection.encryptedKey);
    return await fetchStripeReport(plain, mode, connection.currency, range);
  } catch {
    return { status: "unavailable" };
  }
}
