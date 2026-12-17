import { z } from "zod";

type FieldDetails = { name: string; label: string; description?: string };

export type WidgetField = FieldDetails & (
  | { kind: "text"; min?: number; max?: number }
  | { kind: "number"; min?: number; max?: number; step?: number }
  | { kind: "checkbox" }
  | { kind: "select"; options: string[] }
);

function unwrap(schema: z.ZodType): z.ZodType {
  if (schema instanceof z.ZodDefault || schema instanceof z.ZodOptional) {
    return unwrap(schema.unwrap() as z.ZodType);
  }
  return schema;
}

export function widgetFields(configSchema: z.ZodObject): WidgetField[] {
  return Object.entries(configSchema.shape).map(([name, field]) => {
    const schema = unwrap(field);
    const metadata = field.meta() ?? schema.meta();
    const details = {
      name,
      label: metadata?.title ?? name,
      description: metadata?.description,
    };

    if (schema instanceof z.ZodString) {
      return { ...details, kind: "text", min: schema.minLength ?? undefined, max: schema.maxLength ?? undefined };
    }
    if (schema instanceof z.ZodNumber) {
      return {
        ...details,
        kind: "number",
        min: schema.minValue ?? undefined,
        max: schema.maxValue ?? undefined,
        step: schema.isInt ? 1 : undefined,
      };
    }
    if (schema instanceof z.ZodBoolean) return { ...details, kind: "checkbox" };
    if (schema instanceof z.ZodEnum) return { ...details, kind: "select", options: schema.options.map(String) };

    throw new Error(`Widget settings field "${name}" uses an unsupported Zod type.`);
  });
}
