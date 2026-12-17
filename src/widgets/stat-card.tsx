import { z } from "zod";
import { KpiRow } from "../components/dashboard-widgets";
import { defineWidget } from "./define-widget";

export const statCardWidget = defineWidget({
  title: "Key metrics",
  description: "Revenue, users, transactions, and conversion at a glance.",
  defaultSize: { w: 12, h: 4 },
  minSize: { w: 12, h: 4 },
  responsiveSizes: { sm: { size: { w: 4, h: 8 }, minSize: { w: 4, h: 8 } } },
  configSchema: z.strictObject({
    metric: z.enum(["All metrics", "Total revenue", "Active users", "Transactions", "Conversion rate"])
      .default("All metrics").meta({ title: "Metric" }),
    showComparison: z.boolean().default(true).meta({ title: "Show period comparison" }),
  }),
  fetchData: ({ stripe }) => stripe(),
  Component: ({ range, config, data }) => <KpiRow range={range} data={data} {...config} />,
});
