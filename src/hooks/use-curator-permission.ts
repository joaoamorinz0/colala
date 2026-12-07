"use client";

import { useQuery } from "@tanstack/react-query";
import { useSupabase } from "@/providers/supabase-provider";
import { fetchMyCurations } from "@/services/curators.service";

/**
 * Se o usuário logado pode editar esta curadoria: só owner/editor dela
 * mesma (`my_curations()`), nunca por ser admin — admin edita pelo
 * painel /admin, não pelo FAB da página pública.
 */
export function useCuratorPermission(collaboratorId: string) {
  const { client, user } = useSupabase();

  const query = useQuery({
    queryKey: ["my-curations", user?.id],
    queryFn: async () => {
      if (!client || !user) return [];
      return fetchMyCurations();
    },
    enabled: Boolean(client) && Boolean(user),
  });

  const canManage =
    query.data?.some((c) => c.collaborator_id === collaboratorId) ?? false;

  return { canManage, isLoading: query.isLoading };
}
