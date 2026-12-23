// Site videos, per locale. Files live in public/videos/.
// Hebrew uses the English films until Hebrew versions exist: to switch, add
// public/videos/<name>-he.mp4 (+ poster) and point the `he` entry at it.
export type SiteVideo = { src: string; poster: string; durationSeconds: number };

type LocaleVideos = { en: SiteVideo } & Partial<Record<string, SiteVideo>>;

/** Home page intro film. */
const INTRO_VIDEOS: LocaleVideos = {
  en: {
    src: "/videos/intro-en.mp4",
    poster: "/videos/intro-en-poster.jpg",
    durationSeconds: 60,
  },
};
INTRO_VIDEOS.he = INTRO_VIDEOS.en;

/** "How to share a memory" clip, opened from the memorial page. */
const SHARE_MEMORY_VIDEOS: LocaleVideos = {
  en: {
    src: "/videos/share-memory-en.mp4",
    poster: "/videos/share-memory-en-poster.jpg",
    durationSeconds: 45,
  },
};
SHARE_MEMORY_VIDEOS.he = SHARE_MEMORY_VIDEOS.en;

export function getIntroVideo(locale: string): SiteVideo {
  return INTRO_VIDEOS[locale] ?? INTRO_VIDEOS.en;
}

export function getShareMemoryVideo(locale: string): SiteVideo {
  return SHARE_MEMORY_VIDEOS[locale] ?? SHARE_MEMORY_VIDEOS.en;
}
