import type { ComponentType } from "react";
import { z } from "zod";
import { WidgetResource } from "../components/widget-resource";
import { widgetFields } from "./settings";
import type { Breakpoint, WidgetProps, WidgetRuntimeProps, WidgetSize, WidgetSources } from "./types";

type WidgetDefinition<Schema extends z.ZodObject, Data> = {
  title: string;
  description: string;
  defaultSize: WidgetSize;
  minSize?: WidgetSize;
  responsiveSizes?: Partial<Record<Breakpoint, { size?: WidgetSize; minSize?: WidgetSize }>>;
  configSchema: Schema;
  fetchData?: (sources: WidgetSources, config: z.output<Schema>) => Promise<Data>;
  Component: ComponentType<WidgetProps<z.output<Schema>, NoInfer<Data>>>;
};

export function defineWidget<Schema extends z.ZodObject, Data>(
  definition: WidgetDefinition<Schema, Data>,
) {
  const { configSchema, Component, fetchData, title } = definition;

  function RegisteredWidget({ config, range, sources }: WidgetRuntimeProps) {
    return (
      <WidgetResource
        config={config}
        configSchema={configSchema}
        range={range}
        sources={sources}
        title={title}
        fetchData={fetchData}
        component={Component}
      />
    );
  }

  return {
    ...definition,
    defaultConfig: configSchema.parse({}),
    fields: widgetFields(configSchema),
    Component: RegisteredWidget,
  };
}
