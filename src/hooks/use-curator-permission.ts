"use client";

import { useQuery } from "@tanstack/react-query";
import { useSupabase } from "@/providers/supabase-provider";
import { fetchMyCurations } from "@/services/curators.service";

/** Se o usuário logado pode editar esta curadoria (owner/editor da curadoria ou admin). */
export function useCuratorPermission(collaboratorId: string) {
  const { client, user } = useSupabase();

  const query = useQuery({
    queryKey: ["curator-permission", collaboratorId, user?.id],
    queryFn: async () => {
      if (!client || !user) return false;
      const [curations, adminRes] = await Promise.all([
        fetchMyCurations(),
        client.rpc("is_admin"),
      ]);
      const isAdmin = Boolean(adminRes.data);
      return (
        isAdmin || curations.some((c) => c.collaborator_id === collaboratorId)
      );
    },
    enabled: Boolean(user),
  });

  return { canManage: query.data ?? false, isLoading: query.isLoading };
}
