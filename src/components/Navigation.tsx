"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandMark, Wordmark } from "./BrandMark";
import { KeyRound, Menu, X, Search } from "lucide-react";
import { SearchModal } from "./SearchModal";
import { BougainvilleaMoodSwitcher } from "./BougainvilleaMoodSwitcher";

export function Navigation() {
  const [isOpen, setIsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const pathname = usePathname();

  // Global keydown listeners for Escape and ⌘K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Close on route change
  useEffect(() => {
    setIsOpen(false);
  }, [pathname]);

  const navLinks = [
    { label: "Home", href: "/" },
    { label: "Poems", href: "/poems" },
    { label: "Stories", href: "/stories" },
    { label: "Essays", href: "/essays" },
    { label: "Audio", fullLabel: "Audio Stories", href: "/audio-stories" },
    { label: "Collections", href: "/collections" },
    { label: "About", fullLabel: "About Linda", href: "/about" },
    { label: "People", href: "/people" },
    { label: "Newsletter", href: "/newsletter" },
    { label: "Contact", href: "/contact" },
  ];

  return (
    <header className="sticky top-0 z-40 bg-[#F7F4EE]/95 backdrop-blur-md border-b border-[rgba(197,160,89,0.3)] transition-colors shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-3">
        {/* Brand Logo & Wordmark with Floral Blossom */}
        <Link
          href="/"
          className="flex items-center gap-2 sm:gap-3 group focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-coral rounded-lg p-1 min-w-0 flex-1 sm:flex-initial"
        >
          <div className="relative shrink-0">
            <BrandMark size={28} variant="dark" className="group-hover:scale-105 transition-transform sm:w-8 sm:h-8" />
            <span className="absolute -top-1 -right-1 text-[9px] sm:text-[10px] text-[#C85A46] animate-pulse">🌸</span>
          </div>
          <Wordmark size="md" className="min-w-0" />
        </Link>

        {/* Desktop Navigation (Available on xl screens and wider with zero wrapping) */}
        <nav className="hidden xl:flex items-center gap-1 2xl:gap-1.5 shrink-0" aria-label="Main Navigation">
          {navLinks.map((link) => {
            const isActive =
              pathname === link.href || (link.href !== "/" && pathname.startsWith(`${link.href}/`));
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`px-2 2xl:px-2.5 py-1.5 text-xs 2xl:text-sm font-sans font-medium rounded-md whitespace-nowrap transition-all ${
                  isActive
                    ? "text-brand-coral font-semibold bg-brand-cream/90"
                    : "text-brand-forest/90 hover:text-brand-forest hover:bg-brand-cream/50"
                }`}
              >
                {link.fullLabel ? (
                  <>
                    <span>{link.label}</span>
                    <span className="hidden 2xl:inline">{link.fullLabel.replace(link.label, "")}</span>
                  </>
                ) : (
                  link.label
                )}
              </Link>
            );
          })}

          {/* Universal Search Trigger Button */}
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="ml-1 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border border-[rgba(197,160,89,0.35)] bg-white/70 hover:bg-white text-xs font-sans text-[#182C25] hover:border-[#C5A059] transition cursor-pointer shadow-2xs shrink-0"
            title="Search poems, stories, and essays (⌘K)"
          >
            <Search className="w-3.5 h-3.5 text-[#C5A059]" />
            <span className="text-[11px] text-[#64746E]">Search</span>
            <kbd className="hidden 2xl:inline px-1 py-0.2 rounded bg-stone-100 text-[10px] font-mono text-[#64746E] border border-stone-200">⌘K</kbd>
          </button>

          {/* Bougainvillea Mood Color Switcher */}
          <BougainvilleaMoodSwitcher className="ml-0.5 shrink-0" />

          {/* Section 3: The Ink Room Door/Key Button */}
          <Link
            href="/ink-room/gate"
            className="ml-1.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-brand-gold/60 text-brand-forest text-xs font-sans font-semibold tracking-wider uppercase hover:bg-brand-forest hover:text-brand-cream hover:border-brand-forest transition-all shadow-xs shrink-0 whitespace-nowrap"
            title="Private Author Entrance"
          >
            <KeyRound className="w-3.5 h-3.5 text-brand-coral shrink-0" />
            <span>The Ink Room</span>
          </Link>
        </nav>

        {/* Mobile & Tablet Actions (Screens under xl) */}
        <div className="flex items-center xl:hidden gap-1.5 sm:gap-2 shrink-0">
          <div className="hidden sm:block">
            <BougainvilleaMoodSwitcher />
          </div>

          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="p-2 rounded-full border border-[rgba(197,160,89,0.35)] bg-white text-[#182C25] hover:bg-brand-cream transition cursor-pointer"
            title="Search (⌘K)"
            aria-label="Search literary archive"
          >
            <Search className="w-4 h-4 text-[#C5A059]" />
          </button>

          <Link
            href="/ink-room/gate"
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-brand-gold/50 text-brand-forest text-xs font-sans font-medium hover:bg-brand-forest hover:text-brand-cream transition-all"
            aria-label="The Ink Room Door"
          >
            <KeyRound className="w-3.5 h-3.5 text-brand-coral" />
            <span>Ink Room</span>
          </Link>

          <button
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            className="p-2 rounded-md text-brand-forest hover:bg-brand-cream focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-coral cursor-pointer"
            aria-label={isOpen ? "Close menu" : "Open menu"}
            aria-expanded={isOpen}
          >
            {isOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Accessible Mobile/Tablet Navigation Drawer */}
      {isOpen && (
        <div className="xl:hidden border-b border-brand-gold/20 bg-brand-parchment px-4 pt-3 pb-6 space-y-2 shadow-lg animate-in fade-in slide-in-from-top-4 duration-200">
          {/* Mobile Palette Mood Switcher inside Drawer */}
          <div className="sm:hidden flex items-center justify-between px-3 py-2 bg-brand-cream/80 rounded-xl border border-brand-gold/25 mb-3">
            <span className="text-xs font-sans font-medium text-brand-forest">Floral Palette</span>
            <BougainvilleaMoodSwitcher />
          </div>

          {navLinks.map((link) => {
            const isActive =
              pathname === link.href || (link.href !== "/" && pathname.startsWith(`${link.href}/`));
            return (
              <Link
                key={link.href}
                href={link.href}
                className={`block px-3 py-2.5 rounded-md text-base font-sans ${
                  isActive
                    ? "font-semibold text-brand-coral bg-brand-cream"
                    : "text-brand-forest hover:bg-brand-cream/60"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
          <div className="pt-4 mt-2 border-t border-brand-gold/20">
            <Link
              href="/ink-room/gate"
              className="flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-lg border border-brand-forest text-brand-forest font-sans text-sm font-semibold tracking-wide uppercase hover:bg-brand-forest hover:text-brand-cream transition-all"
            >
              <KeyRound className="w-4 h-4 text-brand-coral" />
              <span>Enter The Ink Room</span>
            </Link>
          </div>
        </div>
      )}

      {/* Global Universal Search Modal */}
      <SearchModal isOpen={searchOpen} onClose={() => setSearchOpen(false)} />
    </header>
  );
}
