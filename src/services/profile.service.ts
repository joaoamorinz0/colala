import type { createSupabaseBrowserClient } from "@/lib/supabase";
import type { Profile } from "@/types/profile";
import { compressImage } from "@/lib/image-compress";

type SupabaseBrowserClient = NonNullable<
  ReturnType<typeof createSupabaseBrowserClient>
>;

const PROFILE_SELECT_COLUMNS = `
  id,
  name,
  username,
  avatar_url,
  cover_image,
  bio,
  city,
  instagram,
  show_city,
  show_instagram,
  onboarded_at,
  created_at,
  updated_at
`;

export async function fetchProfile(
  client: SupabaseBrowserClient,
  userId: string,
): Promise<Profile | null> {
  const { data, error } = await client
    .from("profiles")
    .select(PROFILE_SELECT_COLUMNS)
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    console.error("Erro ao carregar perfil:", error.message);
    throw error;
  }

  return data || null;
}

/**
 * Perfil do usuário logado. O banco cria a linha no cadastro (trigger
 * handle_new_user); o insert cobre contas que ficaram sem ela, com um apelido
 * neutro que não expõe o e-mail.
 */
export async function ensureProfile(
  client: SupabaseBrowserClient,
  userId: string,
): Promise<Profile> {
  const found = await fetchProfile(client, userId);
  if (found) return found;

  const { error } = await client.from("profiles").upsert(
    {
      id: userId,
      username: `user_${userId.replaceAll("-", "").slice(0, 12)}`,
    },
    { onConflict: "id", ignoreDuplicates: true },
  );

  if (error) {
    console.error("Erro ao criar perfil:", error.message);
    throw error;
  }

  const created = await fetchProfile(client, userId);
  if (!created) throw new Error("Perfil não encontrado");
  return created;
}

export async function isUsernameAvailable(
  client: SupabaseBrowserClient,
  username: string,
): Promise<boolean> {
  const { data, error } = await client.rpc("is_username_available", {
    p_username: username,
  });

  if (error) throw error;
  return data === true;
}

/** Mensagem para quem está salvando o perfil; nunca expõe o erro do banco. */
export function profileErrorMessage(error: unknown): string {
  const { code, message = "" } = (error ?? {}) as {
    code?: string;
    message?: string;
  };

  if (code === "23505") return "Esse já tem dono. Vamos tentar outro?";
  if (message.includes("username_not_allowed"))
    return "Esse apelido não pode ser usado. Vamos tentar outro?";
  return "Não deu para salvar agora. Confira sua conexão e tente de novo.";
}

export async function updateProfile(
  client: SupabaseBrowserClient,
  userId: string,
  profile: Partial<Omit<Profile, "id" | "created_at" | "updated_at">>,
): Promise<Profile> {
  const { data, error } = await client
    .from("profiles")
    .update(profile)
    .eq("id", userId)
    .select(PROFILE_SELECT_COLUMNS)
    .single();

  if (error) {
    console.error("Erro ao atualizar perfil:", error.message);
    throw error;
  }

  return data;
}

export async function searchProfiles(
  client: SupabaseBrowserClient,
  query: string,
  limit: number = 10,
): Promise<Profile[]> {
  const trimmed = query.trim();

  if (!trimmed) {
    return [];
  }

  const { data, error } = await client
    .from("profiles")
    .select(PROFILE_SELECT_COLUMNS)
    .or(`name.ilike.%${trimmed}%,username.ilike.%${trimmed}%`)
    .order("username", { ascending: true })
    .limit(limit);

  if (error) {
    console.error("Erro ao buscar perfis:", error.message);
    throw error;
  }

  return (data ?? []) as Profile[];
}

export async function fetchProfileReviewStats(
  client: SupabaseBrowserClient,
  userId: string,
): Promise<{ reviewCount: number; reviewedPlaceCount: number }> {
  const { data, error } = await client
    .from("reviews")
    .select("id,place_id")
    .eq("user_id", userId);

  if (error) {
    console.error("Erro ao carregar avaliações do perfil:", error.message);
    throw error;
  }

  const reviews = data ?? [];
  const reviewedPlaceCount = new Set(reviews.map((review) => review.place_id))
    .size;

  return {
    reviewCount: reviews.length,
    reviewedPlaceCount,
  };
}

export async function uploadProfileAvatar(
  client: SupabaseBrowserClient,
  userId: string,
  file: File,
  bucket: string = "avatars",
): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Selecione um arquivo de imagem.");
  }
  const compressed = await compressImage(file);
  const ext = compressed.name.split(".").pop()?.toLowerCase() || "jpg";
  const baseName =
    compressed.name
      .replace(/\.[a-zA-Z0-9]+$/, "")
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || "foto";
  const filePath = `${userId}/${Date.now()}-${baseName}.${ext}`;
  const { error, data } = await client.storage
    .from(bucket)
    .upload(filePath, compressed, {
      upsert: true,
      contentType: compressed.type,
    });

  if (error) {
    throw new Error(`Erro ao fazer upload do avatar: ${error.message}`);
  }

  const { data: publicUrl } = client.storage
    .from(bucket)
    .getPublicUrl(data.path);
  return publicUrl.publicUrl;
}

/** Apaga do Storage uma foto própria que deixou de ser usada. */
export async function deleteStoredAvatar(
  client: SupabaseBrowserClient,
  userId: string,
  url: string | null,
) {
  // Fotos externas (ex.: Google) não estão no bucket.
  const path = url?.split("/storage/v1/object/public/avatars/")[1];
  if (!path?.startsWith(`${userId}/`)) return;

  const { error } = await client.storage
    .from("avatars")
    .remove([decodeURIComponent(path)]);
  if (error) console.error("Erro ao apagar foto antiga:", error.message);
}

export async function updateUserMetadata(
  client: SupabaseBrowserClient,
  metadata: Record<string, string | null>,
) {
  const { data, error } = await client.auth.updateUser({ data: metadata });

  if (error) {
    console.error("Erro ao atualizar user metadata:", error.message);
    throw error;
  }

  return data;
}

export type ProfileStats = {
  visitedPlaceCount: number;
  reviewedPlaceCount: number;
  favoritesCount: number;
  reviewCount: number;
};

/**
 * Estatísticas do card de perfil:
 * - Lugares visitados: place_id distintos na união de reviews e visit_intents.
 * - Favoritos: count(favorites).
 * - Avaliações: count(reviews).
 */
export async function fetchProfileStats(
  client: SupabaseBrowserClient,
  userId: string,
): Promise<ProfileStats> {
  const [reviewsResult, favoritesResult, visitIntentsResult] =
    await Promise.all([
      client.from("reviews").select("place_id").eq("user_id", userId),
      client
        .from("favorites")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId),
      client.from("visit_intents").select("place_id").eq("user_id", userId),
    ]);

  if (reviewsResult.error) {
    console.error(
      "[profile-stats] Erro ao carregar avaliações:",
      reviewsResult.error.message,
    );
    throw reviewsResult.error;
  }

  if (favoritesResult.error) {
    console.error(
      "[profile-stats] Erro ao carregar favoritos:",
      favoritesResult.error.message,
    );
    throw favoritesResult.error;
  }

  if (visitIntentsResult.error) {
    console.error(
      "[profile-stats] Erro ao carregar intenções de visita:",
      visitIntentsResult.error.message,
    );
    throw visitIntentsResult.error;
  }

  const reviewedPlaceIds = (reviewsResult.data ?? []).map(
    (row) => row.place_id,
  );
  const intendedPlaceIds = (visitIntentsResult.data ?? []).map(
    (row) => row.place_id,
  );

  const visitedPlaceCount = new Set([...reviewedPlaceIds, ...intendedPlaceIds])
    .size;

  return {
    visitedPlaceCount,
    reviewedPlaceCount: new Set(reviewedPlaceIds).size,
    favoritesCount: favoritesResult.count ?? 0,
    reviewCount: (reviewsResult.data ?? []).length,
  };
}
