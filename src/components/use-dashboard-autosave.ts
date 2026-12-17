"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DashboardLayout } from "@/widgets/layout";
import type { SaveDashboardLayoutResult } from "@/features/dashboards/actions";

export type SaveLayout = (input: { layout: DashboardLayout; revision: number }) => Promise<SaveDashboardLayoutResult>;

type SaveStatus =
  | { phase: "saved" | "pending" | "saving" }
  | { phase: "error"; message: string }
  | { phase: "conflict"; layout: DashboardLayout; revision: number };
type Failure = Extract<SaveStatus, { phase: "error" | "conflict" }>;

const debounceMs = 600;

export function useDashboardAutosave(initialLayout: DashboardLayout, initialRevision: number, saveLayout?: SaveLayout) {
  const [layout, setLayout] = useState(initialLayout);
  const [status, setStatus] = useState<SaveStatus>({ phase: "saved" });

  const queue = useRef({
    draft: initialLayout,
    revision: initialRevision,
    edit: 0,
    savedEdit: 0,
    failure: null as Failure | null,
    timer: null as ReturnType<typeof setTimeout> | null,
    inFlight: null as Promise<boolean> | null,
    mounted: false,
  });

  const publish = useCallback((next: SaveStatus) => {
    if (queue.current.mounted) setStatus(next);
  }, []);

  const write = useCallback((): Promise<boolean> => {
    const current = queue.current;
    if (current.inFlight) return current.inFlight;
    if (current.edit === current.savedEdit || !saveLayout) return Promise.resolve(true);
    if (current.failure) return Promise.resolve(false);

    const { draft, revision, edit } = current;
    publish({ phase: "saving" });

    const request = Promise.resolve().then(async () => {
      try {
        const result = await saveLayout({ layout: draft, revision });
        if (result.ok) {
          current.revision = result.revision;
          current.savedEdit = edit;
          publish({ phase: current.edit === edit ? "saved" : "pending" });
          return true;
        }

        current.failure = result.reason === "conflict"
          ? { phase: "conflict", layout: result.layout, revision: result.revision }
          : { phase: "error", message: result.message };
      } catch {
        current.failure = { phase: "error", message: "Couldn’t save your layout. Try again." };
      } finally {
        current.inFlight = null;
      }

      publish(current.failure);
      return false;
    });

    current.inFlight = request;
    return request;
  }, [publish, saveLayout]);

  const flush = useCallback(async () => {
    const current = queue.current;
    if (current.timer !== null) {
      clearTimeout(current.timer);
      current.timer = null;
    }

    while (current.edit !== current.savedEdit && saveLayout) {
      if (!(await write())) return false;
    }
    return true;
  }, [saveLayout, write]);

  useEffect(() => {
    const current = queue.current;
    current.mounted = true;

    function beforeUnload(event: BeforeUnloadEvent) {
      if (current.edit !== current.savedEdit) event.preventDefault();
    }

    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      current.mounted = false;
      void flush();
    };
  }, [flush]);

  function update(updater: (previous: DashboardLayout) => DashboardLayout) {
    const current = queue.current;
    if (!saveLayout) return;
    const next = updater(current.draft);
    if (next === current.draft) return;

    current.draft = next;
    current.edit += 1;
    setLayout(next);

    if (!current.failure) {
      if (!current.inFlight) publish({ phase: "pending" });
      if (current.timer !== null) clearTimeout(current.timer);
      current.timer = setTimeout(() => void flush(), debounceMs);
    }
  }

  function retry() {
    const current = queue.current;
    if (current.failure?.phase === "error") {
      current.failure = null;
      void flush();
    }
  }

  function keepMine() {
    const current = queue.current;
    if (current.failure?.phase === "conflict") {
      current.revision = current.failure.revision;
      current.failure = null;
      void flush();
    }
  }

  function useSaved() {
    const current = queue.current;
    if (current.failure?.phase === "conflict") {
      const { layout: saved, revision } = current.failure;
      current.failure = null;
      current.revision = revision;
      current.draft = saved;
      current.savedEdit = current.edit;
      setLayout(saved);
      publish({ phase: "saved" });
    }
  }

  return { layout, status, update, flush, retry, keepMine, useSaved };
}
