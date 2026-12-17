"use client";

import { useEffect, useMemo, useState, type ComponentType } from "react";
import type { z } from "zod";
import type { Range, WidgetProps, WidgetSources } from "../widgets/types";
import styles from "./dashboard-widgets.module.css";

type WidgetResourceProps<Schema extends z.ZodObject, Data> = {
  config: unknown;
  configSchema: Schema;
  title: string;
  range: Range;
  sources: WidgetSources | undefined;
  fetchData: ((sources: WidgetSources, config: z.output<Schema>) => Promise<Data>) | undefined;
  component: ComponentType<WidgetProps<z.output<Schema>, Data>>;
};

type Result<Data> = { status: "ready"; data: Data } | { status: "error" };

export function WidgetFallback({ title, error, retry }: { title: string; error?: string; retry?: () => void }) {
  return (
    <section className={styles.panel} aria-busy={error ? undefined : true}>
      <div className={styles.panelHeader}><h2>{title}</h2></div>
      {error ? (
        <div className={styles.widgetMessage} role="status">
          <p>{error}</p>
          {retry && <button className={styles.panelAction} type="button" onClick={retry}>Retry</button>}
        </div>
      ) : (
        <div className={styles.widgetSkeleton} aria-hidden="true">
          <span /><span /><span />
        </div>
      )}
    </section>
  );
}

export function WidgetResource<Schema extends z.ZodObject, Data>({
  config,
  configSchema,
  title,
  range,
  sources,
  fetchData,
  component: Content,
}: WidgetResourceProps<Schema, Data>) {
  const parsedConfig = useMemo(() => configSchema.parse(config), [config, configSchema]);
  const request = useMemo(
    () => sources && fetchData ? () => fetchData(sources, parsedConfig) : undefined,
    [sources, fetchData, parsedConfig],
  );
  const [resource, setResource] = useState<{ request: typeof request; result: Result<Data> }>();

  useEffect(() => {
    if (!request) return;

    let active = true;
    async function load(loadData: () => Promise<Data>) {
      try {
        const data = await loadData();
        if (active) setResource({ request, result: { status: "ready", data } });
      } catch {
        if (active) setResource({ request, result: { status: "error" } });
      }
    }
    void load(request);

    return () => { active = false; };
  }, [request]);

  if (!request) return <Content config={parsedConfig} range={range} data={undefined} />;
  if (!resource || resource.request !== request) return <WidgetFallback title={title} />;
  if (resource.result.status === "error") {
    return <WidgetFallback title={title} error="Couldn’t load this widget’s data." retry={sources?.retry} />;
  }

  return <Content config={parsedConfig} range={range} data={resource.result.data} />;
}
