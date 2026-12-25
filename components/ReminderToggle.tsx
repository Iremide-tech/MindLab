"use client";

import { useEffect, useState } from "react";

export default function ReminderToggle() {
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await fetch("/api/settings/reminder", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as { enabled?: boolean };
        if (active) setEnabled(Boolean(data.enabled));
      } catch {
        // ignore load errors
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  async function toggle() {
    const next = !enabled;
    setSaving(true);
    setError(null);
    setEnabled(next);
    try {
      const response = await fetch("/api/settings/reminder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: next }),
      });
      const data = (await response.json().catch(() => null)) as
        | { enabled?: boolean; error?: string }
        | null;
      if (!response.ok) {
        setEnabled(!next);
        setError(data?.error || "Could not update reminder setting.");
        return;
      }
      setEnabled(Boolean(data?.enabled));
    } catch {
      setEnabled(!next);
      setError("Could not update reminder setting.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-xs text-white/45">
        Loading reminder setting…
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-white">Daily study reminder</p>
          <p className="mt-0.5 text-[11px] text-white/50">
            One email a day to open your maps. Turn off anytime.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          disabled={saving}
          onClick={() => void toggle()}
          className={
            enabled
              ? "relative h-7 w-12 shrink-0 rounded-full bg-lab-lime transition disabled:opacity-60"
              : "relative h-7 w-12 shrink-0 rounded-full bg-white/15 transition disabled:opacity-60"
          }
        >
          <span
            className={
              enabled
                ? "absolute top-0.5 left-[1.55rem] h-6 w-6 rounded-full bg-lab-ink transition"
                : "absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white/90 transition"
            }
          />
        </button>
      </div>
      {error ? <p className="mt-2 text-[11px] text-red-300">{error}</p> : null}
    </div>
  );
}
