"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ContentItem, Collection, ContentType, DramaBlock } from "@/lib/types";
import {
  BookOpen,
  Save,
  Eye,
  Trash2,
  ArrowLeft,
  Smartphone,
  Monitor,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Theater,
} from "lucide-react";
import { ImageUploadField } from "@/components/ImageUploadField";
import { DeleteActionButton } from "@/components/DeleteActionButton";
import { useInkRoomEditorSave } from "@/components/useInkRoomEditorSave";
import Link from "next/link";

const DEFAULT_DRAMA_BLOCKS: DramaBlock[] = [
  { type: "scene_heading", text: "SCENE I: THE WRITING ROOM — DUSK" },
  { type: "stage_direction", text: "Rain beats against the tall window." },
  { type: "character", text: "MARA" },
  { type: "dialogue", text: "You always leave the door ajar." },
];

function StoryEditorContent() {
  const searchParams = useSearchParams();
  const editId = searchParams.get("id");

  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [contentType, setContentType] = useState<ContentType>("short_drama");
  const [authorCredit, setAuthorCredit] = useState("Linda Emefa Daniels");
  const [rawContent, setRawContent] = useState("");
  const [structuredBlocks, setStructuredBlocks] = useState<DramaBlock[]>(DEFAULT_DRAMA_BLOCKS);
  const [readingTime, setReadingTime] = useState(3);
  const [tagsInput, setTagsInput] = useState("");
  const [collectionId, setCollectionId] = useState("");
  const [isFeatured, setIsFeatured] = useState(false);
  const [seoDescription, setSeoDescription] = useState("");
  const [coverImageUrl, setCoverImageUrl] = useState("");

  const [showPreview, setShowPreview] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "mobile">("desktop");
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const resetForm = useCallback(() => {
    setTitle("");
    setSubtitle("");
    setContentType("short_drama");
    setAuthorCredit("Linda Emefa Daniels");
    setRawContent("");
    setStructuredBlocks(DEFAULT_DRAMA_BLOCKS);
    setReadingTime(3);
    setTagsInput("");
    setCollectionId("");
    setIsFeatured(false);
    setSeoDescription("");
    setCoverImageUrl("");
    setLoadError(null);
  }, []);

  const {
    activeId,
    status,
    saveState,
    saveError,
    loadedIdRef,
    markDirty,
    syncLoadedItem,
    handleSave,
  } = useInkRoomEditorSave({
    editId,
    editorPath: "/ink-room/stories/editor",
    canSave: () => Boolean(title.trim()),
    missingRequiredMessage: "Please enter a title before saving.",
    buildPayload: (publishStatus, currentId, preservedPublishedAt) => {
      const excerpt =
        contentType === "short_drama"
          ? structuredBlocks
              .filter((b) => b.type === "dialogue" || b.type === "paragraph")
              .map((b) => b.text)
              .join(" ")
              .slice(0, 160)
          : rawContent.slice(0, 160);

      return {
        id: currentId || undefined,
        title: title.trim(),
        subtitle,
        content_type: contentType,
        raw_content: rawContent,
        structured_body: contentType === "short_drama" ? structuredBlocks : undefined,
        excerpt,
        author_credit: authorCredit,
        alignment: "left",
        reading_time_minutes: readingTime,
        tags: tagsInput.split(",").map((t) => t.trim()).filter(Boolean),
        collection_id: collectionId || "",
        cover_image_url: coverImageUrl || "",
        status: publishStatus,
        is_homepage_featured: isFeatured,
        seo_description: seoDescription || excerpt,
        published_at:
          publishStatus === "published"
            ? preservedPublishedAt || new Date().toISOString()
            : preservedPublishedAt,
      };
    },
  });

  useEffect(() => {
    let cancelled = false;
    fetch("/api/collections?all=true", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("Failed to load collections"))))
      .then((data) => {
        if (!cancelled) setCollections(data.collections || []);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!editId) {
      if (loadedIdRef.current !== null) {
        resetForm();
        syncLoadedItem(null);
      }
      return;
    }

    if (loadedIdRef.current === editId) {
      return;
    }

    let cancelled = false;
    setLoadError(null);

    fetch(`/api/content/${encodeURIComponent(editId)}`, { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.item) {
          throw new Error(data.error || "Unable to load work.");
        }
        return data.item as ContentItem;
      })
      .then((s) => {
        if (cancelled) return;
        setTitle(s.title);
        setSubtitle(s.subtitle || "");
        setContentType(s.content_type);
        setAuthorCredit(s.author_credit);
        setRawContent(s.raw_content || "");
        if (s.structured_body && s.structured_body.length > 0) {
          setStructuredBlocks(s.structured_body);
        } else {
          setStructuredBlocks(DEFAULT_DRAMA_BLOCKS);
        }
        setReadingTime(s.reading_time_minutes || 3);
        setTagsInput((s.tags || []).join(", "));
        setCollectionId(s.collection_id || "");
        setIsFeatured(s.is_homepage_featured);
        setSeoDescription(s.seo_description || "");
        setCoverImageUrl(s.cover_image_url || "");
        syncLoadedItem(s);
      })
      .catch((err: any) => {
        if (!cancelled) {
          setLoadError(err?.message || "Failed to load work.");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [editId, loadedIdRef, resetForm, syncLoadedItem]);

  // Add drama block
  const addBlock = (type: DramaBlock["type"]) => {
    setStructuredBlocks((prev) => [
      ...prev,
      {
        type,
        text: type === "character" ? "CHARACTER NAME" : type === "stage_direction" ? "Action / emotion" : "",
      },
    ]);
    markDirty();
  };

  const updateBlock = (index: number, text: string) => {
    setStructuredBlocks((prev) =>
      prev.map((block, i) => (i === index ? { ...block, text } : block))
    );
    markDirty();
  };

  const removeBlock = (index: number) => {
    setStructuredBlocks((prev) => prev.filter((_, i) => i !== index));
    markDirty();
  };

  return (
    <div className="space-y-6">
      {/* Top Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-brand-gold/30">
        <div className="flex items-center gap-3">
          <Link
            href="/ink-room/stories"
            className="p-2 rounded-lg border border-brand-gold/40 text-brand-forest hover:bg-brand-parchment transition-colors"
            aria-label="Back to Stories"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2xl font-bold text-brand-forest">
                {contentType === "short_drama" ? "Short Drama Studio" : "Story & Prose Editor"}
              </h1>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-sans uppercase font-bold ${
                  status === "published"
                    ? "bg-emerald-100 text-emerald-800"
                    : status === "scheduled"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-stone-200 text-stone-700"
                }`}
              >
                {status}
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs font-sans">
              <span
                className={`inline-flex items-center gap-1 font-semibold ${
                  saveState === "Saved"
                    ? "text-emerald-700"
                    : saveState === "Saving..."
                    ? "text-brand-gold"
                    : saveState === "Save failed"
                    ? "text-red-700"
                    : "text-brand-coral"
                }`}
              >
                {saveState === "Saving..." && <Loader2 className="w-3 h-3 animate-spin" />}
                {saveState === "Saved" && <CheckCircle2 className="w-3 h-3" />}
                {saveState === "Save failed" && <AlertCircle className="w-3 h-3" />}
                <span>{saveState}</span>
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPreview(!showPreview)}
            className={`px-3 py-2 rounded-xl text-xs font-sans font-semibold tracking-wider uppercase border transition-all flex items-center gap-1.5 cursor-pointer ${
              showPreview
                ? "bg-brand-forest text-brand-cream border-brand-forest"
                : "bg-brand-parchment text-brand-forest border-brand-gold/40 hover:bg-brand-cream"
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{showPreview ? "Hide Preview" : "Preview"}</span>
          </button>

          <button
            type="button"
            onClick={() => handleSave("draft")}
            className="px-3.5 py-2 rounded-xl border border-brand-forest/40 text-brand-forest hover:bg-brand-parchment text-xs font-sans font-semibold tracking-wider uppercase transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-brand-coral" />
            <span>Save Draft</span>
          </button>

          <button
            type="button"
            onClick={() => handleSave("published")}
            className="px-4 py-2 rounded-xl bg-brand-coral hover:bg-brand-coral/90 text-brand-cream text-xs font-sans font-semibold tracking-wider uppercase transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer"
          >
            <span>{status === "published" ? "Update Published" : "Publish Work"}</span>
          </button>

          {activeId && (
            <DeleteActionButton
              id={activeId}
              title={title || "Untitled Piece"}
              itemType={contentType === "short_drama" ? "drama" : "story"}
              variant="button"
              label="Delete"
              redirectAfterDelete="/ink-room/stories"
            />
          )}
        </div>
      </div>

      {(loadError || saveError) && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-sans flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
          <span>{loadError || saveError}</span>
        </div>
      )}

      {/* Editor Grid */}
      <div className={`grid grid-cols-1 ${showPreview ? "lg:grid-cols-2" : "lg:grid-cols-3"} gap-8`}>
        <div className={`${showPreview ? "lg:col-span-1" : "lg:col-span-2"} space-y-6`}>
          {/* Format selector */}
          <div className="bg-brand-parchment p-4 rounded-xl border border-brand-gold/30 flex items-center gap-4">
            <span className="text-xs font-sans font-semibold uppercase tracking-wider text-brand-forest">
              Work Form:
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setContentType("short_drama");
                  markDirty();
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-sans font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                  contentType === "short_drama"
                    ? "bg-brand-forest text-brand-cream"
                    : "bg-brand-cream text-brand-forest hover:bg-brand-parchment"
                }`}
              >
                <Theater className="w-3.5 h-3.5 text-brand-coral" />
                <span>Short Drama</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setContentType("story");
                  markDirty();
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-sans font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                  contentType === "story"
                    ? "bg-brand-forest text-brand-cream"
                    : "bg-brand-cream text-brand-forest hover:bg-brand-parchment"
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 text-brand-coral" />
                <span>Narrative Prose / Story</span>
              </button>
            </div>
          </div>

          {/* Titles */}
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-sans font-semibold uppercase tracking-wider text-brand-forest mb-1">
                Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  markDirty();
                }}
                placeholder="Title of story or drama..."
                className="w-full px-4 py-3 rounded-xl bg-brand-parchment text-brand-ink font-display text-2xl font-bold border border-brand-gold/40 focus:outline-none focus:ring-2 focus:ring-brand-coral"
              />
            </div>
            <div>
              <label className="block text-xs font-sans font-semibold uppercase tracking-wider text-brand-forest mb-1">
                Subtitle / Setting
              </label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => {
                  setSubtitle(e.target.value);
                  markDirty();
                }}
                placeholder="E.g., A chamber piece in one act · Dusk"
                className="w-full px-4 py-2.5 rounded-xl bg-brand-parchment text-brand-ink text-sm border border-brand-gold/40 focus:outline-none focus:ring-2 focus:ring-brand-coral"
              />
            </div>
          </div>

          {/* DEDICATED SHORT DRAMA BUILDER */}
          {contentType === "short_drama" ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-brand-gold/20">
                <span className="text-xs font-sans font-semibold uppercase tracking-wider text-brand-forest">
                  Drama Flow & Dialogue Blocks
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => addBlock("scene_heading")}
                    className="px-2.5 py-1 rounded bg-brand-forest text-brand-cream text-[10px] uppercase font-bold cursor-pointer"
                  >
                    + Scene
                  </button>
                  <button
                    type="button"
                    onClick={() => addBlock("character")}
                    className="px-2.5 py-1 rounded bg-brand-coral text-brand-cream text-[10px] uppercase font-bold cursor-pointer"
                  >
                    + Character
                  </button>
                  <button
                    type="button"
                    onClick={() => addBlock("stage_direction")}
                    className="px-2.5 py-1 rounded bg-brand-gold text-brand-forest text-[10px] uppercase font-bold cursor-pointer"
                  >
                    + Direction
                  </button>
                  <button
                    type="button"
                    onClick={() => addBlock("dialogue")}
                    className="px-2.5 py-1 rounded border border-brand-forest/30 text-brand-forest text-[10px] uppercase font-bold cursor-pointer"
                  >
                    + Dialogue
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {structuredBlocks.map((block, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-brand-parchment border border-brand-gold/30 flex items-start gap-3"
                  >
                    <span className="text-[10px] font-sans uppercase font-bold tracking-wider text-brand-coral w-24 shrink-0 pt-2">
                      {block.type.replace("_", " ")}:
                    </span>
                    <input
                      type="text"
                      value={block.text || ""}
                      onChange={(e) => updateBlock(idx, e.target.value)}
                      placeholder={`Enter ${block.type}...`}
                      className={`flex-1 px-3 py-1.5 rounded-lg bg-brand-cream text-brand-ink text-sm border border-brand-gold/30 focus:outline-none focus:ring-1 focus:ring-brand-coral ${
                        block.type === "character"
                          ? "font-bold text-brand-forest uppercase tracking-wider"
                          : block.type === "stage_direction"
                          ? "italic text-brand-forest/80"
                          : "font-reading"
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => removeBlock(idx)}
                      className="p-1.5 text-brand-forest/40 hover:text-brand-coral transition-colors cursor-pointer"
                      title="Remove block"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-sans font-semibold uppercase tracking-wider text-brand-forest mb-2">
                Narrative Prose Text
              </label>
              <textarea
                rows={16}
                value={rawContent}
                onChange={(e) => {
                  const val = e.target.value;
                  setRawContent(val);
                  const words = val.trim().split(/\s+/).filter(Boolean).length;
                  setReadingTime(Math.max(1, Math.ceil(words / 200)));
                  markDirty();
                }}
                placeholder="Write your long-form story or narrative prose here..."
                className="w-full p-6 rounded-2xl bg-brand-parchment text-brand-ink font-reading text-lg border-2 border-brand-gold/40 focus:outline-none focus:ring-2 focus:ring-brand-coral leading-relaxed"
              />
            </div>
          )}
        </div>

        {/* Right Settings Drawer (or Preview when active) */}
        {showPreview ? (
          <div className="lg:col-span-1 bg-brand-parchment p-6 rounded-2xl border-2 border-brand-gold/50 shadow-md">
            <div className="flex items-center justify-between pb-3 mb-4 border-b border-brand-gold/20">
              <span className="text-xs font-sans font-bold uppercase tracking-wider text-brand-forest flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-brand-coral" />
                <span>Live Reader Preview</span>
              </span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setPreviewDevice("desktop")}
                  className={`p-1.5 rounded cursor-pointer ${
                    previewDevice === "desktop" ? "bg-brand-forest text-brand-cream" : "text-brand-forest/60"
                  }`}
                  title="Desktop Preview"
                >
                  <Monitor className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice("mobile")}
                  className={`p-1.5 rounded cursor-pointer ${
                    previewDevice === "mobile" ? "bg-brand-forest text-brand-cream" : "text-brand-forest/60"
                  }`}
                  title="Mobile Viewport Preview"
                >
                  <Smartphone className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div
              className={`mx-auto bg-brand-cream rounded-xl p-6 border border-brand-gold/30 shadow-inner overflow-x-auto ${
                previewDevice === "mobile" ? "max-w-[340px]" : "w-full"
              }`}
            >
              <div className="text-center mb-6">
                <span className="text-[10px] font-sans font-semibold uppercase tracking-wider text-brand-coral">
                  {contentType === "short_drama" ? "Short Drama" : "Story"} · {readingTime} min read
                </span>
                <h3 className="font-display text-2xl font-bold text-brand-ink mt-1">
                  {title || "Untitled Piece"}
                </h3>
                {subtitle && (
                  <p className="font-reading italic text-xs text-brand-forest/70 mt-1">{subtitle}</p>
                )}
                <p className="font-sans text-[10px] text-brand-forest/60 uppercase tracking-widest mt-2">
                  By {authorCredit}
                </p>
              </div>

              {contentType === "short_drama" ? (
                <div className="space-y-3 font-reading text-sm text-brand-ink">
                  {structuredBlocks.map((block, idx) => {
                    if (block.type === "scene_heading") {
                      return (
                        <h4 key={idx} className="drama-scene-heading text-base text-brand-forest border-b border-brand-gold/20 pb-1">
                          {block.text}
                        </h4>
                      );
                    }
                    if (block.type === "character") {
                      return (
                        <div key={idx} className="drama-character text-xs text-brand-coral font-bold uppercase tracking-wider pt-2">
                          {block.text}
                        </div>
                      );
                    }
                    if (block.type === "stage_direction") {
                      return (
                        <p key={idx} className="drama-direction italic text-xs text-brand-forest/80">
                          ({block.text})
                        </p>
                      );
                    }
                    return (
                      <p key={idx} className="drama-dialogue pl-3 border-l-2 border-brand-gold/30">
                        {block.text}
                      </p>
                    );
                  })}
                </div>
              ) : (
                <div className="font-reading text-sm text-brand-ink leading-relaxed space-y-3 whitespace-pre-line">
                  {rawContent || "Narrative prose will render here..."}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="bg-brand-parchment p-6 rounded-2xl border border-brand-gold/30">
              <ImageUploadField
                value={coverImageUrl}
                onChange={(url) => {
                  setCoverImageUrl(url);
                  markDirty();
                }}
                label="Representative Artwork"
                helperText="Upload or select artwork for this story or drama"
              />
            </div>

            <div className="bg-brand-parchment p-6 rounded-2xl border border-brand-gold/30 space-y-4">
              <label className="block text-xs font-sans font-semibold uppercase tracking-wider text-brand-forest">
                Collection Assignment
              </label>
              <select
                value={collectionId}
                onChange={(e) => {
                  setCollectionId(e.target.value);
                  markDirty();
                }}
                className="w-full px-3 py-2.5 rounded-xl bg-brand-cream text-brand-ink text-xs border border-brand-gold/40 focus:outline-none focus:ring-2 focus:ring-brand-coral"
              >
                <option value="">(Uncollected)</option>
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="bg-brand-parchment p-6 rounded-2xl border border-brand-gold/30 space-y-3">
              <label className="block text-xs font-sans font-semibold uppercase tracking-wider text-brand-forest">
                Author Credit
              </label>
              <input
                type="text"
                value={authorCredit}
                onChange={(e) => {
                  setAuthorCredit(e.target.value);
                  markDirty();
                }}
                className="w-full px-3 py-2.5 rounded-xl bg-brand-cream text-brand-ink text-xs border border-brand-gold/40"
              />
            </div>

            <div className="bg-brand-parchment p-6 rounded-2xl border border-brand-gold/30 space-y-3">
              <label className="block text-xs font-sans font-semibold uppercase tracking-wider text-brand-forest">
                Themes / Tags (Comma separated)
              </label>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => {
                  setTagsInput(e.target.value);
                  markDirty();
                }}
                placeholder="Drama, Family, Endurance"
                className="w-full px-3 py-2 rounded-xl bg-brand-cream text-brand-ink text-xs border border-brand-gold/40"
              />
            </div>

            <div className="bg-brand-parchment p-6 rounded-2xl border border-brand-gold/30 flex items-center justify-between">
              <div>
                <span className="block text-xs font-sans font-semibold uppercase tracking-wider text-brand-forest">
                  Homepage Feature
                </span>
                <span className="text-[11px] font-sans text-brand-forest/60">
                  Lead story highlight
                </span>
              </div>
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => {
                  setIsFeatured(e.target.checked);
                  markDirty();
                }}
                className="w-5 h-5 accent-brand-coral rounded cursor-pointer"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function StoryEditorPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center font-sans text-sm">Loading Story Studio...</div>}>
      <StoryEditorContent />
    </Suspense>
  );
}
