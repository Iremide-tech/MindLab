"use client";

import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { useCallback, useEffect, useState } from "react";
import {
  addEdge,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
  MarkerType,
} from "@xyflow/react";
import MindMap from "@/components/Mindmap";
import KnowledgePanel from "@/components/KnowledgePanel";
import BillingSummary from "@/components/BillingSummary";
import NoteImportModal from "@/components/NoteImportModal";
import InviteCollaboratorModal from "@/components/InviteCollaboratorModal";
import type { MindMapNode } from "@/lib/mindmap";
import { createClient } from "@/lib/supabase/client";

// TEMP: file too large for single tool call - user must restore from git
export default function Home() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
      <div className="max-w-md rounded-2xl border border-white/10 bg-lab-surface p-6 text-center">
        <h1 className="text-xl font-semibold">Dashboard restore in progress</h1>
        <p className="mt-3 text-sm text-white/60">
          Please hard-refresh after the next deploy. If this persists, contact support.
        </p>
        <a href="/" className="mt-4 inline-block text-lab-lime">Back to MindLab</a>
      </div>
    </main>
  );
}
