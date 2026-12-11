"use client";

import { useEffect, useRef, useState } from "react";
import type { Edge, Node } from "@xyflow/react";
import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";

type PresencePayload = {
  userId?: unknown;
  email?: unknown;
};

type WorkspacePresence = {
  mapId: string;
  collaboratorCount: number;
  activeEmails: string[];
};

type UseWorkspaceCollabArgs = {
  mapId: string | null;
  userId: string | null;
  userEmail: string | null;
  nodes: Node[];
  edges: Edge[];
  setNodes: (nodes: Node[]) => void;
  setEdges: (edges: Edge[]) => void;
  getSupabase: () => SupabaseClient;
};

export function useWorkspaceCollab({
  mapId,
  userId,
  userEmail,
  nodes,
  edges,
  setNodes,
  setEdges,
  getSupabase,
}: UseWorkspaceCollabArgs) {
  const [workspacePresence, setWorkspacePresence] = useState<WorkspacePresence | null>(
    null
  );
  const skipNextBroadcastRef = useRef(false);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const broadcastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!mapId || !userId) return;

    const channel = getSupabase().channel(`workspace-collab:${mapId}`, {
      config: {
        presence: { key: userId },
        broadcast: { self: false },
      },
    });
    channelRef.current = channel;

    const updateActiveCollaborators = () => {
      const presenceState = channel.presenceState() as Record<string, PresencePayload[]>;
      const others = Object.values(presenceState)
        .flat()
        .filter((p) => typeof p.userId === "string" && p.userId !== userId);
      const emails = [
        ...new Set(
          others
            .map((p) => (typeof p.email === "string" ? p.email : null))
            .filter((e): e is string => Boolean(e))
        ),
      ];
      setWorkspacePresence({
        mapId,
        collaboratorCount: others.length,
        activeEmails: emails,
      });
    };

    channel
      .on("presence", { event: "sync" }, updateActiveCollaborators)
      .on("presence", { event: "join" }, updateActiveCollaborators)
      .on("presence", { event: "leave" }, updateActiveCollaborators)
      .on("broadcast", { event: "map_sync" }, ({ payload }) => {
        const data = payload as {
          userId?: string;
          nodes?: Node[];
          edges?: Edge[];
        };
        if (!data || data.userId === userId) return;
        if (!Array.isArray(data.nodes) || !Array.isArray(data.edges)) return;
        skipNextBroadcastRef.current = true;
        setNodes(data.nodes);
        setEdges(data.edges);
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          const response = await channel.track({
            userId,
            email: userEmail,
          });
          if (response !== "ok") {
            console.error("Could not publish workspace presence:", response);
          }
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          console.error("Workspace presence connection failed:", status);
        }
      });

    return () => {
      channelRef.current = null;
      if (broadcastTimerRef.current) {
        clearTimeout(broadcastTimerRef.current);
        broadcastTimerRef.current = null;
      }
      void getSupabase().removeChannel(channel);
    };
  }, [mapId, userId, userEmail, setNodes, setEdges, getSupabase]);

  useEffect(() => {
    if (!mapId || !userId || !channelRef.current) return;
    if (skipNextBroadcastRef.current) {
      skipNextBroadcastRef.current = false;
      return;
    }
    if (broadcastTimerRef.current) clearTimeout(broadcastTimerRef.current);
    broadcastTimerRef.current = setTimeout(() => {
      const channel = channelRef.current;
      if (!channel) return;
      void channel.send({
        type: "broadcast",
        event: "map_sync",
        payload: {
          userId,
          nodes,
          edges,
        },
      });
    }, 350);
    return () => {
      if (broadcastTimerRef.current) {
        clearTimeout(broadcastTimerRef.current);
        broadcastTimerRef.current = null;
      }
    };
  }, [nodes, edges, mapId, userId]);

  return { workspacePresence };
}
