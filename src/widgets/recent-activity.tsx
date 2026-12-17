import { z } from "zod";
import { ActivityFeed } from "../components/dashboard-widgets";
import { defineWidget } from "./define-widget";

export const recentActivityWidget = defineWidget({
  title: "Recent activity",
  description: "A feed of the latest payment activity.",
  defaultSize: { w: 4, h: 11 },
  minSize: { w: 3, h: 8 },
  responsiveSizes: {
    md: { size: { w: 3, h: 11 } },
    sm: { minSize: { w: 4, h: 8 } },
  },
  configSchema: z.strictObject({
    title: z.string().trim().min(1).max(60).default("Recent activity").meta({ title: "Feed title" }),
    events: z.int().min(1).max(12).default(4).meta({ title: "Number of events" }),
  }),
  fetchData: ({ stripe }) => stripe(),
  Component: ({ config, data }) => <ActivityFeed data={data} {...config} />,
});
