import { z } from "zod";

export const curatorPostSchema = z.object({
  title: z.string().trim().min(2, "Dê um título curto pro post.").max(120),
  body: z.string().trim().min(1, "Escreva alguma coisa.").max(2000),
  image_url: z.string().trim().url().optional().nullable().or(z.literal("")),
  is_featured: z.boolean(),
});

export const curatorHighlightSchema = z
  .object({
    kind: z.enum(["event", "place", "post", "note"]),
    event_id: z.string().uuid().optional().nullable().or(z.literal("")),
    place_id: z.string().uuid().optional().nullable().or(z.literal("")),
    post_id: z.string().uuid().optional().nullable().or(z.literal("")),
    label: z.string().trim().max(60).optional().nullable().or(z.literal("")),
    note: z.string().trim().max(400).optional().nullable().or(z.literal("")),
    visible_from: z.string().optional().nullable().or(z.literal("")),
    visible_until: z.string().optional().nullable().or(z.literal("")),
  })
  .refine((data) => data.kind !== "event" || Boolean(data.event_id), {
    message: "Escolha um evento.",
    path: ["event_id"],
  })
  .refine((data) => data.kind !== "place" || Boolean(data.place_id), {
    message: "Escolha um lugar.",
    path: ["place_id"],
  })
  .refine((data) => data.kind !== "post" || Boolean(data.post_id), {
    message: "Escolha uma publicação.",
    path: ["post_id"],
  })
  .refine((data) => data.kind !== "note" || Boolean(data.note?.trim()), {
    message: "Escreva o recado.",
    path: ["note"],
  });

export const curatorProfileSchema = z.object({
  tagline: z.string().trim().max(140).optional().nullable().or(z.literal("")),
  about: z.string().trim().max(1500).optional().nullable().or(z.literal("")),
  areas: z.array(z.string().trim().min(1)).max(10),
  cover_image: z.string().trim().url().optional().nullable().or(z.literal("")),
  avatar_url: z.string().trim().url().optional().nullable().or(z.literal("")),
  cor_primaria: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Use uma cor no formato #RRGGBB."),
  font_family: z.string().trim().optional().nullable(),
  layout_theme: z.enum(["magazine", "journal", "guide"]),
});

/** Validação completa do formulário /curadoria/[slug]/editar. */
export const curatorEditProfileSchema = z.object({
  name: z.string().trim().min(1, "Digite o nome de exibição.").max(60),
  tagline: z.string().trim().max(140).optional().nullable().or(z.literal("")),
  about: z.string().trim().max(1500).optional().nullable().or(z.literal("")),
  areas: z.array(z.string().trim().min(1)).max(5, "No máximo 5 áreas."),
  cover_image: z.string().trim().url().optional().nullable().or(z.literal("")),
  avatar_url: z.string().trim().url().optional().nullable().or(z.literal("")),
  instagram: z
    .string()
    .trim()
    .max(30)
    .regex(/^[a-zA-Z0-9._]*$/, "Use só letras, números, pontos e underline.")
    .optional()
    .nullable()
    .or(z.literal("")),
  website_url: z
    .string()
    .trim()
    .url("Digite uma URL válida.")
    .optional()
    .nullable()
    .or(z.literal("")),
  cor_primaria: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Use uma cor no formato #RRGGBB."),
  font_family: z.string().trim().optional().nullable(),
  layout_theme: z.enum(["magazine", "journal", "guide"]),
});
