import { z } from "zod";
import { rangeSchema } from "./types";

export const stripeDashboardDataSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("unconfigured") }),
  z.object({ status: z.literal("unavailable") }),
  z.object({
    status: z.literal("ready"),
    mode: z.enum(["live", "test"]),
    range: rangeSchema,
    currency: z.string().regex(/^[a-z]{3}$/),
    asOf: z.iso.datetime(),
    grossRevenue: z.number().nonnegative(),
    previousGrossRevenue: z.number().nonnegative(),
    paymentCount: z.number().int().nonnegative(),
    previousPaymentCount: z.number().int().nonnegative(),
    series: z.array(z.object({
      date: z.iso.date(),
      current: z.number().nonnegative(),
      previous: z.number().nonnegative(),
    })),
    transactions: z.array(z.object({
      id: z.string(),
      date: z.iso.datetime(),
      status: z.enum(["Paid", "Refunded", "Partially refunded"]),
      amount: z.number().nonnegative(),
    })),
  }),
]);

export type StripeDashboardData = z.infer<typeof stripeDashboardDataSchema>;
