"use client";

import type { FormEvent } from "react";
import { useCallback, useEffect, useState } from "react";

type InviteCollaboratorModalProps = {
  open: boolean;
  mapId: string | null;
  isPaid: boolean;
  isOwner: boolean;
  onClose: () => void;
};

type PendingInvite = {
  id: string;
  email: string;
  role: string;
  status: string;
  expires_at: string;
  created_at: string;
};

type Member = {
  user_id: string;
  email: string | null;
  role: string;
  created_at: string;
};

function formatExpiry(iso: string) {
  const end = new Date(iso).getTime();
  if (Number.isNaN(end)) return "";
  const ms = end - Date.now();
  if (ms <= 0) return "Expired";
  const mins = Math.ceil(ms / 60000);
  return mins <= 1 ? "Expires in under 1 min" : `Expires in ${mins} min`;
}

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
  const [invitations, setInvitations] = useState<PendingInvite[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [listLoading, setListLoading] = useState(false);

  const loadStatus = useCallback(async () => {
    if (!mapId || !isOwner) return;
    setListLoading(true);
    try {
      const response = await fetch(`/api/invitations?mapId=${encodeURIComponent(mapId)}`, {
        cache: "no-store",
      });
      const data = (await response.json().catch(() => null)) as {
        invitations?: PendingInvite[];
        members?: Member[];
        error?: string;
      } | null;
      if (response.ok) {
        setInvitations(data?.invitations ?? []);
        setMembers(data?.members ?? []);
      }
    } catch {
      // non-blocking
    } finally {
      setListLoading(false);
    }
  }, [mapId, isOwner]);

  useEffect(() => {
    if (open && mapId && isOwner) {
      void loadStatus();
    }
  }, [open, mapId, isOwner, loadStatus]);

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
      setMessage(`Invitation sent to ${trimmed}. Link expires in 30 minutes.`);
      setEmail("");
      void loadStatus();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not send invitation.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="absolute inset-0 z-40 flex items-start justify-center bg-black/60 p-4 pt-20 backdrop-blur-sm">
      <div className="max-h-[80dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-white/10 bg-lab-surface p-4 shadow-2xl sm:p-5">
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
          They get email access to this workspace. Invite link expires in 30 minutes. Student and
          Research plans only.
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
        {message ? <p className="mt-3 text-center text-sm text-white/60">{message}</p> : null}

        <div className="mt-5 space-y-4 border-t border-white/10 pt-4">
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-white/45">
              Pending invites
            </h3>
            {listLoading ? (
              <p className="text-sm text-white/40">Loading…</p>
            ) : invitations.length === 0 ? (
              <p className="text-sm text-white/40">No pending invites.</p>
            ) : (
              <ul className="space-y-2">
                {invitations.map((inv) => (
                  <li
                    key={inv.id}
                    className="rounded-xl border border-amber-400/20 bg-amber-500/10 px-3 py-2"
                  >
                    <p className="truncate text-sm font-medium text-white/90">{inv.email}</p>
                    <p className="mt-0.5 text-xs text-amber-200/80">
                      Waiting for acceptance · {formatExpiry(inv.expires_at)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-white/45">
              Accepted / members
            </h3>
            {listLoading ? (
              <p className="text-sm text-white/40">Loading…</p>
            ) : members.length === 0 ? (
              <p className="text-sm text-white/40">No collaborators yet.</p>
            ) : (
              <ul className="space-y-2">
                {members.map((m) => (
                  <li
                    key={m.user_id}
                    className="rounded-xl border border-lab-lime/20 bg-lab-lime/10 px-3 py-2"
                  >
                    <p className="truncate text-sm font-medium text-white/90">
                      {m.email || m.user_id}
                    </p>
                    <p className="mt-0.5 text-xs text-lab-lime-light/90">Accepted · {m.role}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
