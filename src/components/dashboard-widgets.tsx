"use client";

import { useId, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChartNoAxesCombined,
  CreditCard,
  LayoutGrid,
  MoveUpRight,
  UserRoundPlus,
  UsersRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { StripeDashboardData } from "../widgets/stripe-data";
import type { Range } from "../widgets/types";
import styles from "./dashboard-widgets.module.css";

export type { Range } from "../widgets/types";

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});
const shortDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const transactionDate = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
const number = new Intl.NumberFormat("en-US");
const relativeDate = new Intl.RelativeTimeFormat("en-US", { numeric: "auto" });

function money(currency: string, options?: Intl.NumberFormatOptions) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency, ...options });
}

function sourceLabel(data: StripeDashboardData | undefined) {
  if (data?.status === "unconfigured") return "Sample data";
  if (data?.status === "ready") return data.mode === "live" ? "Stripe live" : "Stripe test";
}

function percentChange(current: number, previous: number) {
  if (previous === 0 && current !== 0) return "";
  const percent = previous === 0 ? 0 : (current - previous) / previous * 100;
  const sign = percent < 0 ? "−" : percent > 0 ? "+" : "";
  return `${sign}${number.format(Math.round(Math.abs(percent) * 10) / 10)}%`;
}

function relativeTime(date: string, asOf: string) {
  const minutes = Math.max(0, Math.floor((Date.parse(asOf) - Date.parse(date)) / 60_000));
  if (minutes < 60) return relativeDate.format(-minutes, "minute");
  if (minutes < 1_440) return relativeDate.format(-Math.floor(minutes / 60), "hour");
  return relativeDate.format(-Math.floor(minutes / 1_440), "day");
}
const wholeCurrency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
const revenueTotals = {
  "7d": { total: 14648, change: 8.2 },
  "30d": { total: 48562, change: 12.8 },
  "90d": { total: 132904, change: 18.4 },
};

function revenueMetric(range: Range) {
  const { total, change } = revenueTotals[range];
  return { value: wholeCurrency.format(total), change: `+${change}%` };
}

const metrics: ReadonlyArray<{
  label: string;
  icon: LucideIcon;
  values: Record<Range, { value: string; change: string }>;
}> = [
  {
    label: "Total revenue",
    icon: Wallet,
    values: { "7d": revenueMetric("7d"), "30d": revenueMetric("30d"), "90d": revenueMetric("90d") },
  },
  {
    label: "Active users",
    icon: UsersRound,
    values: {
      "7d": { value: "1,204", change: "+4.6%" },
      "30d": { value: "2,418", change: "+8.2%" },
      "90d": { value: "5,610", change: "+14.5%" },
    },
  },
  {
    label: "Transactions",
    icon: CreditCard,
    values: {
      "7d": { value: "362", change: "+6.7%" },
      "30d": { value: "1,284", change: "+5.4%" },
      "90d": { value: "3,506", change: "+11.7%" },
    },
  },
  {
    label: "Conversion rate",
    icon: ChartNoAxesCombined,
    values: {
      "7d": { value: "3.84%", change: "+0.6%" },
      "30d": { value: "3.62%", change: "−0.4%" },
      "90d": { value: "3.71%", change: "+1.1%" },
    },
  },
];

export function KpiRow({
  range,
  metric = "All metrics",
  showComparison = true,
  data,
}: {
  range: Range;
  metric?: string;
  showComparison?: boolean;
  data?: StripeDashboardData;
}) {
  const visibleMetrics = metric === "All metrics" ? metrics : metrics.filter(({ label }) => label === metric);
  const live = data?.status === "ready" ? data : undefined;
  const stripeMetrics: Record<string, { value: string; change: string }> = live ? {
    "Total revenue": {
      value: money(live.currency, { maximumFractionDigits: 0 }).format(live.grossRevenue),
      change: percentChange(live.grossRevenue, live.previousGrossRevenue),
    },
    Transactions: {
      value: number.format(live.paymentCount),
      change: percentChange(live.paymentCount, live.previousPaymentCount),
    },
  } : {};
  const source = sourceLabel(data);

  return (
    <div className={styles.metricStrip} role="region" aria-label="Key metrics">
      <div className={styles.metricGrid} data-single={visibleMetrics.length === 1 || undefined}>
        {visibleMetrics.map(({ label, icon: Icon, values }, index) => {
          const unavailable = Boolean(live && !stripeMetrics[label]);
          const { value, change } = live ? stripeMetrics[label] ?? { value: "—", change: "" } : values[range];
          const isDown = change.startsWith("−");
          const Direction = isDown ? ArrowDownRight : ArrowUpRight;
          const showSource = source && index === 0 && !unavailable;

          return (
            <article className={styles.metric} key={label}>
              <div className={styles.metricHead}>
                <h2>{label}</h2>
                <span className={styles.metricIcon}><Icon size={16} aria-hidden="true" /></span>
              </div>
              <div className={styles.metricValue}>{value}</div>
              <div className={styles.metricContext}>
                {showComparison && change && (
                  <span className={isDown ? styles.changeDown : styles.changeUp} aria-label={`${change} vs. previous period`}>
                    <Direction size={12} aria-hidden="true" />{change}
                  </span>
                )}
                {showSource && <span className={styles.sourceLabel}>{source}</span>}
                {!showSource && unavailable && <span>Requires app analytics</span>}
                {!showSource && !unavailable && showComparison && <span>{change ? "vs. previous period" : "No prior period value"}</span>}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

const dailyRevenue = [
  740, 1000, 910, 1150, 1040, 1330, 1530, 1170, 1240, 1620,
  1560, 1810, 1560, 1400, 1690, 2060, 1850, 2130, 1880, 1640,
  1880, 2110, 2260, 2090, 2500, 2430, 2200, 2640, 2460, 2840,
];

const revenueProfile: Record<Range, number[]> = {
  "7d": [1580, 1770, 2300, 1930, 2110, 2410, 2550],
  "30d": dailyRevenue,
  "90d": Array.from({ length: 90 }, (_, index) => {
    const profile = dailyRevenue[index % dailyRevenue.length];
    return Math.round(profile * (0.62 + index / 205) + Math.cos(index * 0.52) * 240);
  }),
};

function revenueSeries(range: Range) {
  const days = revenueProfile[range];
  const { total, change } = revenueTotals[range];
  const previousTotal = total / (1 + change / 100);
  const dailyTotal = days.reduce((sum, value) => sum + value, 0);
  const previousDays = days.map((value, index) => value * 0.91 + Math.cos(index * 0.89) * 330);
  const previousDailyTotal = previousDays.reduce((sum, value) => sum + value, 0);

  return days.map((value, index) => ({
    date: Date.UTC(2026, 5, 30 - (days.length - 1 - index)),
    current: Math.round(value * total / dailyTotal),
    previous: Math.round(previousDays[index] * previousTotal / previousDailyTotal),
  }));
}

const chartData = {
  "7d": revenueSeries("7d"),
  "30d": revenueSeries("30d"),
  "90d": revenueSeries("90d"),
};

function revenueTick(value: number) {
  return value === 0 ? "$0" : `$${Number((value / 1000).toFixed(1))}k`;
}

export function RevenueChart({
  range,
  title = "Revenue over time",
  showComparison = true,
  data: sourceData,
}: {
  range: Range;
  title?: string;
  showComparison?: boolean;
  data?: StripeDashboardData;
}) {
  const id = useId();
  const fillId = `revenue-gradient-${id}`;
  const [compare, setCompare] = useState(showComparison);
  const live = sourceData?.status === "ready" ? sourceData : undefined;
  const data = live ? live.series.map((point) => ({ ...point, date: Date.parse(point.date) })) : chartData[range];
  const tooltipCurrency = live ? money(live.currency) : usd;
  const axisCurrency = live ? money(live.currency, { notation: "compact", maximumFractionDigits: 1 }) : undefined;
  const tickInterval = range === "90d" ? 15 : range === "30d" ? 5 : 1;
  const ticks = data
    .filter((_, index) => index % tickInterval === 0 || index === data.length - 1)
    .map(({ date }) => date);

  return (
    <section className={styles.panel} aria-labelledby={`revenue-title-${id}`}>
      <div className={styles.panelHeader}>
        <div>
          <h2 id={`revenue-title-${id}`}>{title}</h2>
          <p>Daily gross revenue{live ? ` · ${live.currency.toUpperCase()}` : ""}{sourceData ? ` · ${sourceLabel(sourceData)}` : ""}</p>
        </div>
        <div className={styles.legend}>
          <span className={styles.legendCurrent}><i aria-hidden="true" />Current period</span>
          <button
            className={styles.legendPrevious}
            type="button"
            aria-pressed={compare}
            onClick={() => setCompare(!compare)}
          >
            <i aria-hidden="true" />Previous period
          </button>
        </div>
      </div>
      <div className={styles.chart}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <AreaChart data={data} margin={{ top: 6, right: 16, bottom: 0, left: 0 }} accessibilityLayer>
            <defs>
              <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--chart-accent)" stopOpacity={0.31} />
                <stop offset="100%" stopColor="var(--chart-accent)" stopOpacity={0.035} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeDasharray="3 4" />
            <XAxis
              dataKey="date"
              tickFormatter={(date: number) => shortDate.format(date)}
              ticks={ticks}
              tick={{ fill: "var(--quiet)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              tickMargin={10}
              minTickGap={14}
            />
            <YAxis
              tickFormatter={(value: number) => axisCurrency?.format(value) ?? revenueTick(value)}
              tick={{ fill: "var(--quiet)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={live ? 54 : 44}
              tickCount={5}
            />
            <Tooltip
              labelFormatter={(date) => shortDate.format(Number(date))}
              formatter={(value, name) => [tooltipCurrency.format(Number(value)), name]}
              cursor={{ stroke: "var(--quiet)", strokeDasharray: "3 4", strokeWidth: 1 }}
              contentStyle={{
                background: "var(--panel)",
                border: "1px solid var(--border)",
                borderRadius: 8,
                fontSize: 12,
                boxShadow: "0 10px 24px #0003",
              }}
              labelStyle={{ color: "var(--text)", fontWeight: 600, marginBottom: 4 }}
            />
            {compare && (
              <Area
                name="Previous period"
                dataKey="previous"
                type="monotone"
                fill="none"
                stroke="var(--quiet)"
                strokeWidth={1.5}
                strokeDasharray="4 5"
                activeDot={{ r: 3 }}
                isAnimationActive={false}
              />
            )}
            <Area
              name="Current period"
              dataKey="current"
              type="monotone"
              fill={`url(#${fillId})`}
              stroke="var(--chart-accent)"
              strokeWidth={2.5}
              activeDot={{ r: 4, fill: "var(--chart-accent)", stroke: "var(--panel)", strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

const transactions = [
  { id: "TX-2084", name: "Olivia Chen", initials: "OC", tone: "rose", date: "Jun 30, 2026", status: "Paid", amount: 249 },
  { id: "TX-2083", name: "Jonah Patel", initials: "JP", tone: "orange", date: "Jun 29, 2026", status: "Paid", amount: 129 },
  { id: "TX-2082", name: "Amara Okafor", initials: "AO", tone: "slate", date: "Jun 29, 2026", status: "Pending", amount: 89 },
  { id: "TX-2081", name: "Theo Martin", initials: "TM", tone: "sage", date: "Jun 28, 2026", status: "Paid", amount: 349 },
  { id: "TX-2080", name: "Maya Kim", initials: "MK", tone: "rose", date: "Jun 27, 2026", status: "Refunded", amount: 129 },
  { id: "TX-2079", name: "Nina Flores", initials: "NF", tone: "orange", date: "Jun 26, 2026", status: "Paid", amount: 199 },
  { id: "TX-2078", name: "Sam Bennett", initials: "SB", tone: "slate", date: "Jun 26, 2026", status: "Paid", amount: 249 },
];

export function TransactionsTable({
  title = "Recent transactions",
  rows = 4,
  data,
}: {
  title?: string;
  rows?: number;
  data?: StripeDashboardData;
}) {
  const id = useId();
  const [showAll, setShowAll] = useState(false);
  const live = data?.status === "ready" ? data : undefined;
  const amountFormat = live ? money(live.currency) : usd;
  const paymentRows = live ? live.transactions.map((payment) => ({
    ...payment,
    name: `Payment …${payment.id.slice(-8)}`,
    initials: "",
    tone: "slate",
    date: transactionDate.format(Date.parse(payment.date)),
  })) : transactions;
  const visibleTransactions = showAll ? paymentRows : paymentRows.slice(0, rows);
  const source = sourceLabel(data);

  return (
    <section className={styles.panel} aria-labelledby={`transactions-title-${id}`}>
      <div className={styles.panelHeader}>
        <div className={styles.panelTitleGroup}>
          <h2 id={`transactions-title-${id}`}>{title}</h2>
          {source && <span className={styles.sourceLabel}>{source}</span>}
        </div>
        {paymentRows.length > rows && (
          <button
            className={styles.panelAction}
            type="button"
            aria-expanded={showAll}
            aria-controls={`transaction-rows-${id}`}
            onClick={() => setShowAll(!showAll)}
          >
            {showAll ? "Show less" : "View all"} <MoveUpRight size={13} aria-hidden="true" />
          </button>
        )}
      </div>
      {visibleTransactions.length === 0 ? (
        <p className={styles.widgetMessage}>No Stripe payments in this period.</p>
      ) : <div className={styles.tableWrap}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">{live ? "Payment" : "Customer"}</th>
              <th scope="col" className={styles.dateColumn}>Date</th>
              <th scope="col">Status</th>
              <th scope="col" className={styles.amount}>Amount</th>
            </tr>
          </thead>
          <tbody id={`transaction-rows-${id}`}>
            {visibleTransactions.map((transaction) => (
              <tr key={transaction.id}>
                <td>
                  <div className={styles.customer}>
                    <span className={styles.customerAvatar} data-tone={transaction.tone} aria-hidden="true">
                      {transaction.initials || <CreditCard size={13} />}
                    </span>
                    <span>{transaction.name}</span>
                  </div>
                </td>
                <td className={styles.dateColumn}>{transaction.date}</td>
                <td>
                  <span className={styles.tableStatus} data-status={transaction.status}>{transaction.status}</span>
                </td>
                <td className={styles.amount}>{amountFormat.format(transaction.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>}
    </section>
  );
}

const activities = [
  {
    id: "payment",
    icon: Wallet,
    tone: "positive",
    title: "Payment received",
    detail: "Olivia Chen paid $249.00",
    time: "12 min ago",
  },
  {
    id: "member",
    icon: UserRoundPlus,
    tone: "accent",
    title: "Workspace member joined",
    detail: "Nina Flores joined as an Editor",
    time: "48 min ago",
  },
  {
    id: "updated",
    icon: LayoutGrid,
    tone: "neutral",
    title: "Dashboard updated",
    detail: "Alex Rivera edited Overview",
    time: "2 hours ago",
  },
  {
    id: "pending",
    icon: CreditCard,
    tone: "amber",
    title: "Payment pending",
    detail: "Amara Okafor · $89.00",
    time: "3 hours ago",
  },
];

export function ActivityFeed({
  title = "Recent activity",
  events = 4,
  data,
}: {
  title?: string;
  events?: number;
  data?: StripeDashboardData;
}) {
  const id = useId();
  const live = data?.status === "ready" ? data : undefined;
  const source = sourceLabel(data);
  const amountFormat = live ? money(live.currency) : usd;
  const feed = live ? live.transactions.map((payment) => ({
    id: payment.id,
    icon: payment.status === "Paid" ? Wallet : CreditCard,
    tone: payment.status === "Paid" ? "positive" : "neutral",
    title: {
      Paid: "Payment received",
      Refunded: "Payment refunded",
      "Partially refunded": "Payment partially refunded",
    }[payment.status],
    detail: `${amountFormat.format(payment.amount)} · Payment …${payment.id.slice(-8)}`,
    time: relativeTime(payment.date, live.asOf),
  })) : activities;

  return (
    <section className={styles.panel} aria-labelledby={`activity-title-${id}`}>
      <div className={styles.panelHeader}>
        <div className={styles.panelTitleGroup}>
          <h2 id={`activity-title-${id}`}>{title}</h2>
          {source && <span className={styles.sourceLabel}>{source}</span>}
        </div>
      </div>
      {feed.length === 0 ? (
        <p className={styles.widgetMessage}>No Stripe payment activity in this period.</p>
      ) : <ul className={styles.feed}>
        {feed.slice(0, events).map(({ id, icon: Icon, tone, title, detail, time }) => (
          <li className={styles.feedItem} key={id}>
            <span className={styles.feedIcon} data-tone={tone}><Icon size={15} aria-hidden="true" /></span>
            <div className={styles.feedCopy}>
              <strong>{title}</strong>
              <span>{detail}</span>
            </div>
            <span className={styles.feedTime}>{time}</span>
          </li>
        ))}
      </ul>}
    </section>
  );
}
