import { z } from "zod";
import type { StripeDashboardData } from "./stripe-data";

export const rangeSchema = z.enum(["7d", "30d", "90d"]);
export type Range = z.infer<typeof rangeSchema>;

export type WidgetSources = {
  stripe: () => Promise<StripeDashboardData>;
  retry: () => void;
};

export type WidgetSize = { w: number; h: number };
export type Breakpoint = "lg" | "md" | "sm";

export type WidgetRuntimeProps = {
  config: unknown;
  range: Range;
  sources: WidgetSources | undefined;
};

export type WidgetProps<Config, Data> = {
  config: Config;
  range: Range;
  data: Data | undefined;
};
