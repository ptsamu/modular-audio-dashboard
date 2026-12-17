"use client";

import { Blocks, Plus } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import type { DashboardLayout } from "@/widgets/layout";
import { widgetRegistry, type WidgetId } from "@/widgets/registry";
import { Button } from "./ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import styles from "./dashboard-grid.module.css";

type Widget = DashboardLayout["widgets"][number];

export function AddWidgetDialog({ onAdd }: { onAdd: (widgetId: WidgetId) => string | null }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggle(next: boolean) {
    setOpen(next);
    setError(null);
  }

  return (
    <Dialog open={open} onOpenChange={toggle}>
      <DialogTrigger asChild>
        <Button variant="outline"><Plus size={16} aria-hidden="true" /> Add widget</Button>
      </DialogTrigger>
      <DialogContent className={styles.widgetDrawer}>
        <DialogTitle>Add a widget</DialogTitle>
        <DialogDescription>Choose what to show on your dashboard.</DialogDescription>
        <div className={styles.registryList}>
          {(Object.keys(widgetRegistry) as WidgetId[]).map((widgetId) => {
            const { title, description } = widgetRegistry[widgetId];
            return (
              <button key={widgetId} className={styles.registryButton} type="button" onClick={() => {
                const problem = onAdd(widgetId);
                if (problem) setError(problem);
                else toggle(false);
              }}>
                <Blocks size={19} aria-hidden="true" />
                <span><strong>{title}</strong><small>{description}</small></span>
                <Plus size={16} aria-hidden="true" />
              </button>
            );
          })}
        </div>
        {error && <p className={styles.fieldError} role="alert">{error}</p>}
      </DialogContent>
    </Dialog>
  );
}

type WidgetSettingsDialogProps = {
  widget: Widget;
  onClose: () => void;
  onReturnFocus: () => void;
  onSave: (config: Record<string, unknown>) => void;
};

export function WidgetSettingsDialog({ widget, onClose, onReturnFocus, onSave }: WidgetSettingsDialogProps) {
  const formId = useId();
  const definition = widgetRegistry[widget.widgetId];
  const [values, setValues] = useState(widget.config);
  const [errors, setErrors] = useState<Record<string, string>>({});

  function setValue(name: string, value: string | boolean) {
    setValues((current) => ({ ...current, [name]: value }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const config = { ...values };

    for (const field of definition.fields) {
      const value = config[field.name];
      if (field.kind === "number" && typeof value === "string") {
        config[field.name] = value === "" ? undefined : Number(value);
      }
    }

    const parsed = definition.configSchema.safeParse(config);
    if (parsed.success) {
      onSave(parsed.data);
      return;
    }

    const nextErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const field = String(issue.path[0] ?? "form");
      nextErrors[field] ??= issue.message;
    }
    setErrors(nextErrors);

    const firstInvalid = event.currentTarget.elements.namedItem(Object.keys(nextErrors)[0]);
    if (firstInvalid instanceof HTMLElement) firstInvalid.focus();
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent onCloseAutoFocus={(event) => {
        event.preventDefault();
        onReturnFocus();
      }}>
        <DialogTitle>{definition.title} settings</DialogTitle>
        <DialogDescription>{definition.description}</DialogDescription>
        <form className={styles.settingsForm} onSubmit={submit} noValidate>
          {definition.fields.map((field) => {
            const id = `${formId}-${field.name}`;
            const value = values[field.name];
            const error = errors[field.name];
            const props = {
              id,
              name: field.name,
              "aria-describedby": error ? `${id}-error` : field.description ? `${id}-description` : undefined,
              "aria-invalid": Boolean(error),
            };

            return (
              <div key={field.name} className={styles.settingField}>
                {field.kind === "checkbox" ? (
                  <label className={styles.checkboxLabel}>
                    <input {...props} type="checkbox" checked={value === true} onChange={(event) => setValue(field.name, event.currentTarget.checked)} />
                    {field.label}
                  </label>
                ) : (
                  <>
                    <label htmlFor={id}>{field.label}</label>
                    {field.kind === "select" ? (
                      <select {...props} value={typeof value === "string" ? value : ""} onChange={(event) => setValue(field.name, event.currentTarget.value)}>
                        {field.options?.map((option) => <option key={option} value={option}>{option}</option>)}
                      </select>
                    ) : (
                      <input
                        {...props}
                        type={field.kind}
                        min={field.kind === "number" ? field.min : undefined}
                        max={field.kind === "number" ? field.max : undefined}
                        step={field.kind === "number" ? field.step ?? "any" : undefined}
                        minLength={field.kind === "text" ? field.min : undefined}
                        maxLength={field.kind === "text" ? field.max : undefined}
                        value={typeof value === "string" || typeof value === "number" ? value : ""}
                        onChange={(event) => setValue(field.name, event.currentTarget.value)}
                      />
                    )}
                  </>
                )}
                {field.description && <small id={`${id}-description`}>{field.description}</small>}
                {error && <small id={`${id}-error`} className={styles.fieldError} role="alert">{error}</small>}
              </div>
            );
          })}
          {errors.form && <p className={styles.fieldError} role="alert">{errors.form}</p>}
          <div className={styles.dialogActions}>
            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
            <Button type="submit">Save settings</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
