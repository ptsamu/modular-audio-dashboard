import { z } from "zod";
import { TransactionsTable } from "../components/dashboard-widgets";
import { defineWidget } from "./define-widget";

export const dataTableWidget = defineWidget({
  title: "Recent transactions",
  description: "A table of recent payments, amounts, and payment statuses.",
  defaultSize: { w: 12, h: 10 },
  minSize: { w: 6, h: 7 },
  responsiveSizes: { md: { minSize: { w: 5, h: 7 } } },
  configSchema: z.strictObject({
    title: z.string().trim().min(1).max(60).default("Recent transactions").meta({ title: "Table title" }),
    rows: z.int().min(1).max(12).default(4).meta({ title: "Rows shown initially" }),
  }),
  fetchData: ({ stripe }) => stripe(),
  Component: ({ config, data }) => <TransactionsTable data={data} {...config} />,
});
