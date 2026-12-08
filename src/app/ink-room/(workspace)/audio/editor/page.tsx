"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ContentItem, Collection } from "@/lib/types";
import { ImageUploadField } from "@/components/ImageUploadField";
import { DeleteActionButton } from "@/components/DeleteActionButton";
import { useInkRoomEditorSave } from "@/components/useInkRoomEditorSave";
import {
  Headphones,
  Save,
  Play,
  Clock,
  ArrowLeft,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from "lucide-react";
import Link from "next/link";

function AudioStoryEditorContent() {
  const searchParams = useSearchParams();
  const editId = searchParams.get("id");

  // State
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [briefSynopsis, setBriefSynopsis] = useState("");
  const [rawContent, setRawContent] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [audioDuration, setAudioDuration] = useState("8:45 min");
  const [narratorCredit, setNarratorCredit] = useState("Linda Emefa Daniels");
  const [authorCredit, setAuthorCredit] = useState("Linda Emefa Daniels");
  const [coverImageUrl, setCoverImageUrl] = useState("");
  const [collectionId, setCollectionId] = useState("");
  const [isFeatured, setIsFeatured] = useState(false);
  const [tagsInput, setTagsInput] = useState("Audio Story, Spoken Word");
  const [authorNote, setAuthorNote] = useState("");

  const [collections, setCollections] = useState<Collection[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const resetForm = useCallback(() => {
    setTitle("");
    setSubtitle("");
    setBriefSynopsis("");
    setRawContent("");
    setYoutubeUrl("");
    setAudioDuration("8:45 min");
    setNarratorCredit("Linda Emefa Daniels");
    setAuthorCredit("Linda Emefa Daniels");
    setCoverImageUrl("");
    setCollectionId("");
    setIsFeatured(false);
    setTagsInput("Audio Story, Spoken Word");
    setAuthorNote("");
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
    editorPath: "/ink-room/audio/editor",
    canSave: () => Boolean(title.trim()),
    missingRequiredMessage: "Please enter an audio story title before saving.",
    buildPayload: (publishStatus, currentId, preservedPublishedAt) => ({
      id: currentId || undefined,
      title: title.trim(),
      subtitle,
      content_type: "audio_story",
      raw_content: rawContent || briefSynopsis,
      excerpt: briefSynopsis || rawContent.slice(0, 160),
      youtube_url: youtubeUrl,
      audio_duration: audioDuration,
      narrator_credit: narratorCredit,
      author_credit: authorCredit,
      cover_image_url: coverImageUrl || "",
      collection_id: collectionId || "",
      alignment: "left",
      reading_time_minutes: 3,
      tags: tagsInput.split(",").map((t) => t.trim()).filter(Boolean),
      author_note: authorNote || "",
      status: publishStatus,
      is_homepage_featured: isFeatured,
      seo_description: briefSynopsis || `An audio story by ${authorCredit}`,
      published_at:
        publishStatus === "published"
          ? preservedPublishedAt || new Date().toISOString()
          : preservedPublishedAt,
    }),
  });

  // Load collections once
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

  // Load existing audio piece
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
          throw new Error(data.error || "Unable to load audio story.");
        }
        return data.item as ContentItem;
      })
      .then((a) => {
        if (cancelled) return;
        setTitle(a.title);
        setSubtitle(a.subtitle || "");
        setBriefSynopsis(a.excerpt || "");
        setRawContent(a.raw_content || "");
        setYoutubeUrl(a.youtube_url || "");
        setAudioDuration(a.audio_duration || "8:45 min");
        setNarratorCredit(a.narrator_credit || "Linda Emefa Daniels");
        setAuthorCredit(a.author_credit || "Linda Emefa Daniels");
        setCoverImageUrl(a.cover_image_url || "");
        setCollectionId(a.collection_id || "");
        setIsFeatured(a.is_homepage_featured);
        setTagsInput((a.tags || []).join(", "));
        setAuthorNote(a.author_note || "");
        syncLoadedItem(a);
      })
      .catch((err: any) => {
        if (!cancelled) {
          setLoadError(err?.message || "Failed to load audio story.");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [editId, loadedIdRef, resetForm, syncLoadedItem]);

  return (
    <div className="space-y-6">
      {/* Top Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-brand-gold/30">
        <div className="flex items-center gap-3">
          <Link
            href="/ink-room/audio"
            className="p-2 rounded-xl bg-brand-cream hover:bg-brand-parchment text-brand-forest border border-brand-gold/30 transition-colors"
            title="Back to Audio Stories"
            aria-label="Back to Audio Stories"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <Headphones className="w-4 h-4 text-brand-coral" />
              <h1 className="font-display font-bold text-xl text-brand-forest">
                {activeId ? "Edit Audio Story" : "New Audio Story"}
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
            <span className="text-[11px] font-sans text-brand-forest/60">
              {saveState === "Saved" && (
                <span className="text-emerald-700 flex items-center gap-1 font-semibold">
                  <CheckCircle2 className="w-3 h-3" /> Saved to archive
                </span>
              )}
              {saveState === "Saving..." && (
                <span className="text-brand-coral flex items-center gap-1 font-semibold">
                  <Loader2 className="w-3 h-3 animate-spin" /> Saving...
                </span>
              )}
              {saveState === "Unsaved changes" && (
                <span className="text-amber-700 font-semibold">• Unsaved changes</span>
              )}
              {saveState === "Save failed" && (
                <span className="text-red-700 flex items-center gap-1 font-semibold">
                  <AlertCircle className="w-3 h-3" /> Save failed
                </span>
              )}
            </span>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => handleSave("draft")}
            className="px-4 py-2 rounded-full border border-brand-forest/30 text-brand-forest hover:bg-brand-parchment text-xs font-semibold uppercase tracking-wider cursor-pointer"
          >
            Save Draft
          </button>
          <button
            type="button"
            onClick={() => handleSave("published")}
            className="px-5 py-2 rounded-full bg-brand-coral hover:bg-brand-coral/90 text-brand-cream text-xs font-semibold uppercase tracking-wider shadow-sm flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{status === "published" ? "Update Published" : "Publish Audio Story"}</span>
          </button>

          {activeId && (
            <DeleteActionButton
              id={activeId}
              title={title || "Untitled Audio Piece"}
              itemType="audio story"
              variant="button"
              label="Delete"
              redirectAfterDelete="/ink-room/audio"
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
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Form Fields */}
        <div className="lg:col-span-2 space-y-6">
          {/* Title & Subtitle */}
          <div className="bg-brand-parchment p-6 rounded-2xl border border-brand-gold/30 space-y-4">
            <div>
              <label className="block text-xs font-sans font-semibold uppercase tracking-wider text-brand-forest mb-1">
                Audio Story Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  markDirty();
                }}
                placeholder="e.g. The First Garden"
                className="w-full px-4 py-2.5 rounded-xl bg-brand-cream text-brand-ink font-display text-2xl font-bold border border-brand-gold/40 focus:ring-2 focus:ring-brand-coral focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-sans font-semibold uppercase tracking-wider text-brand-forest mb-1">
                Subtitle / Poetic Catchline
              </label>
              <input
                type="text"
                value={subtitle}
                onChange={(e) => {
                  setSubtitle(e.target.value);
                  markDirty();
                }}
                placeholder="e.g. An audio reflection on remembrance and quiet faith"
                className="w-full px-4 py-2 rounded-xl bg-brand-cream text-brand-ink font-reading italic text-base border border-brand-gold/40 focus:ring-2 focus:ring-brand-coral focus:outline-none"
              />
            </div>
          </div>

          {/* YouTube Link Integration */}
          <div className="bg-brand-parchment p-6 rounded-2xl border-2 border-brand-gold/40 space-y-3">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-sans font-bold uppercase tracking-wider text-brand-forest flex items-center gap-1.5">
                <Play className="w-4 h-4 fill-brand-coral text-brand-coral" />
                <span>YouTube Audio Link</span>
              </label>
              <span className="text-[11px] text-brand-coral font-serif">Direct listener trigger</span>
            </div>
            <input
              type="url"
              value={youtubeUrl}
              onChange={(e) => {
                setYoutubeUrl(e.target.value);
                markDirty();
              }}
              placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
              className="w-full px-4 py-2.5 rounded-xl bg-brand-cream text-brand-ink text-sm border border-brand-gold/40 focus:ring-2 focus:ring-brand-coral focus:outline-none font-mono"
            />
            <p className="text-xs text-brand-forest/70">
              When readers click &ldquo;Listen on YouTube&rdquo;, this exact link opens in a secure new tab.
            </p>
          </div>

          {/* Brief Description & Synopsis */}
          <div className="bg-brand-parchment p-6 rounded-2xl border border-brand-gold/30 space-y-2">
            <label className="block text-xs font-sans font-semibold uppercase tracking-wider text-brand-forest">
              Brief Description & Synopsis
            </label>
            <textarea
              rows={3}
              value={briefSynopsis}
              onChange={(e) => {
                setBriefSynopsis(e.target.value);
                markDirty();
              }}
              placeholder="A brief editorial teaser explaining what this audio reading covers..."
              className="w-full p-4 rounded-xl bg-brand-cream text-brand-ink font-reading text-base border border-brand-gold/40 focus:ring-2 focus:ring-brand-coral focus:outline-none"
            />
          </div>

          {/* Companion Text & Transcript */}
          <div className="bg-brand-parchment p-6 rounded-2xl border border-brand-gold/30 space-y-2">
            <label className="block text-xs font-sans font-semibold uppercase tracking-wider text-brand-forest">
              Companion Written Notes / Transcript
            </label>
            <textarea
              rows={8}
              value={rawContent}
              onChange={(e) => {
                setRawContent(e.target.value);
                markDirty();
              }}
              placeholder="Companion writing, poetic transcript, or author's reflection accompanying the audio piece..."
              className="w-full p-4 rounded-xl bg-brand-cream text-brand-ink font-reading text-lg border border-brand-gold/40 focus:ring-2 focus:ring-brand-coral focus:outline-none leading-relaxed"
            />
          </div>

          {/* Author's Note */}
          <div className="bg-brand-parchment p-6 rounded-2xl border border-brand-gold/30 space-y-2">
            <label className="block text-xs font-sans font-semibold uppercase tracking-wider text-brand-forest">
              Author’s Note
            </label>
            <input
              type="text"
              value={authorNote}
              onChange={(e) => {
                setAuthorNote(e.target.value);
                markDirty();
              }}
              placeholder="Optional recording or companion note..."
              className="w-full px-4 py-2 rounded-xl bg-brand-cream text-brand-ink text-sm border border-brand-gold/40 focus:ring-2 focus:ring-brand-coral focus:outline-none"
            />
          </div>
        </div>

        {/* Right Column: Metadata & Artwork */}
        <div className="space-y-6">
          {/* Representative Artwork In-Editor Upload */}
          <div className="bg-brand-parchment p-6 rounded-2xl border border-brand-gold/30">
            <ImageUploadField
              value={coverImageUrl}
              onChange={(url) => {
                setCoverImageUrl(url);
                markDirty();
              }}
              label="Representative Artwork"
              helperText="Upload or choose a picture that represents this audio story"
            />
          </div>

          {/* Audio Duration & Narrator */}
          <div className="bg-brand-parchment p-6 rounded-2xl border border-brand-gold/30 space-y-4">
            <div>
              <label className="block text-xs font-sans font-semibold uppercase tracking-wider text-brand-forest mb-1">
                Audio Duration
              </label>
              <div className="relative">
                <Clock className="w-4 h-4 text-brand-coral absolute left-3 top-3 pointer-events-none" />
                <input
                  type="text"
                  value={audioDuration}
                  onChange={(e) => {
                    setAudioDuration(e.target.value);
                    markDirty();
                  }}
                  placeholder="e.g. 8:45 min or 12:30 min"
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-brand-cream text-brand-ink text-xs border border-brand-gold/40 focus:ring-2 focus:ring-brand-coral focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-sans font-semibold uppercase tracking-wider text-brand-forest mb-1">
                Narrator Credit
              </label>
              <input
                type="text"
                value={narratorCredit}
                onChange={(e) => {
                  setNarratorCredit(e.target.value);
                  markDirty();
                }}
                placeholder="Linda Emefa Daniels"
                className="w-full px-3 py-2 rounded-xl bg-brand-cream text-brand-ink text-xs border border-brand-gold/40 focus:ring-2 focus:ring-brand-coral focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-sans font-semibold uppercase tracking-wider text-brand-forest mb-1">
                Author Attribution
              </label>
              <input
                type="text"
                value={authorCredit}
                onChange={(e) => {
                  setAuthorCredit(e.target.value);
                  markDirty();
                }}
                placeholder="Linda Emefa Daniels"
                className="w-full px-3 py-2 rounded-xl bg-brand-cream text-brand-ink text-xs border border-brand-gold/40 focus:ring-2 focus:ring-brand-coral focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-sans font-semibold uppercase tracking-wider text-brand-forest mb-1">
                Tags / Themes
              </label>
              <input
                type="text"
                value={tagsInput}
                onChange={(e) => {
                  setTagsInput(e.target.value);
                  markDirty();
                }}
                placeholder="Audio Story, Spoken Word"
                className="w-full px-3 py-2 rounded-xl bg-brand-cream text-brand-ink text-xs border border-brand-gold/40 focus:ring-2 focus:ring-brand-coral focus:outline-none"
              />
            </div>
          </div>

          {/* Collection & Homepage Feature */}
          <div className="bg-brand-parchment p-6 rounded-2xl border border-brand-gold/30 space-y-4">
            <div>
              <label className="block text-xs font-sans font-semibold uppercase tracking-wider text-brand-forest mb-1">
                Collection
              </label>
              <select
                value={collectionId}
                onChange={(e) => {
                  setCollectionId(e.target.value);
                  markDirty();
                }}
                className="w-full px-3 py-2.5 rounded-xl bg-brand-cream text-brand-ink text-xs border border-brand-gold/40"
              >
                <option value="">(Uncollected)</option>
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-brand-gold/20">
              <div>
                <span className="block text-xs font-sans font-semibold uppercase tracking-wider text-brand-forest">
                  Feature on Homepage
                </span>
                <span className="text-[10px] text-brand-forest/60">
                  Highlight in the homepage Audio Stories grid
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
        </div>
      </div>
    </div>
  );
}

export default function AudioStoryEditorPage() {
  return (
    <Suspense
      fallback={
        <div className="p-12 text-center text-brand-forest/60">
          <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2 text-brand-coral" />
          <p className="font-sans text-xs">Opening Audio Studio...</p>
        </div>
      }
    >
      <AudioStoryEditorContent />
    </Suspense>
  );
}
