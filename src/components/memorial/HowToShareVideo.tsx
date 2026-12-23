"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import Modal from "@/components/ui/Modal";
import type { SiteVideo } from "@/lib/videos";

/**
 * A compact "Watch how" row in the Share a Memory section. The clip only
 * loads when the visitor opens it, in a modal.
 */
export default function HowToShareVideo({ video }: { video: SiteVideo }) {
  const t = useTranslations("Memorial");
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group flex w-full items-center gap-4 rounded-xl border border-gold-400/40 bg-gold-400/10 p-2 pe-4 text-start transition-colors hover:border-gold-400 hover:bg-gold-400/20"
      >
        <span className="relative block aspect-video w-24 shrink-0 overflow-hidden rounded-lg bg-warm-100 sm:w-28">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={video.poster} alt="" className="size-full object-cover" loading="lazy" />
          <span className="absolute inset-0 flex items-center justify-center bg-black/20 transition-colors group-hover:bg-black/30">
            <span className="flex size-8 items-center justify-center rounded-full bg-white/90 text-warm-800 shadow">
              {/* A play icon points right in every language; ml (not ms) centres it optically */}
              <svg className="ml-0.5 size-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M8 5.14v13.72a1 1 0 0 0 1.5.86l11-6.86a1 1 0 0 0 0-1.72l-11-6.86A1 1 0 0 0 8 5.14z" />
              </svg>
            </span>
          </span>
        </span>
        <span>
          <span className="block font-medium text-warm-800">{t("howToShareTitle")}</span>
          <span className="block text-sm text-muted">
            {t("howToShareDuration", { seconds: video.durationSeconds })}
          </span>
        </span>
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        label={t("howToShareTitle")}
        closeLabel={t("lightboxClose")}
        className="max-w-4xl overflow-hidden bg-black"
      >
        <video
          className="block aspect-video w-full"
          src={video.src}
          poster={video.poster}
          controls
          autoPlay
          playsInline
          aria-label={t("howToShareTitle")}
        />
      </Modal>
    </>
  );
}
