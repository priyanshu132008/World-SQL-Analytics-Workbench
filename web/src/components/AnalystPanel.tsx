"use client";

import { useEffect, useRef, useState } from "react";

type Msg = { role: "user" | "analyst"; text: string };

const SUGGESTIONS = [
  "Which continent has the most people?",
  "Which countries top 100 million residents?",
  "Why do 49 territories list no official language?",
  "What are the world's biggest cities?",
];

export function AnalystPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 150);
  }, [open]);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages, busy]);

  async function send(text: string) {
    const prompt = text.trim().slice(0, 500);
    if (!prompt || busy) return;
    setMessages((m) => [...m, { role: "user", text: prompt }]);
    setDraft("");
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/analyst", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? `Request failed (${res.status})`);
      setMessages((m) => [...m, { role: "analyst", text: json.reply ?? "(no response)" }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Data Analyst">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} aria-hidden="true" />

      <aside
        className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-white shadow-2xl"
        style={{ animation: "slideIn 200ms ease-out" }}
      >
        <style>{`@keyframes slideIn { from { transform: translateX(24px); opacity: 0 } to { transform: none; opacity: 1 } }`}</style>

        <header className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#0F172A] px-4 py-3.5">
          <div className="min-w-0">
            <div className="font-semibold text-white">Ask Data Analyst</div>
            <div className="text-[10px] uppercase tracking-wide text-slate-400">
              Plain-English answers, grounded in the verified dataset
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close analyst panel"
            className="rounded-md p-2 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {messages.length === 0 && !busy && (
            <div className="space-y-2">
              <p className="text-sm text-slate-500">
                Ask anything about the world dataset — continents, countries, cities or languages.
              </p>
              <div className="grid gap-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => send(s)}
                    className="cursor-pointer rounded-lg border border-[#E2E8F0] px-3 py-2.5 text-left text-sm text-slate-700 transition-colors hover:border-[#1E40AF] hover:bg-[#F0F6FF]"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-full whitespace-pre-wrap rounded-lg px-3.5 py-2.5 text-sm ${
                  m.role === "user"
                    ? "bg-[#1E40AF] text-white"
                    : "border border-[#E2E8F0] bg-slate-50 text-slate-800"
                }`}
              >
                {m.text}
              </div>
            </div>
          ))}

          {busy && (
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <span className="flex gap-1">
                <span className="h-2 w-2 animate-bounce rounded-full bg-[#3B82F6]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-[#3B82F6] [animation-delay:100ms]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-[#3B82F6] [animation-delay:200ms]" />
              </span>
              Analyzing…
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-[#f3b0b0] bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
          )}
        </div>

        <footer className="border-t border-[#E2E8F0] p-3">
          <div className="flex items-end gap-2">
            <textarea
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value.slice(0, 500))}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send(draft);
                }
              }}
              rows={2}
              placeholder="Ask a question… (max 500 characters)"
              className="min-w-0 flex-1 resize-none rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm outline-none focus:border-[#1E40AF]"
            />
            <button
              onClick={() => send(draft)}
              disabled={busy || !draft.trim()}
              className="cursor-pointer rounded-lg bg-[#1E40AF] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1e3a8a] disabled:opacity-40"
            >
              Send
            </button>
          </div>
          <div className="mt-1 text-right text-[10px] text-slate-400">{draft.length}/500</div>
        </footer>
      </aside>
    </div>
  );
}
