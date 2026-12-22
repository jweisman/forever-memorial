// The home page intro film, per locale. Files live in public/videos/.
// Hebrew uses the English film until a Hebrew version exists: to switch,
// add public/videos/intro-he.mp4 (+ poster) and point `he` at it.
export type IntroVideo = { src: string; poster: string };

const EN: IntroVideo = {
  src: "/videos/intro-en.mp4",
  poster: "/videos/intro-en-poster.jpg",
};

const INTRO_VIDEOS: Record<string, IntroVideo> = {
  en: EN,
  he: EN,
};

export function getIntroVideo(locale: string): IntroVideo {
  return INTRO_VIDEOS[locale] ?? EN;
}
