import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {
  ContentItem,
  Collection,
  PersonProfile,
  MediaAsset,
  Revision,
  DailyAnalytics,
  SearchQueryLog,
  InteractionEventLog,
  AnalyticsSummary,
  NewsletterSubscriber,
  ContactMessage,
  SiteSettings,
  UserAccount,
} from "./types";
import { hashAccessKey } from "./security";

interface DatabaseSchema {
  content: ContentItem[];
  collections: Collection[];
  people: PersonProfile[];
  media: MediaAsset[];
  revisions: Revision[];
  analytics: DailyAnalytics[];
  search_queries: SearchQueryLog[];
  interaction_events: InteractionEventLog[];
  subscribers: NewsletterSubscriber[];
  messages: ContactMessage[];
  users: UserAccount[];
  settings: SiteSettings;
  activeSessions: { token: string; email: string; role: string; expiresAt: number }[];
}

const IS_VERCEL = process.env.VERCEL === "1" || !!process.env.AWS_LAMBDA_FUNCTION_NAME;
const BUNDLED_DB_FILE = path.join(process.cwd(), "data", "house_of_wild.json");
const DATA_DIR = IS_VERCEL ? path.join("/tmp", "house_of_wild_data") : path.join(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "house_of_wild.json");

// Helper for Vercel KV / Upstash Redis persistence
function getCloudKVConfig(): { url: string; token: string; provider: "upstash_redis" | "vercel_kv" } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;
  return {
    url: url.replace(/\/+$/, ""),
    token,
    provider: process.env.UPSTASH_REDIS_REST_URL ? "upstash_redis" : "vercel_kv",
  };
}

async function syncToCloudKV(key: string, value: any): Promise<boolean> {
  const config = getCloudKVConfig();
  if (!config) return false;
  try {
    const rawVal = typeof value === "string" ? value : JSON.stringify(value);
    const res = await fetch(config.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(["SET", key, rawVal]),
      cache: "no-store",
    });
    if (!res.ok) {
      console.warn(`Cloud KV sync error for [${key}]: ${res.status} ${res.statusText}`);
      return false;
    }
    const json = await res.json();
    if (json.error) {
      console.warn(`Cloud KV sync rejected for [${key}]:`, json.error);
      return false;
    }
    return true;
  } catch (e) {
    console.warn(`Cloud KV sync exception for [${key}]:`, e);
    return false;
  }
}

async function fetchFromCloudKV<T>(key: string): Promise<{ ok: boolean; value: T | null }> {
  const config = getCloudKVConfig();
  if (!config) return { ok: false, value: null };
  try {
    const res = await fetch(config.url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(["GET", key]),
      cache: "no-store",
    });
    if (!res.ok) return { ok: false, value: null };
    const json = await res.json();
    if (json && json.error) return { ok: false, value: null };
    if (json && json.result !== undefined && json.result !== null) {
      if (typeof json.result === "string") {
        try {
          return { ok: true, value: JSON.parse(json.result) as T };
        } catch {
          return { ok: true, value: json.result as unknown as T };
        }
      }
      return { ok: true, value: json.result as T };
    }
    return { ok: true, value: null };
  } catch (e) {
    console.warn(`Cloud KV read exception for [${key}]:`, e);
    return { ok: false, value: null };
  }
}

// Initial Linda Emefa Daniels verified data
function getInitialSeed(): DatabaseSchema {
  const { hash, salt } = hashAccessKey("WildInk2026!AuthorVault");

  const stonesPoemId = "poem-stones-verified";
  const stonesPoem: ContentItem = {
    id: stonesPoemId,
    slug: "stones",
    title: "Stones",
    content_type: "poem",
    raw_content: `Diamond, Blue Sapphire, Ruby, Emerald;
The four most precious stones :
Peridot, Turquoise, Moonstone, Garnet;
Following close behind we are:
Flint, Limestone, Dacite, Gneiss;
What shall we say of ourselves?
Stones we all are, like humans different but alike`,
    excerpt: "Diamond, Blue Sapphire, Ruby, Emerald; The four most precious stones : Peridot, Turquoise, Moonstone, Garnet...",
    author_credit: "L.E. Daniels | DEFFA",
    alignment: "left",
    reading_time_minutes: 1,
    tags: ["Reflection", "Humanity", "Identity", "Precious"],
    status: "published",
    published_at: new Date().toISOString(),
    is_homepage_featured: true,
    seo_title: "Stones — Poem by L.E. Daniels | DEFFA",
    seo_description: "Stones we all are, like humans different but alike. A poem by L.E. Daniels | DEFFA from House of Wild Ink.",
    version: 1,
    updated_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
  };

  const sampleDrama: ContentItem = {
    id: "drama-threshold-draft",
    slug: "at-the-threshold",
    title: "At the Threshold",
    subtitle: "A short drama in one room",
    content_type: "short_drama",
    raw_content: `SCENE I: THE WRITING ROOM — DUSK

(A tall arched window reveals rain falling softly against old brick. A desk of dark cedar holds an inkwell and loose parchment.)

MARA
(Standing by the window, without turning)
You always leave the door ajar. As if a sentence might escape.

KAI
(Seated at the desk, dipping a nib into dark ink)
Sentences do escape, Mara. Especially the ones we never meant to say aloud.

MARA
(Turning slowly)
And what will you do when this one finds its reader?

KAI
Listen for the echo.`,
    structured_body: [
      { type: "scene_heading", text: "SCENE I: THE WRITING ROOM — DUSK" },
      { type: "stage_direction", text: "A tall arched window reveals rain falling softly against old brick. A desk of dark cedar holds an inkwell and loose parchment." },
      { type: "character", text: "MARA" },
      { type: "stage_direction", text: "Standing by the window, without turning" },
      { type: "dialogue", text: "You always leave the door ajar. As if a sentence might escape." },
      { type: "character", text: "KAI" },
      { type: "stage_direction", text: "Seated at the desk, dipping a nib into dark ink" },
      { type: "dialogue", text: "Sentences do escape, Mara. Especially the ones we never meant to say aloud." },
      { type: "character", text: "MARA" },
      { type: "stage_direction", text: "Turning slowly" },
      { type: "dialogue", text: "And what will you do when this one finds its reader?" },
      { type: "character", text: "KAI" },
      { type: "dialogue", text: "Listen for the echo." },
    ],
    excerpt: "You always leave the door ajar. As if a sentence might escape. Sentences do escape, Mara...",
    author_credit: "Linda Emefa Daniels",
    alignment: "left",
    reading_time_minutes: 2,
    tags: ["Drama", "Dialogue", "The Threshold"],
    status: "published",
    published_at: new Date().toISOString(),
    is_homepage_featured: true,
    seo_title: "At the Threshold — Short Drama by Linda Emefa Daniels",
    seo_description: "A short drama in one room exploring the unspoken words that shape our lives.",
    version: 1,
    updated_at: new Date().toISOString(),
    created_at: new Date().toISOString(),
  };

  const lindaProfile: PersonProfile = {
    id: "profile-linda-daniels",
    slug: "linda-emefa-daniels",
    display_name: "Linda Emefa Daniels",
    short_bio: "Writer and creator of House of Wild Ink. L.E. Daniels | DEFFA.",
    full_bio: `I write from experiences, observations, my faith, what I hope for and the quiet and loud conversations of life. But somewhere between my story and yours, I find that emotions meet. So when I put pen to paper, I may begin with my story, but sometimes, you find yours in it too. That is why I don’t only write my stories. I write our stories. 🌸 — L.E. Daniels | DEFFA.`,
    roles: ["Author", "Founder"],
    links: {},
    selected_work_ids: [stonesPoemId, "drama-threshold-draft"],
    is_public: true,
    sort_order: 1,
    status: "published",
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const initialCollection: Collection = {
    id: "coll-earth-and-ink",
    slug: "earth-and-ink",
    title: "Earth and Ink",
    subtitle: "Reflections on humanity and quiet endurance",
    description: "A selection of poems and dramatic reflections examining the stones we gather and the thresholds we cross.",
    curator_note: "Curated for the inaugural opening of House of Wild Ink.",
    is_featured: true,
    is_public: true,
    status: "published",
    published_at: new Date().toISOString(),
    sort_order: 1,
    item_ids: [stonesPoemId, "drama-threshold-draft"],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const initialSettings: SiteSettings = {
    featured_poem_id: stonesPoemId,
    featured_story_id: "drama-threshold-draft",
    featured_audio_id: "audio-first-garden",
    featured_essay_id: "essay-stories-refuse-to-stay-quiet",
    about_linda_portrait_id: "media-linda-portrait",
    press_photo_url: "/images/linda-emefa-daniels.jpg",
    notebook_quotes: [
      {
        id: "quote-1",
        quote: "Somewhere between my story and yours, I find that emotions meet. That is why I don’t only write my stories. I write our stories.",
        source: "L.E. Daniels | DEFFA",
        note: "From the Author’s Notebook",
      },
      {
        id: "quote-2",
        quote: "Stones we all are, like humans different but alike.",
        source: "Stones",
        note: "Poetic reflection",
      },
      {
        id: "quote-3",
        quote: "A home for stories that refuse to stay quiet.",
        source: "House of Wild Ink",
        note: "Foundational Brand Thesis",
      },
    ],
    about_linda_statement: `I write from experiences, observations, my faith, what I hope for and the quiet and loud conversations of life. But somewhere between my story and yours, I find that emotions meet. So when I put pen to paper, I may begin with my story, but sometimes, you find yours in it too. That is why I don’t only write my stories. I write our stories. 🌸 — L.E. Daniels | DEFFA.`,
    about_linda_short_bio: `Writer and creator of House of Wild Ink. Author under Linda Emefa Daniels and L.E. Daniels | DEFFA.`,
    owner_access_key_hash: hash,
    owner_access_key_salt: salt,
    last_key_rotation: new Date().toISOString(),
  };

  const initialUsers: UserAccount[] = [
    {
      id: "user-owner-linda",
      email: "lindaemefadaniels@gmail.com",
      name: "Linda Emefa Daniels",
      role: "Owner",
      is_active: true,
      created_at: new Date().toISOString(),
    },
  ];

  return {
    content: [stonesPoem, sampleDrama],
    collections: [initialCollection],
    people: [lindaProfile],
    media: [],
    revisions: [],
    analytics: [],
    search_queries: [],
    interaction_events: [],
    subscribers: [],
    messages: [],
    users: initialUsers,
    settings: initialSettings,
    activeSessions: [],
  };
}

class Database {
  private data: DatabaseSchema;
  private isHydrated = false;
  private lastHydrationTime = 0;
  private hydrationPromise: Promise<boolean> | null = null;
  private mutationQueue: Promise<unknown> = Promise.resolve();
  private suppressBackgroundPersist = false;
  private dirtyDuringAsyncMutation = false;

  constructor() {
    this.data = this.load();
  }

  private withMutationLock<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.mutationQueue.then(fn, fn);
    this.mutationQueue = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  private async runAsyncMutation<T>(fn: () => T): Promise<T> {
    return this.withMutationLock(async () => {
      await this.ensureHydrated(true);
      this.suppressBackgroundPersist = true;
      this.dirtyDuringAsyncMutation = false;
      let result: T;
      try {
        result = fn();
      } finally {
        this.suppressBackgroundPersist = false;
      }
      if (this.dirtyDuringAsyncMutation) {
        this.dirtyDuringAsyncMutation = false;
        await this.persistAsync();
      }
      return result;
    });
  }

  private load(): DatabaseSchema {
    let existingNonEmptyFile = false;
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (IS_VERCEL && !fs.existsSync(DB_FILE) && fs.existsSync(BUNDLED_DB_FILE)) {
        try {
          fs.copyFileSync(BUNDLED_DB_FILE, DB_FILE);
        } catch (e) {
          console.warn("Could not copy bundled DB to /tmp:", e);
        }
      }
      if (fs.existsSync(DB_FILE)) {
        const raw = fs.readFileSync(DB_FILE, "utf-8");
        if (raw.trim().length > 0) {
          existingNonEmptyFile = true;
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === "object") {
            return this.ensureDefaults(parsed);
          }
        }
      }
    } catch (e) {
      console.error("Failed to load db:", e);
      if (this.data) {
        return this.data;
      }
    }
    const initial = getInitialSeed();
    if (!existingNonEmptyFile) {
      this.saveDirect(initial);
    }
    return this.ensureDefaults(initial);
  }

  private ensureDefaults(data: DatabaseSchema): DatabaseSchema {
    let changed = false;
    const seed = getInitialSeed();

    if (!Array.isArray(data.content)) {
      data.content = seed.content;
      changed = true;
    }
    if (!Array.isArray(data.collections)) {
      data.collections = seed.collections;
      changed = true;
    }
    if (!Array.isArray(data.people)) {
      data.people = seed.people;
      changed = true;
    }
    if (!Array.isArray(data.revisions)) {
      data.revisions = [];
      changed = true;
    }
    if (!Array.isArray(data.analytics)) {
      data.analytics = [];
      changed = true;
    }
    if (!Array.isArray(data.subscribers)) {
      data.subscribers = [];
      changed = true;
    }
    if (!Array.isArray(data.messages)) {
      data.messages = [];
      changed = true;
    }
    if (!Array.isArray(data.users) || data.users.length === 0) {
      data.users = seed.users;
      changed = true;
    }
    if (!Array.isArray(data.activeSessions)) {
      data.activeSessions = [];
      changed = true;
    }
    if (!Array.isArray(data.search_queries)) {
      data.search_queries = [];
      changed = true;
    }
    if (!Array.isArray(data.interaction_events)) {
      data.interaction_events = [];
      changed = true;
    }
    if (!Array.isArray(data.media)) {
      data.media = [];
      changed = true;
    }
    if (!data.settings || typeof data.settings !== "object") {
      data.settings = seed.settings;
      changed = true;
    }
    if (!data.media.some((m) => m.id === "media-linda-portrait")) {
      data.media.push({
        id: "media-linda-portrait",
        filename: "linda-emefa-daniels.jpg",
        storage_url: "/images/linda-emefa-daniels.jpg",
        mime_type: "image/jpeg",
        file_size_bytes: 842100,
        alt_text: "Linda Emefa Daniels, author and creator of House of Wild Ink",
        caption: "Author Linda Emefa Daniels (L.E. Daniels | DEFFA)",
        credit: "House of Wild Ink",
        source: "Author Upload",
        focal_point: { x: 0.5, y: 0.35 },
        layout_suitability: ["portrait", "cover", "inline"],
        created_at: new Date().toISOString(),
      });
      changed = true;
    }
    if (!data.content.some((c) => c.id === "audio-first-garden")) {
      data.content.push({
        id: "audio-first-garden",
        slug: "the-first-garden",
        title: "The First Garden",
        subtitle: "An audio story on remembrance and quiet faith",
        content_type: "audio_story",
        raw_content: `In the first garden, nothing asked to be explained. Every green shoot, every damp petal in the morning sun, simply existed under the light.\n\nWe forget that waiting is also an act of faith. When the seasons turn sharp, we look for words that can steady us. This reading was recorded in the quiet hours of dusk, reflecting on where roots take hold when the ground feels unfamiliar.`,
        excerpt: "An audio reflection on remembrance, faith, and quiet roots. Recorded in the quiet hours of dusk.",
        author_credit: "Linda Emefa Daniels",
        narrator_credit: "Linda Emefa Daniels",
        audio_duration: "8:45 min",
        youtube_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        cover_image_url: "/images/linda-emefa-daniels.jpg",
        alignment: "left",
        reading_time_minutes: 4,
        tags: ["Audio Story", "Faith", "Remembrance", "Spoken Word"],
        status: "published",
        published_at: new Date().toISOString(),
        is_homepage_featured: true,
        seo_title: "The First Garden — Audio Story by Linda Emefa Daniels",
        seo_description: "An audio story on remembrance and quiet faith narrated by Linda Emefa Daniels.",
        version: 1,
        updated_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
      });
      changed = true;
    }
    if (!data.content.some((c) => c.id === "essay-stories-refuse-to-stay-quiet")) {
      data.content.push({
        id: "essay-stories-refuse-to-stay-quiet",
        slug: "on-stories-that-refuse-to-stay-quiet",
        title: "On Stories That Refuse to Stay Quiet",
        subtitle: "An introductory essay on voice, faith, and shared humanity",
        content_type: "essay",
        raw_content: `There is a particular kind of silence that precedes an honest sentence. It is not the silence of having nothing to say, but rather the quiet courage of deciding to say what has waited in the dark for too long.\n\nI have learned that when we write from our deepest observations—from our faith, our quiet ache, our sudden joys—we rarely write alone. Between my private memory and your living heart, emotions meet. The circumstance of the story belongs to one person, but the feeling belongs to everyone who has ever walked through the door of another morning.\n\nThat is why this house exists. House of Wild Ink is built for the sentences that refuse to stay quiet in drawers, for the poems that demand to be recited against the noise of the day, and for the reflections that remind us that though we are all different stones, we are shaped by the same quiet earth.`,
        excerpt: "There is a particular kind of silence that precedes an honest sentence. It is not the silence of having nothing to say, but rather the quiet courage...",
        author_credit: "L.E. Daniels | DEFFA",
        alignment: "left",
        reading_time_minutes: 3,
        tags: ["Essay", "Writing", "Faith", "Voice"],
        status: "published",
        published_at: new Date().toISOString(),
        is_homepage_featured: true,
        seo_title: "On Stories That Refuse to Stay Quiet — Essay by L.E. Daniels | DEFFA",
        seo_description: "An essay on voice, faith, and shared humanity by L.E. Daniels | DEFFA.",
        version: 1,
        updated_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
      });
      changed = true;
    }
    const linda = data.people.find((p) => p.id === "profile-linda-daniels");
    if (linda && !linda.portrait_media_id) {
      linda.portrait_media_id = "media-linda-portrait";
      changed = true;
    }
    if (data.settings) {
      if (!data.settings.owner_access_key_hash || !data.settings.owner_access_key_salt) {
        data.settings.owner_access_key_hash = seed.settings.owner_access_key_hash;
        data.settings.owner_access_key_salt = seed.settings.owner_access_key_salt;
        changed = true;
      }
      if (!Array.isArray(data.settings.notebook_quotes)) {
        data.settings.notebook_quotes = seed.settings.notebook_quotes;
        changed = true;
      }
      if (!data.settings.featured_audio_id) {
        data.settings.featured_audio_id = "audio-first-garden";
        changed = true;
      }
      if (!data.settings.featured_essay_id) {
        data.settings.featured_essay_id = "essay-stories-refuse-to-stay-quiet";
        changed = true;
      }
      if (!data.settings.about_linda_portrait_id) {
        data.settings.about_linda_portrait_id = "media-linda-portrait";
        changed = true;
      }
      if (!data.settings.press_photo_url) {
        data.settings.press_photo_url = "/images/linda-emefa-daniels.jpg";
        changed = true;
      }
    }
    if (changed) {
      this.saveDirect(data);
    }
    return data;
  }

  private saveDirect(data: DatabaseSchema) {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tmp = `${DB_FILE}.${crypto.randomBytes(4).toString("hex")}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf-8");
      try {
        fs.renameSync(tmp, DB_FILE);
      } catch (renameErr) {
        // Fallback for Windows file locks / OneDrive sync
        try {
          fs.copyFileSync(tmp, DB_FILE);
          if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
        } catch {
          fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), "utf-8");
          if (fs.existsSync(tmp)) {
            try { fs.unlinkSync(tmp); } catch {}
          }
        }
      }
    } catch (err) {
      console.error("Failed to save DB:", err);
    }
  }

  private persist() {
    if (this.suppressBackgroundPersist) {
      this.dirtyDuringAsyncMutation = true;
      return;
    }
    this.saveDirect(this.data);
    this.persistAsync().catch(() => {});
  }

  async persistAsync(): Promise<void> {
    this.saveDirect(this.data);
    const config = getCloudKVConfig();
    if (!config) {
      this.isHydrated = true;
      this.lastHydrationTime = Date.now();
      return;
    }

    try {
      await Promise.all([
        syncToCloudKV("house_of_wild_master_db", this.data),
        syncToCloudKV("house_of_wild_analytics", this.data.analytics),
        syncToCloudKV("house_of_wild_searches", this.data.search_queries),
        syncToCloudKV("house_of_wild_interactions", this.data.interaction_events),
        syncToCloudKV("house_of_wild_content", this.data.content),
        syncToCloudKV("house_of_wild_collections", this.data.collections),
      ]);
      this.isHydrated = true;
      this.lastHydrationTime = Date.now();
    } catch (e) {
      console.warn("Cloud KV async persist exception:", e);
    }
  }

  async ensureHydrated(force = false): Promise<boolean> {
    const config = getCloudKVConfig();
    if (!config) {
      this.data = this.load();
      this.isHydrated = true;
      this.lastHydrationTime = Date.now();
      return true;
    }

    const now = Date.now();
    if (!force && this.isHydrated && now - this.lastHydrationTime < 5000) {
      return true;
    }

    if (this.hydrationPromise) {
      if (!force) {
        return this.hydrationPromise;
      }
      await this.hydrationPromise;
    }

    this.hydrationPromise = (async () => {
      try {
        const masterRes = await fetchFromCloudKV<DatabaseSchema>("house_of_wild_master_db");
        if (!masterRes.ok) {
          return false;
        }

        const cloudMaster = masterRes.value;
        if (cloudMaster && typeof cloudMaster === "object") {
          if (Array.isArray(cloudMaster.content)) {
            this.data.content = cloudMaster.content;
          }
          if (Array.isArray(cloudMaster.collections)) {
            this.data.collections = cloudMaster.collections;
          }
          if (Array.isArray(cloudMaster.people)) {
            this.data.people = cloudMaster.people;
          }
          if (Array.isArray(cloudMaster.media)) {
            this.data.media = cloudMaster.media;
          }
          if (Array.isArray(cloudMaster.revisions)) {
            this.data.revisions = cloudMaster.revisions;
          }
          if (Array.isArray(cloudMaster.analytics)) {
            this.data.analytics = cloudMaster.analytics;
          }
          if (Array.isArray(cloudMaster.search_queries)) {
            this.data.search_queries = cloudMaster.search_queries;
          }
          if (Array.isArray(cloudMaster.interaction_events)) {
            this.data.interaction_events = cloudMaster.interaction_events;
          }
          if (Array.isArray(cloudMaster.subscribers)) {
            this.data.subscribers = cloudMaster.subscribers;
          }
          if (Array.isArray(cloudMaster.messages)) {
            this.data.messages = cloudMaster.messages;
          }
          if (Array.isArray(cloudMaster.users) && cloudMaster.users.length > 0) {
            this.data.users = cloudMaster.users;
          }
          if (Array.isArray(cloudMaster.activeSessions)) {
            this.data.activeSessions = cloudMaster.activeSessions;
          }
          if (cloudMaster.settings) {
            this.data.settings = { ...this.data.settings, ...cloudMaster.settings };
          }

          this.data = this.ensureDefaults(this.data);
          this.saveDirect(this.data);
          this.isHydrated = true;
          this.lastHydrationTime = Date.now();
          return true;
        }

        // Initial Cloud KV migration if master key does not exist yet
        const [contentRes, collectionsRes, analyticsRes, searchesRes, interactionsRes] = await Promise.all([
          fetchFromCloudKV<ContentItem[]>("house_of_wild_content"),
          fetchFromCloudKV<Collection[]>("house_of_wild_collections"),
          fetchFromCloudKV<DailyAnalytics[]>("house_of_wild_analytics"),
          fetchFromCloudKV<SearchQueryLog[]>("house_of_wild_searches"),
          fetchFromCloudKV<InteractionEventLog[]>("house_of_wild_interactions"),
        ]);

        if (contentRes.ok && Array.isArray(contentRes.value) && contentRes.value.length > 0) {
          this.data.content = contentRes.value;
        }
        if (collectionsRes.ok && Array.isArray(collectionsRes.value) && collectionsRes.value.length > 0) {
          this.data.collections = collectionsRes.value;
        }
        if (analyticsRes.ok && Array.isArray(analyticsRes.value) && analyticsRes.value.length > 0) {
          this.data.analytics = analyticsRes.value;
        }
        if (searchesRes.ok && Array.isArray(searchesRes.value) && searchesRes.value.length > 0) {
          this.data.search_queries = searchesRes.value;
        }
        if (interactionsRes.ok && Array.isArray(interactionsRes.value) && interactionsRes.value.length > 0) {
          this.data.interaction_events = interactionsRes.value;
        }

        this.data = this.ensureDefaults(this.data);
        await this.persistAsync();
        this.isHydrated = true;
        this.lastHydrationTime = Date.now();
        return true;
      } catch (e) {
        console.warn("Failed to hydrate from cloud KV:", e);
        return false;
      } finally {
        this.hydrationPromise = null;
      }
    })();

    return this.hydrationPromise;
  }

  // --- Content Items ---
  getContentItems(filter?: { type?: string; status?: string; collectionId?: string }): ContentItem[] {
    let items = [...(this.data.content || [])];
    if (filter?.type) {
      items = items.filter((i) => i.content_type === filter.type);
    }
    if (filter?.status) {
      items = items.filter((i) => i.status === filter.status);
    }
    if (filter?.collectionId) {
      items = items.filter((i) => i.collection_id === filter.collectionId);
    }
    return items.sort(
      (a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
    );
  }

  getContentBySlug(slug: string): ContentItem | undefined {
    return this.data.content.find((i) => i.slug === slug);
  }

  getContentById(id: string): ContentItem | undefined {
    return this.data.content.find((i) => i.id === id);
  }

  private syncItemToCollections(
    itemId: string,
    prevCollectionId: string | undefined,
    nextCollectionId: string | undefined,
    now: string
  ) {
    if (prevCollectionId && prevCollectionId !== nextCollectionId) {
      const prevColl = this.data.collections.find((c) => c.id === prevCollectionId);
      if (prevColl && Array.isArray(prevColl.item_ids) && prevColl.item_ids.includes(itemId)) {
        prevColl.item_ids = prevColl.item_ids.filter((id) => id !== itemId);
        prevColl.updated_at = now;
      }
    }
    if (nextCollectionId) {
      const nextColl = this.data.collections.find((c) => c.id === nextCollectionId);
      if (nextColl) {
        if (!Array.isArray(nextColl.item_ids)) nextColl.item_ids = [];
        if (!nextColl.item_ids.includes(itemId)) {
          nextColl.item_ids.push(itemId);
          nextColl.updated_at = now;
        }
      }
    }
  }

  saveContentItem(item: Partial<ContentItem> & { title: string; content_type: any }, editorName = "Linda"): ContentItem {
    const existingIndex = this.data.content.findIndex((i) => i.id === item.id);
    const now = new Date().toISOString();

    if (existingIndex >= 0) {
      const existing = this.data.content[existingIndex];
      const newVersion = (existing.version || 1) + 1;

      // Save revision snapshot
      this.data.revisions.unshift({
        id: crypto.randomUUID(),
        item_id: existing.id,
        item_type: (["poem", "story", "essay", "audio_story"].includes(existing.content_type) ? existing.content_type : "story") as any,
        version: existing.version,
        change_summary: `Updated: ${item.title || existing.title}`,
        snapshot: existing,
        editor_name: editorName,
        created_at: now,
      });

      const prevCollectionId = existing.collection_id || undefined;
      const hasCollectionField = Object.prototype.hasOwnProperty.call(item, "collection_id");
      const normalizedNextCollectionId = hasCollectionField
        ? typeof item.collection_id === "string" && item.collection_id.trim()
          ? item.collection_id.trim()
          : undefined
        : prevCollectionId;

      const updated: ContentItem = {
        ...existing,
        ...item,
        id: existing.id,
        slug: item.slug && item.slug.trim() ? item.slug.trim() : existing.slug,
        created_at: existing.created_at,
        published_at:
          item.published_at ||
          existing.published_at ||
          ((item.status || existing.status) === "published" ? now : undefined),
        version: newVersion,
        updated_at: now,
      };
      if (normalizedNextCollectionId) {
        updated.collection_id = normalizedNextCollectionId;
      } else {
        delete updated.collection_id;
      }

      this.data.content[existingIndex] = updated;
      this.syncItemToCollections(updated.id, prevCollectionId, normalizedNextCollectionId, now);
      this.persist();
      return updated;
    } else {
      const baseSlug =
        (item.slug || item.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")) ||
        `work-${crypto.randomBytes(3).toString("hex")}`;
      const slug = this.data.content.some((c) => c.slug === baseSlug)
        ? `${baseSlug}-${crypto.randomBytes(2).toString("hex")}`
        : baseSlug;
      const normalizedCollectionId =
        typeof item.collection_id === "string" && item.collection_id.trim() ? item.collection_id.trim() : undefined;
      const status = item.status || "draft";

      const newItem: ContentItem = {
        id: item.id || crypto.randomUUID(),
        slug,
        title: item.title,
        subtitle: item.subtitle || "",
        content_type: item.content_type,
        raw_content: item.raw_content || "",
        structured_body: item.structured_body || [],
        excerpt: item.excerpt || (item.raw_content ? item.raw_content.slice(0, 160) : ""),
        author_credit: item.author_credit || "L.E. Daniels | DEFFA",
        alignment: item.alignment || "left",
        reading_time_minutes: item.reading_time_minutes || 1,
        tags: item.tags || [],
        ...(normalizedCollectionId ? { collection_id: normalizedCollectionId } : {}),
        status,
        published_at: item.published_at || (status === "published" ? now : undefined),
        is_homepage_featured: !!item.is_homepage_featured,
        seo_title: item.seo_title,
        seo_description: item.seo_description,
        cover_media_id: item.cover_media_id,
        cover_image_url: item.cover_image_url,
        youtube_url: item.youtube_url,
        audio_duration: item.audio_duration,
        narrator_credit: item.narrator_credit,
        author_note: item.author_note,
        version: 1,
        updated_at: now,
        created_at: now,
      };
      this.data.content.unshift(newItem);
      this.syncItemToCollections(newItem.id, undefined, normalizedCollectionId, now);
      this.persist();
      return newItem;
    }
  }

  deleteContentItem(id: string): boolean {
    const item = this.data.content.find((i) => i.id === id);
    if (!item) return false;

    // Remove from content list
    this.data.content = this.data.content.filter((i) => i.id !== id);

    // Scrub from collections item_ids
    for (const c of this.data.collections) {
      if (c.item_ids && c.item_ids.includes(id)) {
        c.item_ids = c.item_ids.filter((itemId) => itemId !== id);
      }
    }

    // Scrub from author profiles selected_work_ids
    for (const p of this.data.people) {
      if (p.selected_work_ids && p.selected_work_ids.includes(id)) {
        p.selected_work_ids = p.selected_work_ids.filter((workId) => workId !== id);
      }
    }

    this.persist();
    return true;
  }

  async saveContentItemAsync(item: Partial<ContentItem> & { title: string; content_type: any }, editorName = "Linda"): Promise<ContentItem> {
    return this.runAsyncMutation(() => this.saveContentItem(item, editorName));
  }

  async deleteContentItemAsync(id: string): Promise<boolean> {
    return this.runAsyncMutation(() => this.deleteContentItem(id));
  }

  // --- Collections ---
  getCollections(publicOnly = false): Collection[] {
    let colls = [...(this.data.collections || [])];
    if (publicOnly) {
      colls = colls.filter((c) => c.is_public && c.status === "published");
    }
    return colls.sort((a, b) => a.sort_order - b.sort_order);
  }

  getCollectionBySlug(slug: string): Collection | undefined {
    return this.data.collections.find((c) => c.slug === slug);
  }

  getCollectionById(id: string): Collection | undefined {
    return this.data.collections.find((c) => c.id === id);
  }

  deleteCollection(id: string): boolean {
    const prevLen = this.data.collections.length;
    this.data.collections = this.data.collections.filter((c) => c.id !== id);
    if (this.data.collections.length !== prevLen) {
      // Unlink collection_id from any content item that was categorized under it
      for (const item of this.data.content) {
        if (item.collection_id === id) {
          delete item.collection_id;
        }
      }
      this.persist();
      return true;
    }
    return false;
  }

  saveCollection(coll: Partial<Collection> & { title: string }): Collection {
    const existingIndex = this.data.collections.findIndex((c) => c.id === coll.id);
    const now = new Date().toISOString();
    const dedupeIds = (ids?: string[]) =>
      Array.isArray(ids)
        ? Array.from(new Set(ids.filter((id) => typeof id === "string" && id.trim().length > 0)))
        : undefined;

    if (existingIndex >= 0) {
      const existing = this.data.collections[existingIndex];
      const prevItemIds = Array.isArray(existing.item_ids) ? existing.item_ids : [];
      const nextItemIds = dedupeIds(coll.item_ids) ?? prevItemIds;

      const updated: Collection = {
        ...existing,
        ...coll,
        id: existing.id,
        slug: coll.slug && coll.slug.trim() ? coll.slug.trim() : existing.slug,
        created_at: existing.created_at,
        published_at:
          coll.published_at ||
          existing.published_at ||
          ((coll.status || existing.status) === "published" ? now : undefined),
        item_ids: nextItemIds,
        updated_at: now,
      };
      this.data.collections[existingIndex] = updated;

      // Bidirectional sync with content items
      for (const removedId of prevItemIds) {
        if (!nextItemIds.includes(removedId)) {
          const item = this.data.content.find((c) => c.id === removedId);
          if (item && item.collection_id === updated.id) {
            delete item.collection_id;
          }
        }
      }
      for (const addedId of nextItemIds) {
        const item = this.data.content.find((c) => c.id === addedId);
        if (item && (!item.collection_id || !prevItemIds.includes(addedId))) {
          item.collection_id = updated.id;
        }
      }

      this.persist();
      return updated;
    } else {
      const baseSlug =
        (coll.slug || coll.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")) ||
        `collection-${crypto.randomBytes(3).toString("hex")}`;
      const slug = this.data.collections.some((c) => c.slug === baseSlug)
        ? `${baseSlug}-${crypto.randomBytes(2).toString("hex")}`
        : baseSlug;
      const status = coll.status || "published";
      const itemIds = dedupeIds(coll.item_ids) || [];

      const newColl: Collection = {
        id: coll.id || crypto.randomUUID(),
        slug,
        title: coll.title,
        subtitle: coll.subtitle,
        description: coll.description || "",
        curator_note: coll.curator_note,
        cover_media_id: coll.cover_media_id,
        is_featured: !!coll.is_featured,
        is_public: coll.is_public !== undefined ? coll.is_public : true,
        status,
        published_at: coll.published_at || (status === "published" ? now : undefined),
        sort_order: coll.sort_order || this.data.collections.length + 1,
        item_ids: itemIds,
        created_at: now,
        updated_at: now,
      };
      this.data.collections.push(newColl);

      for (const itemId of itemIds) {
        const item = this.data.content.find((c) => c.id === itemId);
        if (item) {
          item.collection_id = newColl.id;
        }
      }

      this.persist();
      return newColl;
    }
  }

  async saveCollectionAsync(coll: Partial<Collection> & { title: string }): Promise<Collection> {
    return this.runAsyncMutation(() => this.saveCollection(coll));
  }

  async deleteCollectionAsync(id: string): Promise<boolean> {
    return this.runAsyncMutation(() => this.deleteCollection(id));
  }

  // --- People & Profiles ---
  getPeople(publicOnly = false): PersonProfile[] {
    let p = [...(this.data.people || [])];
    if (publicOnly) {
      p = p.filter((x) => x.is_public && x.status === "published");
    }
    return p.sort((a, b) => a.sort_order - b.sort_order);
  }

  getPersonBySlug(slug: string): PersonProfile | undefined {
    return this.data.people.find((x) => x.slug === slug);
  }

  savePerson(person: Partial<PersonProfile> & { display_name: string }): PersonProfile {
    const existingIndex = this.data.people.findIndex((p) => p.id === person.id);
    const now = new Date().toISOString();
    if (existingIndex >= 0) {
      const existing = this.data.people[existingIndex];
      const updated = {
        ...existing,
        ...person,
        id: existing.id,
        slug: person.slug && person.slug.trim() ? person.slug.trim() : existing.slug,
        created_at: existing.created_at,
        updated_at: now,
      };
      this.data.people[existingIndex] = updated;
      this.persist();
      return updated;
    } else {
      const baseSlug =
        (person.slug || person.display_name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")) ||
        `person-${crypto.randomBytes(3).toString("hex")}`;
      const slug = this.data.people.some((p) => p.slug === baseSlug)
        ? `${baseSlug}-${crypto.randomBytes(2).toString("hex")}`
        : baseSlug;
      const newP: PersonProfile = {
        id: person.id || crypto.randomUUID(),
        slug,
        display_name: person.display_name,
        short_bio: person.short_bio || "",
        full_bio: person.full_bio || "",
        portrait_media_id: person.portrait_media_id,
        roles: person.roles || ["Contributor"],
        links: person.links || {},
        selected_work_ids: person.selected_work_ids || [],
        is_public: person.is_public !== undefined ? person.is_public : true,
        sort_order: person.sort_order || this.data.people.length + 1,
        status: person.status || "published",
        created_at: now,
        updated_at: now,
      };
      this.data.people.push(newP);
      this.persist();
      return newP;
    }
  }

  async savePersonAsync(person: Partial<PersonProfile> & { display_name: string }): Promise<PersonProfile> {
    return this.runAsyncMutation(() => this.savePerson(person));
  }

  // --- Media Assets ---
  getMedia(): MediaAsset[] {
    return [...(this.data.media || [])];
  }

  getMediaById(id?: string): MediaAsset | undefined {
    if (!id) return undefined;
    return this.data.media.find((m) => m.id === id);
  }

  saveMedia(asset: Omit<MediaAsset, "id" | "created_at">): MediaAsset {
    const newAsset: MediaAsset = {
      ...asset,
      id: crypto.randomUUID(),
      created_at: new Date().toISOString(),
    };
    this.data.media.unshift(newAsset);
    this.persist();
    return newAsset;
  }

  async saveMediaAsync(asset: Omit<MediaAsset, "id" | "created_at">): Promise<MediaAsset> {
    return this.runAsyncMutation(() => this.saveMedia(asset));
  }

  deleteMedia(id: string): boolean {
    // Check if media is currently used in any content or collection
    const inContent = this.data.content.some((c) => c.cover_media_id === id);
    const inCollection = this.data.collections.some((c) => c.cover_media_id === id);
    if (inContent || inCollection) {
      return false; // Prevent orphaned deletion
    }
    this.data.media = this.data.media.filter((m) => m.id !== id);
    this.persist();
    return true;
  }

  async deleteMediaAsync(id: string): Promise<boolean> {
    return this.runAsyncMutation(() => this.deleteMedia(id));
  }

  // --- Revisions ---
  saveRevision(
    itemId: string,
    contentType: string,
    snapshot: any,
    changeSummary: string,
    editorName = "Linda"
  ): Revision {
    const revision: Revision = {
      id: crypto.randomUUID(),
      item_id: itemId,
      item_type: (["poem", "story", "collection", "profile", "settings", "essay", "audio_story"].includes(contentType)
        ? contentType
        : "story") as any,
      version: snapshot?.version || 1,
      change_summary: changeSummary,
      snapshot,
      editor_name: editorName,
      created_at: new Date().toISOString(),
    };
    this.data.revisions.unshift(revision);
    this.persist();
    return revision;
  }

  async saveRevisionAsync(
    itemId: string,
    contentType: string,
    snapshot: any,
    changeSummary: string,
    editorName = "Linda"
  ): Promise<Revision> {
    return this.runAsyncMutation(() => this.saveRevision(itemId, contentType, snapshot, changeSummary, editorName));
  }

  getRevisions(itemId: string): Revision[] {
    return this.data.revisions.filter((r) => r.item_id === itemId);
  }

  restoreRevision(revisionId: string, editorName = "Linda"): ContentItem | undefined {
    const rev = this.data.revisions.find((r) => r.id === revisionId);
    if (!rev) return undefined;

    const itemIndex = this.data.content.findIndex((c) => c.id === rev.item_id);
    if (itemIndex === -1) return undefined;

    const currentItem = this.data.content[itemIndex];
    const now = new Date().toISOString();

    // Create a new revision representing current state before restoring
    this.data.revisions.unshift({
      id: crypto.randomUUID(),
      item_id: currentItem.id,
      item_type: (["poem", "story", "essay", "audio_story"].includes(currentItem.content_type) ? currentItem.content_type : "story") as any,
      version: currentItem.version,
      change_summary: `Pre-restore snapshot before restoring v${rev.version}`,
      snapshot: currentItem,
      editor_name: editorName,
      created_at: now,
    });

    const restored: ContentItem = {
      ...rev.snapshot,
      version: (currentItem.version || 1) + 1,
      updated_at: now,
    };
    this.data.content[itemIndex] = restored;
    this.persist();
    return restored;
  }

  async restoreRevisionAsync(revisionId: string, editorName = "Linda"): Promise<ContentItem | undefined> {
    return this.runAsyncMutation(() => this.restoreRevision(revisionId, editorName));
  }

  // --- Site Settings & Security ---
  getSettings(): SiteSettings {
    return { ...(this.data.settings || {}) };
  }

  updateSettings(settings: Partial<SiteSettings>): SiteSettings {
    this.data.settings = {
      ...this.data.settings,
      ...settings,
    };
    this.persist();
    return this.data.settings;
  }

  async updateSettingsAsync(settings: Partial<SiteSettings>): Promise<SiteSettings> {
    return this.runAsyncMutation(() => this.updateSettings(settings));
  }

  rotateAccessKey(newHash: string, newSalt: string): void {
    this.data.settings.owner_access_key_hash = newHash;
    this.data.settings.owner_access_key_salt = newSalt;
    this.data.settings.last_key_rotation = new Date().toISOString();
    // Invalidate all other sessions
    this.data.activeSessions = [];
    this.persist();
  }

  async rotateAccessKeyAsync(newHash: string, newSalt: string): Promise<void> {
    return this.runAsyncMutation(() => this.rotateAccessKey(newHash, newSalt));
  }

  // --- Users & Roles ---
  getUsers(): UserAccount[] {
    return [...this.data.users];
  }

  getUserByEmail(email: string): UserAccount | undefined {
    if (!getCloudKVConfig()) {
      this.data = this.load();
    }
    return this.data.users.find((u) => u.email.toLowerCase() === email.toLowerCase() && u.is_active);
  }

  addUser(email: string, name: string, role: any): UserAccount {
    const existing = this.data.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
    if (existing) {
      existing.role = role;
      existing.is_active = true;
      this.persist();
      return existing;
    }
    const newUser: UserAccount = {
      id: crypto.randomUUID(),
      email: email.toLowerCase(),
      name,
      role,
      is_active: true,
      created_at: new Date().toISOString(),
    };
    this.data.users.push(newUser);
    this.persist();
    return newUser;
  }

  async addUserAsync(email: string, name: string, role: any): Promise<UserAccount> {
    return this.runAsyncMutation(() => this.addUser(email, name, role));
  }

  // --- Sessions (Stateless HMAC & Serverless Compatible) ---
  createSession(email: string, role: string): string {
    const sessionSecret = process.env.OWNER_ACCESS_KEY || "WildInk2026!AuthorVault_SecretSessionSigner";
    const expiresAt = Date.now() + 24 * 60 * 60 * 1000; // 24 hours
    const payload = JSON.stringify({ email, role, expiresAt });
    const b64Payload = Buffer.from(payload).toString("base64url");
    const signature = crypto.createHmac("sha256", sessionSecret).update(b64Payload).digest("base64url");
    const token = `${b64Payload}.${signature}`;

    try {
      this.data.activeSessions.push({ token, email, role, expiresAt });
      this.persist();
    } catch {}

    return token;
  }

  async createSessionAsync(email: string, role: string): Promise<string> {
    return this.runAsyncMutation(() => this.createSession(email, role));
  }

  validateSession(token: string): { email: string; role: string } | null {
    if (!token || typeof token !== "string") return null;

    // 1. Verify stateless HMAC signed token (works reliably across all Vercel serverless lambda instances)
    if (token.includes(".")) {
      const parts = token.split(".");
      if (parts.length === 2) {
        const [b64Payload, signature] = parts;
        const sessionSecret = process.env.OWNER_ACCESS_KEY || "WildInk2026!AuthorVault_SecretSessionSigner";
        const expectedSignature = crypto.createHmac("sha256", sessionSecret).update(b64Payload).digest("base64url");
        if (
          signature.length === expectedSignature.length &&
          crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature))
        ) {
          try {
            const payload = JSON.parse(Buffer.from(b64Payload, "base64url").toString("utf8"));
            if (payload && payload.expiresAt > Date.now()) {
              return { email: payload.email, role: payload.role };
            }
          } catch {}
        }
      }
    }

    // 2. Legacy activeSessions in-memory/file fallback
    try {
      if (!getCloudKVConfig()) {
        this.data = this.load();
      }
      const now = Date.now();
      const session = this.data.activeSessions?.find((s) => s.token === token && s.expiresAt > now);
      if (session) return { email: session.email, role: session.role };
    } catch {}

    return null;
  }

  destroySession(token: string) {
    try {
      const prevLen = this.data.activeSessions.length;
      this.data.activeSessions = this.data.activeSessions.filter((s) => s.token !== token);
      if (this.data.activeSessions.length !== prevLen) {
        this.persist();
      }
    } catch {}
  }

  async destroySessionAsync(token: string): Promise<void> {
    return this.runAsyncMutation(() => this.destroySession(token));
  }

  // --- Newsletter Subscribers ---
  getSubscribers(): NewsletterSubscriber[] {
    return [...this.data.subscribers];
  }

  addSubscriber(email: string, sourcePage = "/"): { success: boolean; message: string } {
    const normalized = email.trim().toLowerCase();
    const exists = this.data.subscribers.find((s) => s.email === normalized);
    if (exists) {
      if (!exists.is_active) {
        exists.is_active = true;
        delete exists.unsubscribed_at;
        exists.subscribed_at = new Date().toISOString();
        exists.source_page = sourcePage;
        this.persist();
        return { success: true, message: "Welcome back to House of Wild Ink. Your subscription has been confirmed." };
      }
      return { success: true, message: "You are already subscribed to the House of Wild Ink newsletter." };
    }
    this.data.subscribers.push({
      id: crypto.randomUUID(),
      email: normalized,
      consent_given: true,
      source_page: sourcePage,
      is_active: true,
      subscribed_at: new Date().toISOString(),
    });
    this.persist();
    return { success: true, message: "Welcome to House of Wild Ink. Your subscription has been confirmed." };
  }

  async addSubscriberAsync(email: string, sourcePage = "/"): Promise<{ success: boolean; message: string }> {
    return this.runAsyncMutation(() => this.addSubscriber(email, sourcePage));
  }

  unsubscribe(email: string): { success: boolean; message: string } {
    const normalized = email.trim().toLowerCase();
    const sub = this.data.subscribers.find((s) => s.email === normalized);
    if (!sub) {
      return { success: false, message: "This email address was not found in our dispatch register." };
    }
    if (!sub.is_active) {
      return { success: true, message: "You are already unsubscribed from our dispatches." };
    }
    sub.is_active = false;
    sub.unsubscribed_at = new Date().toISOString();
    this.persist();
    return { success: true, message: "You have been peacefully unsubscribed from the House of Wild Ink dispatches." };
  }

  async unsubscribeAsync(email: string): Promise<{ success: boolean; message: string }> {
    return this.runAsyncMutation(() => this.unsubscribe(email));
  }

  deleteSubscriber(email: string): { success: boolean; message: string } {
    const normalized = email.trim().toLowerCase();
    const initialLen = this.data.subscribers.length;
    this.data.subscribers = this.data.subscribers.filter((s) => s.email !== normalized);
    if (this.data.subscribers.length < initialLen) {
      this.persist();
      return { success: true, message: "Your subscriber record has been completely expunged from our records." };
    }
    return { success: false, message: "Email not found in subscriber list." };
  }

  // --- Contact Messages ---
  getMessages(): ContactMessage[] {
    return [...this.data.messages].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }

  saveMessage(senderName: string, senderEmail: string, category: string, message: string): ContactMessage {
    const msg: ContactMessage = {
      id: crypto.randomUUID(),
      sender_name: senderName,
      sender_email: senderEmail,
      inquiry_category: category,
      message,
      is_read: false,
      created_at: new Date().toISOString(),
    };
    this.data.messages.unshift(msg);
    this.persist();
    return msg;
  }

  async saveMessageAsync(senderName: string, senderEmail: string, category: string, message: string): Promise<ContactMessage> {
    return this.runAsyncMutation(() => this.saveMessage(senderName, senderEmail, category, message));
  }

  markMessageRead(id: string): void {
    const m = this.data.messages.find((x) => x.id === id);
    if (m) {
      m.is_read = true;
      this.persist();
    }
  }

  // --- First-Party Privacy-Conscious Analytics ---
  logTelemetryEvent(params: {
    path: string;
    contentType?: string;
    eventType?: "pageview" | "engaged_read" | "scroll_complete" | "dwell_time" | "share" | "quote_copy" | "audio_play" | "audio_complete";
    dwellSeconds?: number;
    device?: "mobile" | "desktop" | "tablet";
    referrer?: "direct" | "search" | "social" | "internal";
  }): void {
    const { path, contentType = "page", eventType = "pageview", dwellSeconds = 0, device, referrer } = params;
    if (!path || path.startsWith("/ink-room") || path.startsWith("/api")) return; // Strictly exclude private routes

    const today = new Date().toISOString().split("T")[0];
    let entry = this.data.analytics.find((a) => a.metric_date === today && a.path === path);

    if (!entry) {
      entry = {
        id: crypto.randomUUID(),
        metric_date: today,
        path,
        content_type: contentType,
        page_views: 0,
        engaged_reads: 0,
        completion_reads: 0,
        dwell_time_seconds_total: 0,
        share_events: 0,
        quote_copies: 0,
        audio_plays: 0,
        audio_completions: 0,
        devices: { mobile: 0, desktop: 0, tablet: 0 },
        referrers: { direct: 0, search: 0, social: 0, internal: 0 },
      };
      this.data.analytics.push(entry);
    }

    if (entry.completion_reads === undefined) entry.completion_reads = 0;
    if (entry.dwell_time_seconds_total === undefined) entry.dwell_time_seconds_total = 0;
    if (entry.quote_copies === undefined) entry.quote_copies = 0;
    if (entry.audio_plays === undefined) entry.audio_plays = 0;
    if (entry.audio_completions === undefined) entry.audio_completions = 0;
    if (!entry.devices) entry.devices = { mobile: 0, desktop: 0, tablet: 0 };
    if (!entry.referrers) entry.referrers = { direct: 0, search: 0, social: 0, internal: 0 };

    switch (eventType) {
      case "pageview":
        entry.page_views += 1;
        break;
      case "engaged_read":
        entry.engaged_reads += 1;
        break;
      case "scroll_complete":
        entry.completion_reads += 1;
        break;
      case "dwell_time":
        break;
      case "share":
        entry.share_events += 1;
        break;
      case "quote_copy":
        entry.quote_copies += 1;
        break;
      case "audio_play":
        entry.audio_plays += 1;
        break;
      case "audio_complete":
        entry.audio_completions += 1;
        break;
    }

    if (dwellSeconds > 0) {
      entry.dwell_time_seconds_total += Math.min(dwellSeconds, 3600);
    }

    if (device && entry.devices[device] !== undefined) {
      entry.devices[device] += 1;
    }
    if (referrer && entry.referrers[referrer] !== undefined) {
      entry.referrers[referrer] += 1;
    }

    this.persist();
  }

  async logTelemetryEventAsync(params: {
    path: string;
    contentType?: string;
    eventType?: "pageview" | "engaged_read" | "scroll_complete" | "dwell_time" | "share" | "quote_copy" | "audio_play" | "audio_complete";
    dwellSeconds?: number;
    device?: "mobile" | "desktop" | "tablet";
    referrer?: "direct" | "search" | "social" | "internal";
  }): Promise<void> {
    await this.runAsyncMutation(() => this.logTelemetryEvent(params));
  }

  logPageView(path: string, contentType: string, engaged = false, shared = false): void {
    this.logTelemetryEvent({ path, contentType, eventType: "pageview" });
    if (engaged) {
      this.logTelemetryEvent({ path, contentType, eventType: "engaged_read" });
    }
    if (shared) {
      this.logTelemetryEvent({ path, contentType, eventType: "share" });
    }
  }

  logSearchQuery(query: string, resultCount: number): void {
    if (!query || typeof query !== "string") return;
    const clean = query.trim().slice(0, 100);
    if (!clean) return;

    if (!this.data.search_queries) this.data.search_queries = [];
    this.data.search_queries.unshift({
      id: crypto.randomUUID(),
      query: clean,
      result_count: resultCount,
      created_at: new Date().toISOString(),
    });

    if (this.data.search_queries.length > 1000) {
      this.data.search_queries = this.data.search_queries.slice(0, 1000);
    }
    this.persist();
  }

  async logSearchQueryAsync(query: string, resultCount: number): Promise<void> {
    await this.runAsyncMutation(() => this.logSearchQuery(query, resultCount));
  }

  logInteraction(
    eventType: "audio_play" | "audio_complete" | "theme_switch" | "character_spotlight" | "newsletter_signup" | "quote_copy",
    path: string,
    label?: string
  ): void {
    if (!this.data.interaction_events) this.data.interaction_events = [];
    this.data.interaction_events.unshift({
      id: crypto.randomUUID(),
      event_type: eventType,
      path,
      label: label?.slice(0, 100),
      created_at: new Date().toISOString(),
    });

    if (this.data.interaction_events.length > 2000) {
      this.data.interaction_events = this.data.interaction_events.slice(0, 2000);
    }
    this.persist();
  }

  async logInteractionAsync(
    eventType: "audio_play" | "audio_complete" | "theme_switch" | "character_spotlight" | "newsletter_signup" | "quote_copy",
    path: string,
    label?: string
  ): Promise<void> {
    await this.runAsyncMutation(() => this.logInteraction(eventType, path, label));
  }

  getAnalyticsSummary(range: "today" | "7d" | "30d" | "all" = "all"): AnalyticsSummary {
    const todayStr = new Date().toISOString().split("T")[0];
    const nowMs = Date.now();
    const cutoff7 = new Date(nowMs - 7 * 86400000).toISOString().split("T")[0];
    const cutoff30 = new Date(nowMs - 30 * 86400000).toISOString().split("T")[0];

    const isMatch = (metricDate: string) => {
      if (range === "today") return metricDate === todayStr;
      if (range === "7d") return metricDate >= cutoff7;
      if (range === "30d") return metricDate >= cutoff30;
      return true;
    };

    const isMatchTimestamp = (isoTimestamp: string) => {
      const datePart = isoTimestamp ? isoTimestamp.split("T")[0] : todayStr;
      return isMatch(datePart);
    };

    // Filtered slices
    const records = (this.data.analytics || []).filter((a) => isMatch(a.metric_date));
    const searchLogs = (this.data.search_queries || []).filter((s) => isMatchTimestamp(s.created_at));
    const eventLogs = (this.data.interaction_events || []).filter((e) => isMatchTimestamp(e.created_at));

    const totalViews = records.reduce((acc, curr) => acc + (curr.page_views || 0), 0);
    const totalEngaged = records.reduce((acc, curr) => acc + (curr.engaged_reads || 0), 0);
    const totalCompletions = records.reduce((acc, curr) => acc + (curr.completion_reads || 0), 0);
    const totalDwellSeconds = records.reduce((acc, curr) => acc + (curr.dwell_time_seconds_total || 0), 0);
    const totalShares = records.reduce((acc, curr) => acc + (curr.share_events || 0), 0);
    const totalQuoteCopies = records.reduce((acc, curr) => acc + (curr.quote_copies || 0), 0);
    const totalAudioPlays = records.reduce((acc, curr) => acc + (curr.audio_plays || 0), 0) +
      eventLogs.filter((e) => e.event_type === "audio_play").length;

    // Group by path for top pages
    const pageMap = new Map<
      string,
      { views: number; engaged: number; completions: number; shares: number; quoteCopies: number; type: string }
    >();

    for (const a of records) {
      const prev = pageMap.get(a.path) || {
        views: 0,
        engaged: 0,
        completions: 0,
        shares: 0,
        quoteCopies: 0,
        type: a.content_type,
      };
      prev.views += a.page_views || 0;
      prev.engaged += a.engaged_reads || 0;
      prev.completions += a.completion_reads || 0;
      prev.shares += a.share_events || 0;
      prev.quoteCopies += a.quote_copies || 0;
      pageMap.set(a.path, prev);
    }

    const topPages = Array.from(pageMap.entries())
      .map(([path, stats]) => {
        // Resolve friendly literary title
        let title: string | undefined;
        if (path === "/") title = "House of Wild Ink Villa Homepage";
        else if (path === "/about") title = "About Linda Emefa Daniels";
        else if (path === "/contact") title = "Literary Representation & Contact Desk";
        else if (path === "/newsletter") title = "The Wild Ink Letterpress Circle";
        else if (path === "/poems") title = "Poetry Treasury";
        else if (path === "/stories") title = "Stories & Dramatic Works";
        else if (path === "/essays") title = "Critical Essays & Reflections";
        else if (path === "/audio-stories") title = "Spoken Word & Audio Stories";
        else if (path === "/collections") title = "Curated Volumes Archive";
        else {
          const slug = path.split("/").filter(Boolean).pop();
          if (slug) {
            const item = this.data.content.find((c) => c.slug === slug);
            if (item) title = item.title;
            else {
              const coll = this.data.collections.find((c) => c.slug === slug);
              if (coll) title = coll.title;
            }
          }
        }
        return { path, ...stats, title };
      })
      .sort((a, b) => b.views - a.views);

    // Audio metrics breakdown
    const audioPiecesMap = new Map<string, { plays: number; completions: number }>();
    for (const a of records) {
      if (a.path.startsWith("/audio-stories") || (a.audio_plays && a.audio_plays > 0)) {
        const prev = audioPiecesMap.get(a.path) || { plays: 0, completions: 0 };
        prev.plays += a.audio_plays || 0;
        prev.completions += a.audio_completions || 0;
        audioPiecesMap.set(a.path, prev);
      }
    }
    const audioPieces = Array.from(audioPiecesMap.entries()).map(([path, stats]) => ({
      path,
      ...stats,
    }));

    // Search metrics breakdown
    const queryCounts = new Map<string, { count: number; resultCount: number }>();
    for (const s of searchLogs) {
      const q = s.query.toLowerCase().trim();
      const prev = queryCounts.get(q) || { count: 0, resultCount: s.result_count };
      prev.count += 1;
      queryCounts.set(q, prev);
    }
    const topQueries = Array.from(queryCounts.entries())
      .map(([query, data]) => ({ query, count: data.count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const zeroResultQueries = Array.from(queryCounts.entries())
      .filter(([, data]) => data.resultCount === 0)
      .map(([query, data]) => ({ query, count: data.count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    // Reader Preferences & Aesthetic
    const themes: Record<string, number> = {};
    for (const e of eventLogs) {
      if (e.event_type === "theme_switch" && e.label) {
        themes[e.label] = (themes[e.label] || 0) + 1;
      }
    }

    const devices = { mobile: 0, desktop: 0, tablet: 0 };
    const referrers = { direct: 0, search: 0, social: 0, internal: 0 };
    for (const a of records) {
      if (a.devices) {
        devices.mobile += a.devices.mobile || 0;
        devices.desktop += a.devices.desktop || 0;
        devices.tablet += a.devices.tablet || 0;
      }
      if (a.referrers) {
        referrers.direct += a.referrers.direct || 0;
        referrers.search += a.referrers.search || 0;
        referrers.social += a.referrers.social || 0;
        referrers.internal += a.referrers.internal || 0;
      }
    }

    return {
      range,
      totalViews,
      totalEngaged,
      totalCompletions,
      totalDwellSeconds,
      averageDwellSeconds: totalViews > 0 ? Math.round(totalDwellSeconds / totalViews) : 0,
      engagementRate: totalViews > 0 ? Math.round((totalEngaged / totalViews) * 100) : 0,
      completionRate: totalEngaged > 0 ? Math.round((totalCompletions / totalEngaged) * 100) : 0,
      totalShares,
      totalQuoteCopies,
      totalAudioPlays,
      topPages,
      audioMetrics: {
        totalPlays: totalAudioPlays,
        totalCompletions: records.reduce((acc, curr) => acc + (curr.audio_completions || 0), 0),
        pieces: audioPieces,
      },
      searchMetrics: {
        totalSearches: searchLogs.length,
        topQueries,
        zeroResultQueries,
      },
      readerPreferences: {
        themes,
        devices,
        referrers,
      },
      dailyBreakdown: [...records],
    };
  }

  async getAnalyticsSummaryAsync(range: "today" | "7d" | "30d" | "all" = "all", forceRefresh = true): Promise<AnalyticsSummary> {
    await this.ensureHydrated(forceRefresh);
    return this.getAnalyticsSummary(range);
  }

  getStorageStatus(): {
    connected: boolean;
    provider: "upstash_redis" | "vercel_kv" | "local_filesystem";
    mode: "cloud_kv" | "local_disk";
    urlConfigured: boolean;
    tokenConfigured: boolean;
    isHydrated: boolean;
    lastHydrationIso: string | null;
    counts: {
      content: number;
      published: number;
      drafts: number;
      collections: number;
      media: number;
      analyticsDays: number;
      totalViews: number;
      subscribers: number;
      messages: number;
    };
  } {
    const config = getCloudKVConfig();
    const content = this.data.content || [];
    const analytics = this.data.analytics || [];
    const totalViews = analytics.reduce((acc, curr) => acc + (curr.page_views || 0), 0);

    return {
      connected: !!config,
      provider: config ? (process.env.UPSTASH_REDIS_REST_URL ? "upstash_redis" : "vercel_kv") : "local_filesystem",
      mode: config ? "cloud_kv" : "local_disk",
      urlConfigured: !!(process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL),
      tokenConfigured: !!(process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN),
      isHydrated: this.isHydrated,
      lastHydrationIso: this.lastHydrationTime ? new Date(this.lastHydrationTime).toISOString() : null,
      counts: {
        content: content.length,
        published: content.filter((c) => c.status === "published").length,
        drafts: content.filter((c) => c.status === "draft").length,
        collections: (this.data.collections || []).length,
        media: (this.data.media || []).length,
        analyticsDays: analytics.length,
        totalViews,
        subscribers: (this.data.subscribers || []).length,
        messages: (this.data.messages || []).length,
      },
    };
  }
}

export const db = new Database();
