"use client";

import type { FormEvent } from "react";
import { useCallback, useEffect, useRef, useState } from "react";

type ChatMessage = {
  id: string;
  body: string;
  user_id: string;
  created_at: string;
  email?: string | null;
};

type WorkspaceChatProps = {
  open: boolean;
  mapId: string | null;
  currentUserId: string | null;
  onClose: () => void;
};

function mergeMessages(current: ChatMessage[], incoming: ChatMessage[]) {
  const messagesById = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) {
    messagesById.set(message.id, message);
  }
  return [...messagesById.values()].sort(
    (first, second) =>
      new Date(first.created_at).getTime() - new Date(second.created_at).getTime() ||
      first.id.localeCompare(second.id)
  );
}

export default function WorkspaceChat({
  open,
  mapId,
  currentUserId,
  onClose,
}: WorkspaceChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadMessages = useCallback(async () => {
    if (!mapId) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/maps/messages?mapId=${encodeURIComponent(mapId)}`, {
        cache: "no-store",
      });
      const data = (await response.json().catch(() => null)) as {
        messages?: ChatMessage[];
        error?: string;
      } | null;
      if (!response.ok) {
        throw new Error(data?.error || "Could not load chat.");
      }
      setMessages((current) => mergeMessages(current, data?.messages ?? []));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load chat.");
    } finally {
      setLoading(false);
    }
  }, [mapId]);

  useEffect(() => {
    if (open && mapId) {
      const initialLoad = window.setTimeout(() => void loadMessages(), 0);
      const timer = window.setInterval(() => void loadMessages(), 2000);
      return () => {
        window.clearTimeout(initialLoad);
        window.clearInterval(timer);
      };
    }
  }, [open, mapId, loadMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  if (!open) return null;

  async function onSend(event: FormEvent) {
    event.preventDefault();
    const body = text.trim();
    if (!body || !mapId) return;
    setSending(true);
    setError(null);
    try {
      const response = await fetch("/api/maps/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mapId, body }),
      });
      const data = (await response.json().catch(() => null)) as {
        message?: ChatMessage;
        error?: string;
      } | null;
      if (!response.ok) {
        throw new Error(data?.error || "Could not send message.");
      }
      if (data?.message) {
        setMessages((current) => mergeMessages(current, [data.message!]));
      }
      setText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send message.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="absolute inset-0 z-40 flex items-end justify-center bg-black/50 p-3 pt-16 sm:items-center sm:p-4">
      <div className="flex h-[min(70dvh,560px)] w-full max-w-md flex-col rounded-2xl border border-white/10 bg-lab-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div>
            <h2 className="text-base font-semibold">Workspace chat</h2>
            <p className="text-xs text-white/45">Collaborators on this map</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-white/50 hover:bg-white/10 hover:text-white"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto px-3 py-3">
          {!mapId ? (
            <p className="text-center text-sm text-white/45">Save the map first to use chat.</p>
          ) : loading && messages.length === 0 ? (
            <p className="text-center text-sm text-white/45">Loading…</p>
          ) : messages.length === 0 ? (
            <p className="text-center text-sm text-white/45">No messages yet. Say hello.</p>
          ) : (
            messages.map((msg) => {
              const mine = msg.user_id === currentUserId;
              return (
                <div key={msg.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${
                      mine
                        ? "bg-lab-lime text-lab-ink"
                        : "border border-white/10 bg-white/5 text-white/90"
                    }`}
                  >
                    {!mine ? (
                      <p className="mb-0.5 text-[10px] font-medium uppercase tracking-wide opacity-60">
                        {msg.email || "Collaborator"}
                      </p>
                    ) : null}
                    <p className="whitespace-pre-wrap break-words">{msg.body}</p>
                    <p className={`mt-1 text-[10px] ${mine ? "text-lab-ink/60" : "text-white/35"}`}>
                      {new Date(msg.created_at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={bottomRef} />
        </div>

        {error ? <p className="px-4 text-center text-xs text-red-300">{error}</p> : null}

        <form onSubmit={onSend} className="flex gap-2 border-t border-white/10 p-3">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Message…"
            maxLength={2000}
            disabled={!mapId || sending}
            className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm outline-none focus:border-lab-lime disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!mapId || sending || !text.trim()}
            className="rounded-xl bg-lab-lime px-4 py-2.5 text-sm font-medium text-lab-ink disabled:opacity-50"
          >
            {sending ? "…" : "Send"}
          </button>
        </form>
      </div>
    </div>
  );
}
