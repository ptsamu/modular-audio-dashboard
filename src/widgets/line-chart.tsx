import { z } from "zod";
import { RevenueChart } from "../components/dashboard-widgets";
import { defineWidget } from "./define-widget";

export const lineChartWidget = defineWidget({
  title: "Revenue over time",
  description: "Daily gross revenue with an optional previous-period comparison.",
  defaultSize: { w: 8, h: 11 },
  minSize: { w: 5, h: 9 },
  responsiveSizes: { md: { size: { w: 5, h: 11 }, minSize: { w: 4, h: 9 } } },
  configSchema: z.strictObject({
    title: z.string().trim().min(1).max(60).default("Revenue over time").meta({ title: "Chart title" }),
    compare: z.boolean().default(true).meta({ title: "Initially show previous period" }),
  }),
  fetchData: ({ stripe }) => stripe(),
  Component: ({ range, config, data }) => (
    <RevenueChart key={String(config.compare)} range={range} data={data} showComparison={config.compare} title={config.title} />
  ),
});
