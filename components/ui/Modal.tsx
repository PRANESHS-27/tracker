"use client";
import { ReactNode, useEffect, useRef } from "react";

/* ---------------------------------------------------------------------------
 * Modal
 * ---------------------------------------------------------------------------
 * A focused overlay primitive that all dialogs in the app share. The
 * three pre-existing modals (MarkPaidModal, CategoryDetailModal, the
 * Recurring rule form, and the transaction form when used in modal
 * mode) all wrap their content in <Modal>. This centralizes:
 *
 *   - The backdrop: `fixed inset-0 z-50 bg-ink/40 backdrop-blur-sm` with
 *     a 180ms fade-in.
 *   - The dialog: `rounded-3xl bg-surface shadow-card-hover` with a
 *     220ms `ease-spring` scale-in (from 0.96 → 1).
 *   - Backdrop-click + Esc close handlers, with proper cleanup on unmount.
 *   - Focus management: the first focusable element in the dialog is
 *     auto-focused on mount, and focus is restored to whatever was
 *     focused before the modal opened when it closes.
 *   - `aria-modal`, `role="dialog"`, and `aria-labelledby` are wired
 *     by the consumer via the `labelledBy` prop.
 *
 * We do NOT install a full focus trap (per the v1 visual-pass scope);
 * the dialog content is small and tabbing through it is straightforward.
 * ---------------------------------------------------------------------------
 */

export function Modal({
  open,
  onClose,
  labelledBy,
  className,
  children,
}: {
  open: boolean;
  onClose: () => void;
  /** id of the element that labels the dialog (e.g. the title h2). */
  labelledBy?: string;
  className?: string;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const lastFocusRef = useRef<HTMLElement | null>(null);

  // Esc closes the modal — standard a11y expectation. The cleanup
  // removes the listener when the modal unmounts so a closed modal
  // doesn't keep listening.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // On open, capture the previously-focused element so we can restore
  // it on close. On mount, focus the first focusable element inside
  // the dialog.
  useEffect(() => {
    if (!open) return;
    lastFocusRef.current = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    if (!dialog) return;
    // Defer one tick so the scale-in animation has time to start —
    // focusing mid-transition can feel jarring.
    const t = window.setTimeout(() => {
      const focusable = dialog.querySelector<HTMLElement>(
        'input, select, textarea, button, [tabindex]:not([tabindex="-1"])'
      );
      focusable?.focus();
    }, 50);
    return () => {
      window.clearTimeout(t);
      // Restore focus to the trigger element
      if (lastFocusRef.current && typeof lastFocusRef.current.focus === "function") {
        lastFocusRef.current.focus();
      }
    };
  }, [open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        className={
          "w-full max-w-lg rounded-3xl bg-surface p-5 shadow-card-hover animate-scale-in " +
          (className ?? "")
        }
        // ease-spring for the scale-in feels more "decided" than the
        // default ease-smooth — overrides the .animate-scale-in duration.
        style={{ animationTimingFunction: "cubic-bezier(0.34, 1.56, 0.64, 1)" }}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}
