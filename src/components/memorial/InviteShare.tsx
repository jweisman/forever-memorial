"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import Modal from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { buildInviteText, emailShareUrl, whatsappShareUrl } from "@/lib/invite";

type Props = {
  memorialName: string;
  inviteUrl: string;
};

const buttonClass =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium text-warm-700 transition-colors hover:bg-warm-50 hover:text-warm-900";

/** Owner-only: write an invitation and send it by share sheet, WhatsApp, email or copy. */
export default function InviteShare({ memorialName, inviteUrl }: Props) {
  const t = useTranslations("Memorial");
  const toast = useToast();
  const titleId = useId();
  const messageId = useId();
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState(() =>
    t("inviteDefaultMessage", { name: memorialName })
  );
  // navigator.share exists on phones and some desktops. The modal's content
  // only renders once opened (on the client), so this never runs on the server.
  const canShare =
    open && typeof navigator !== "undefined" && typeof navigator.share === "function";

  const text = buildInviteText(message, inviteUrl);

  async function handleShare() {
    try {
      // The link goes inside `text`: some apps drop the text when `url` is passed separately.
      await navigator.share({ text });
    } catch (err) {
      if ((err as Error).name !== "AbortError") toast.error(t("inviteShareFailed"));
    }
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(t("inviteCopied"));
    } catch {
      toast.error(t("inviteShareFailed"));
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={`${buttonClass} py-1.5`}>
        <svg className="size-4 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.5}
            d="M18 8a3 3 0 1 0-2.83-4M6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm12 6a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4"
          />
        </svg>
        {t("inviteButton")}
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        labelledBy={titleId}
        closeLabel={t("lightboxClose")}
        className="max-w-lg"
      >
        <div className="p-6">
          <h2 id={titleId} className="pe-10 font-heading text-xl font-semibold text-warm-800">
            {t("inviteTitle")}
          </h2>
          <p className="mt-1 text-sm text-muted">{t("inviteHint")}</p>

          <label htmlFor={messageId} className="mt-5 block text-sm font-medium text-warm-700">
            {t("inviteMessageLabel")}
          </label>
          <textarea
            id={messageId}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={5}
            className="mt-1 block w-full rounded-lg border border-border bg-white px-3 py-2 text-sm leading-relaxed text-warm-800 focus:border-gold-400 focus:outline-none focus:ring-2 focus:ring-gold-400/30"
          />
          <p className="mt-2 truncate text-xs text-muted" dir="ltr">
            {inviteUrl}
          </p>

          <div className="mt-5 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
            {canShare && (
              <button
                type="button"
                onClick={handleShare}
                className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-accent-hover sm:col-span-1"
              >
                {t("inviteShare")}
              </button>
            )}
            <a href={whatsappShareUrl(text)} target="_blank" rel="noopener noreferrer" className={buttonClass}>
              {t("inviteWhatsApp")}
            </a>
            <a href={emailShareUrl(t("inviteEmailSubject", { name: memorialName }), text)} className={buttonClass}>
              {t("inviteEmail")}
            </a>
            <button type="button" onClick={handleCopy} className={`${buttonClass} col-span-2 sm:col-span-1`}>
              {t("inviteCopy")}
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
