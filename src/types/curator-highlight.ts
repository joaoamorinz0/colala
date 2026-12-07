export type CuratorHighlightKind = "event" | "place" | "post" | "note";

export type CuratorHighlight = {
  id: string;
  collaborator_id: string;
  kind: CuratorHighlightKind;
  label: string | null;
  note: string | null;
  sort_order: number;
  visible_from: string | null;
  visible_until: string | null;
  event: {
    id: string;
    name: string;
    cover_image: string | null;
    start_date: string;
    is_free: boolean;
    price: number | null;
  } | null;
  place: { id: string; name: string; cover_image: string | null } | null;
  post: { id: string; title: string; image_url: string | null } | null;
};
