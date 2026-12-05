"use client";

import type { FormEvent } from "react";
import { useState } from "react";

type InviteCollaboratorModalProps = {
  open: boolean;
  mapId: string | null;
  isPaid: boolean;
  isOwner: boolean;
  onClose: () => void;
};

export default function InviteCollaboratorModal({
  open,
  mapId,
  isPaid,
  isOwner,
  onClose,
}: InviteCollaboratorModalProps) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (!open) return null;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmed = email.trim().toLowerCase();
    if (!trimmed) {
      setMessage("Enter an email address.");
      return;
    }
    if (!mapId) {
      setMessage("Save the map first, then invite.");
      return;
    }
    if (!isPaid) {
      setMessage("Invites are on Student and Research plans.");
      return;
    }
    if (!isOwner) {
      setMessage("Only the workspace owner can invite.");
      return;
    }

    setLoading(true);
    setMessage(null);
    try {
      const response = await fetch("/api/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mapId,
          email: trimmed,
          role: "collaborator",
        }),
      });
      const data = (await response.json().catch(() => null)) as {
        error?: string;
        success?: boolean;
      } | null;
      if (!response.ok) {
        throw new Error(data?.error || "Could not send invitation.");
      }
      setMessage(`Invitation sent to ${trimmed}.`);
      setEmail("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not send invitation.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="absolute inset-0 z-40 flex items-start justify-center bg-black/60 p-4 pt-20 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-lab-surface p-4 shadow-2xl sm:p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Invite collaborator</h2>
          <button
            type="button"
            onClick={() => {
              setMessage(null);
              onClose();
            }}
            className="rounded-lg px-2 py-1 text-white/50 hover:bg-white/10 hover:text-white"
          >
            ✕
          </button>
        </div>
        <p className="mb-3 text-sm text-white/50">
          They get email access to this workspace. Student and Research plans only.
        </p>
        <form onSubmit={onSubmit} className="space-y-3">
          <input
            type="email"
            required
            placeholder="collaborator@email.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm outline-none transition focus:border-lab-lime"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-lab-lime py-3 text-sm font-medium text-lab-ink transition hover:bg-lab-lime-light disabled:opacity-50"
          >
            {loading ? "Sending…" : "Send invite"}
          </button>
        </form>
        {message ? (
          <p className="mt-3 text-center text-sm text-white/60">{message}</p>
        ) : null}
      </div>
    </div>
  );
}
