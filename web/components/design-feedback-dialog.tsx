"use client";

import { useEffect, useRef, useState } from "react";
import { Lock, Trash2, X } from "lucide-react";
import {
  DesignFeedback,
  MAX_FEEDBACK_LENGTH,
  MemberDesign,
  deleteDesignFeedback,
  giveDesignFeedback,
} from "@/lib/api";

const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" });

// Founding Members' written feedback on a design (client approval
// 2026-12-03). Only the designer and DCC Admin read it, and the designer
// never sees who wrote it. The member sees and can delete their own.
export function DesignFeedbackDialog({
  design,
  onClose,
  onChanged,
}: {
  design: MemberDesign;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [text, setText] = useState("");
  const [mine, setMine] = useState<DesignFeedback[]>(design.myFeedback);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    textareaRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCloseRef.current();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const created = await giveDesignFeedback(design.id, text.trim());
      setMine((prev) => [created, ...prev]);
      setText("");
      setSent(true);
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this feedback? This can't be undone.")) return;
    setBusy(true);
    setError(null);
    try {
      await deleteDesignFeedback(design.id, id);
      setMine((prev) => prev.filter((f) => f.id !== id));
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const remaining = MAX_FEEDBACK_LENGTH - text.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="feedback-title"
        className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl bg-white sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-cashmere-border px-5 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-cashmere-accent">Give feedback</p>
            <h2 id="feedback-title" className="mt-0.5 font-serif text-xl text-cashmere-text">
              {design.title}
            </h2>
            {design.designerName && (
              <p className="text-sm text-cashmere-text-muted">by {design.designerName}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-1.5 text-cashmere-text-muted hover:bg-cashmere-sidebar"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex flex-col gap-5 overflow-y-auto px-5 py-4">
          <form onSubmit={send} className="flex flex-col gap-2">
            <label htmlFor="feedback-body" className="text-sm font-medium text-cashmere-text">
              What do you think of this design?
            </label>
            <textarea
              id="feedback-body"
              ref={textareaRef}
              value={text}
              maxLength={MAX_FEEDBACK_LENGTH}
              onChange={(e) => {
                setText(e.target.value);
                setSent(false);
              }}
              rows={5}
              placeholder="For example the colour, fit, length, yarn or how you would wear it."
              className="w-full resize-y rounded-xl border border-cashmere-border px-3 py-2 text-sm text-cashmere-text focus:border-cashmere-accent focus:outline-none"
            />
            <div className="flex items-start justify-between gap-3">
              <p className="flex items-start gap-1.5 text-xs text-cashmere-text-muted">
                <Lock size={12} className="mt-0.5 shrink-0" />
                <span>
                  Only the designer and DCC read your feedback. The designer doesn&apos;t see your name. Please
                  don&apos;t include personal details.
                </span>
              </p>
              <span className={`shrink-0 text-xs tabular-nums ${remaining < 50 ? "text-red-600" : "text-cashmere-text-muted"}`}>
                {remaining}
              </span>
            </div>
            {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
            {sent && (
              <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">
                Thank you, your feedback has been sent to the designer.
              </p>
            )}
            <button
              type="submit"
              disabled={busy || text.trim().length < 2}
              className="self-end rounded-full bg-cashmere-navy px-5 py-2 text-sm font-medium text-white transition-opacity disabled:opacity-50"
            >
              {busy ? "Sending…" : "Send feedback"}
            </button>
          </form>

          {mine.length > 0 && (
            <div className="flex flex-col gap-2 border-t border-cashmere-border pt-4">
              <p className="text-sm font-medium text-cashmere-text">Your feedback on this design</p>
              <ul className="flex flex-col gap-2">
                {mine.map((f) => (
                  <li key={f.id} className="flex items-start gap-3 rounded-xl bg-cashmere-sidebar/60 px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="whitespace-pre-line break-words text-sm text-cashmere-text">{f.body}</p>
                      <p className="mt-1 text-xs text-cashmere-text-muted">{dateFormat.format(new Date(f.createdAt))}</p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => remove(f.id)}
                      aria-label="Delete this feedback"
                      className="rounded-full p-1.5 text-cashmere-text-muted hover:bg-white hover:text-red-600 disabled:opacity-50"
                    >
                      <Trash2 size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
