"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { ContentItem } from "@/lib/types";

export type EditorSaveState = "Saved" | "Saving..." | "Unsaved changes" | "Save failed";
export type EditorPublishStatus = "draft" | "published" | "scheduled";

interface UseInkRoomEditorSaveOptions {
  editId: string | null;
  editorPath: string;
  autosaveDelayMs?: number;
  buildPayload: (targetStatus: EditorPublishStatus, currentId: string | null, preservedPublishedAt?: string) => Partial<ContentItem>;
  canSave: () => boolean;
  missingRequiredMessage?: string;
}

/**
 * Shared save and autosave state machine for Ink Room content editors.
 * Prevents duplicate item creation, concurrent save races, initial-load autosaves,
 * and accidental status downgrades from "published" back to "draft".
 */
export function useInkRoomEditorSave({
  editId,
  editorPath,
  autosaveDelayMs = 3500,
  buildPayload,
  canSave,
  missingRequiredMessage = "Please enter a title before saving.",
}: UseInkRoomEditorSaveOptions) {
  const router = useRouter();

  const [activeId, setActiveId] = useState<string | null>(editId);
  const [status, setStatus] = useState<EditorPublishStatus>("draft");
  const [saveState, setSaveState] = useState<EditorSaveState>("Saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [dirtyVersion, setDirtyVersion] = useState(0);

  const persistedIdRef = useRef<string | null>(editId);
  const loadedIdRef = useRef<string | null>(null);
  const statusRef = useRef<EditorPublishStatus>("draft");
  const publishedAtRef = useRef<string | undefined>(undefined);
  const dirtyVersionRef = useRef(0);

  const isSavingRef = useRef(false);
  const queuedSaveRef = useRef<{ status: EditorPublishStatus; isManual: boolean } | null>(null);
  const autosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);

  const buildPayloadRef = useRef(buildPayload);
  buildPayloadRef.current = buildPayload;
  const canSaveRef = useRef(canSave);
  canSaveRef.current = canSave;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (autosaveTimerRef.current) {
        clearTimeout(autosaveTimerRef.current);
      }
    };
  }, []);

  const clearAutosaveTimer = useCallback(() => {
    if (autosaveTimerRef.current) {
      clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
  }, []);

  /** Marks the editor dirty in response to an actual user edit. */
  const markDirty = useCallback(() => {
    dirtyVersionRef.current += 1;
    setDirtyVersion(dirtyVersionRef.current);
    setSaveState("Unsaved changes");
    setSaveError(null);
  }, []);

  /** Syncs hook tracking refs when an existing item finishes loading or route resets to new. */
  const syncLoadedItem = useCallback(
    (item: ContentItem | null) => {
      clearAutosaveTimer();
      queuedSaveRef.current = null;
      if (item) {
        persistedIdRef.current = item.id;
        loadedIdRef.current = item.id;
        const resolvedStatus: EditorPublishStatus =
          item.status === "archived" ? "draft" : item.status;
        statusRef.current = resolvedStatus;
        publishedAtRef.current = item.published_at;
        setActiveId(item.id);
        setStatus(resolvedStatus);
      } else {
        persistedIdRef.current = null;
        loadedIdRef.current = null;
        statusRef.current = "draft";
        publishedAtRef.current = undefined;
        setActiveId(null);
        setStatus("draft");
      }
      dirtyVersionRef.current = 0;
      setDirtyVersion(0);
      setSaveState("Saved");
      setSaveError(null);
    },
    [clearAutosaveTimer]
  );

  const runSaveLoop = useCallback(
    async (initialStatus: EditorPublishStatus, initialIsManual: boolean) => {
      if (isSavingRef.current) {
        queuedSaveRef.current = { status: initialStatus, isManual: initialIsManual };
        return;
      }

      isSavingRef.current = true;
      let nextRequest: { status: EditorPublishStatus; isManual: boolean } | null = {
        status: initialStatus,
        isManual: initialIsManual,
      };

      try {
        while (nextRequest) {
          const { status: targetStatus, isManual } = nextRequest;
          nextRequest = null;

          if (!canSaveRef.current()) {
            if (isManual && mountedRef.current) {
              setSaveState("Save failed");
              setSaveError(missingRequiredMessage);
            }
            continue;
          }

          const saveStartVersion = dirtyVersionRef.current;
          if (mountedRef.current) {
            setSaveState("Saving...");
            setSaveError(null);
          }

          try {
            const payload = buildPayloadRef.current(
              targetStatus,
              persistedIdRef.current,
              publishedAtRef.current
            );

            const res = await fetch("/api/content", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            });

            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
              throw new Error(data.error || "Save failed");
            }

            const savedItem: ContentItem | undefined = data.item;
            const wasNew = !persistedIdRef.current && Boolean(savedItem?.id);

            if (savedItem?.id) {
              persistedIdRef.current = savedItem.id;
              loadedIdRef.current = savedItem.id;
              if (savedItem.published_at) {
                publishedAtRef.current = savedItem.published_at;
              }
              if (mountedRef.current) {
                setActiveId(savedItem.id);
              }
            }

            const committedStatus: EditorPublishStatus =
              savedItem?.status && savedItem.status !== "archived"
                ? (savedItem.status as EditorPublishStatus)
                : targetStatus;
            statusRef.current = committedStatus;

            if (mountedRef.current) {
              setStatus(committedStatus);
              if (dirtyVersionRef.current === saveStartVersion) {
                setSaveState("Saved");
              } else {
                setSaveState("Unsaved changes");
              }
            }

            if (wasNew && savedItem?.id) {
              router.replace(`${editorPath}?id=${savedItem.id}`);
            } else if (isManual) {
              router.refresh();
            }
          } catch (err: any) {
            if (mountedRef.current) {
              setSaveState("Save failed");
              setSaveError(err?.message || "Failed to save work. Please try again.");
            }
          }

          if (queuedSaveRef.current) {
            nextRequest = queuedSaveRef.current;
            queuedSaveRef.current = null;
          }
        }
      } finally {
        isSavingRef.current = false;
      }
    },
    [editorPath, missingRequiredMessage, router]
  );

  /** Manual save / publish handler: cancels pending autosave and saves immediately or queues behind active save. */
  const handleSave = useCallback(
    (publishStatus: EditorPublishStatus) => {
      clearAutosaveTimer();
      return runSaveLoop(publishStatus, true);
    },
    [clearAutosaveTimer, runSaveLoop]
  );

  /** Debounced autosave triggered ONLY after user edits (dirtyVersion > 0). */
  useEffect(() => {
    if (dirtyVersion === 0) return;
    if (!canSaveRef.current()) return;

    clearAutosaveTimer();
    autosaveTimerRef.current = setTimeout(() => {
      // Preserve current committed status (e.g. never downgrade published -> draft)
      runSaveLoop(statusRef.current, false);
    }, autosaveDelayMs);

    return () => clearAutosaveTimer();
  }, [dirtyVersion, autosaveDelayMs, clearAutosaveTimer, runSaveLoop]);

  return {
    activeId,
    status,
    saveState,
    saveError,
    loadedIdRef,
    markDirty,
    syncLoadedItem,
    handleSave,
    setSaveError,
  };
}
