"use client";

import React, { useState } from "react";
import { Share2, Check } from "lucide-react";

function resolveShareContentType(path: string): string {
  if (path.startsWith("/poems/")) return "poem";
  if (path.startsWith("/stories/")) return "story";
  if (path.startsWith("/essays/")) return "essay";
  if (path.startsWith("/audio-stories/")) return "audio_story";
  if (path.startsWith("/collections/")) return "collection";
  return "page";
}

export function ShareControls({ title, text, url }: { title: string; text?: string; url?: string }) {
  const [copied, setCopied] = useState(false);

  const reportShare = (targetPath: string) => {
    fetch("/api/analytics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        path: targetPath,
        contentType: resolveShareContentType(targetPath),
        eventType: "share",
      }),
    }).catch(() => {});
  };

  const handleShare = async () => {
    const shareUrl = url || (typeof window !== "undefined" ? window.location.href : "");
    let targetPath = typeof window !== "undefined" ? window.location.pathname : "/";
    try {
      if (shareUrl && typeof window !== "undefined") {
        targetPath = new URL(shareUrl, window.location.origin).pathname;
      }
    } catch {
      // Keep current pathname fallback
    }

    // Native Web Share API if supported
    if (typeof navigator !== "undefined" && typeof (navigator as any).share === "function") {
      try {
        await (navigator as any).share({
          title,
          text: text || "Read this on House of Wild Ink by Linda Emefa Daniels",
          url: shareUrl,
        });
        reportShare(targetPath);
        return;
      } catch (err: any) {
        if (err?.name === "AbortError") {
          return;
        }
        // Fallback to clipboard below on non-cancel errors
      }
    }

    // Fallback: Copy link to clipboard
    let copySucceeded = false;
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(shareUrl);
        copySucceeded = true;
      } catch {
        copySucceeded = false;
      }
    }

    if (!copySucceeded && typeof document !== "undefined") {
      try {
        const textarea = document.createElement("textarea");
        textarea.value = shareUrl;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        copySucceeded = document.execCommand("copy");
        document.body.removeChild(textarea);
      } catch {
        copySucceeded = false;
      }
    }

    if (copySucceeded) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
      reportShare(targetPath);
    }
  };

  return (
    <div className="inline-flex items-center">
      <button
        type="button"
        onClick={handleShare}
        className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-brand-gold/40 text-brand-forest hover:bg-brand-cream text-xs font-sans font-medium transition-all shadow-2xs cursor-pointer"
        aria-label={copied ? "Link copied to clipboard" : "Share this work"}
      >
        {copied ? (
          <>
            <Check className="w-3.5 h-3.5 text-brand-coral" />
            <span className="text-brand-coral font-semibold">Link Copied!</span>
          </>
        ) : (
          <>
            <Share2 className="w-3.5 h-3.5 text-brand-coral" />
            <span>Share</span>
          </>
        )}
      </button>
    </div>
  );
}
