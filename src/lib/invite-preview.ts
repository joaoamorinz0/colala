import { createSupabaseServerClient } from "@/lib/supabase/server";
import { formatEventDateLabel } from "@/lib/event-format";
import type { Event } from "@/types/event";

export type InviteView = {
  ownerName: string | null;
  name: string;
  event: Pick<Event, "name" | "category" | "cover_image" | "place"> | null;
  when: string | null;
  where: string | null;
  coverImage: string | null;
};

/** Prévia pública do convite (servidor): só o que a RPC e eventos/lugares publicados expõem. */
export async function getInviteView(token: string): Promise<InviteView | null> {
  const client = createSupabaseServerClient();
  if (!client) return null;
  const { data } = await client.rpc("preview_plan_invite", { p_token: token });
  const invite = (data as Record<string, unknown>[] | null)?.[0];
  if (!invite) return null;
  const ownerName =
    ((invite.owner_name as string | null) ?? "").split(" ")[0] || null;

  if (invite.event_id) {
    const { data: e } = await client
      .from("events")
      .select(
        "*, category:categories(id, name, icon, slug, color), place:places(name)",
      )
      .eq("id", invite.event_id as string)
      .maybeSingle();
    if (!e) return null;
    const event = e as unknown as Event;
    return {
      ownerName,
      name: event.name,
      event,
      when: formatEventDateLabel(event),
      where: event.place?.name ?? event.location_name,
      coverImage: event.cover_image,
    };
  }
  const { data: p } = await client
    .from("places")
    .select("name, address, cover_image")
    .eq("id", invite.place_id as string)
    .maybeSingle();
  if (!p) return null;
  return {
    ownerName,
    name: p.name as string,
    event: null,
    when: null,
    where: (p.address as string | null) ?? null,
    coverImage: (p.cover_image as string | null) ?? null,
  };
}
