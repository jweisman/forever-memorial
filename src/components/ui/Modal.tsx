"use client";

import { useEffect, useRef } from "react";

type ModalProps = {
  open: boolean;
  onClose: () => void;
  /** Accessible name: the id of the visible title, or a label when there is none. */
  labelledBy?: string;
  label?: string;
  closeLabel: string;
  className?: string;
  children: React.ReactNode;
};

/**
 * A modal on the native <dialog> element: Escape, focus trapping and the inert
 * background come from the browser. Clicking the backdrop closes it.
 * A <dialog> still inherits styles from where it sits in the DOM, so text
 * alignment is reset here (it may be opened from a centred header).
 */
export default function Modal({
  open,
  onClose,
  labelledBy,
  label,
  closeLabel,
  className = "",
  children,
}: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      document.documentElement.style.overflow = "hidden";
    } else if (!open && dialog.open) {
      dialog.close();
    }
    return () => {
      document.documentElement.style.overflow = "";
    };
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : label}
      onClose={onClose}
      onClick={(e) => {
        // The dialog element itself only receives clicks on its backdrop.
        if (e.target === e.currentTarget) onClose();
      }}
      className={`m-auto w-[calc(100%-2rem)] rounded-xl bg-surface p-0 text-start text-warm-800 shadow-2xl backdrop:bg-black/70 ${className}`}
    >
      {open && (
        <div className="relative">
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="absolute end-2 top-2 z-10 flex size-9 items-center justify-center rounded-full bg-black/40 text-white transition-colors hover:bg-black/60"
          >
            <svg className="size-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
          {children}
        </div>
      )}
    </dialog>
  );
}
