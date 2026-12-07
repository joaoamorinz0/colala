"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Upload } from "lucide-react";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useToast } from "@/components/ui/toast";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { uploadImage } from "@/services/admin.service";
import { FONT_OPTIONS } from "@/lib/font-catalog";
import { curatorProfileSchema } from "@/lib/validators/curator";
import { updateCollaboratorProfile } from "@/services/curators.service";
import type { Collaborator } from "@/types/collaborator";

type EditProfileSheetProps = {
  open: boolean;
  onClose: () => void;
  curator: Collaborator;
};

const LAYOUT_OPTIONS = [
  { value: "magazine", label: "Revista" },
  { value: "journal", label: "Diário" },
  { value: "guide", label: "Guia" },
] as const;

export function EditProfileSheet({
  open,
  onClose,
  curator,
}: EditProfileSheetProps) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [tagline, setTagline] = useState(curator.tagline ?? "");
  const [about, setAbout] = useState(curator.about ?? "");
  const [areasText, setAreasText] = useState((curator.areas ?? []).join(", "));
  const [coverImage, setCoverImage] = useState<File | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(
    curator.cover_image ?? null,
  );
  const [avatarImage, setAvatarImage] = useState<File | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(
    curator.avatar_url ?? null,
  );
  const [color, setColor] = useState(curator.cor_primaria || "#E07455");
  const [fontFamily, setFontFamily] = useState(curator.font_family ?? "inter");
  const [layoutTheme, setLayoutTheme] = useState<
    "magazine" | "journal" | "guide"
  >(curator.layout_theme ?? "magazine");
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async () => {
      const client = createSupabaseBrowserClient();
      if (!client) throw new Error("Supabase não configurado");

      let finalCoverUrl = coverUrl;
      if (coverImage) {
        finalCoverUrl = await uploadImage(
          client,
          coverImage,
          "curators",
          curator.id,
        );
      }
      let finalAvatarUrl = avatarUrl;
      if (avatarImage) {
        finalAvatarUrl = await uploadImage(
          client,
          avatarImage,
          "curators",
          curator.id,
        );
      }

      const areas = areasText
        .split(",")
        .map((a) => a.trim())
        .filter(Boolean);

      const parsed = curatorProfileSchema.safeParse({
        tagline: tagline.trim(),
        about: about.trim(),
        areas,
        cover_image: finalCoverUrl,
        avatar_url: finalAvatarUrl,
        cor_primaria: color,
        font_family: fontFamily,
        layout_theme: layoutTheme,
      });
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
      }

      await updateCollaboratorProfile(curator.id, {
        tagline: parsed.data.tagline || null,
        about: parsed.data.about || null,
        areas,
        cover_image: finalCoverUrl || null,
        avatar_url: finalAvatarUrl || null,
        cor_primaria: color,
        font_family: fontFamily,
        layout_theme: layoutTheme,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["curator", curator.slug] });
      toast.show("Perfil atualizado.", "success");
      onClose();
      // shortcut: página pública usa dados de server component; atualização
      // completa só aparece após recarregar a página.
      window.location.reload();
    },
    onError: (err) => {
      const message =
        err instanceof Error ? err.message : "Erro ao salvar o perfil";
      setError(message);
      toast.show(message, "error");
    },
  });

  const inputClassName =
    "border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring mt-2 w-full rounded-lg border px-4 py-2 focus-visible:ring-2 focus-visible:outline-none";

  return (
    <ResponsiveSheet open={open} onClose={onClose} title="Editar perfil">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          mutation.mutate();
        }}
      >
        {error && (
          <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="mb-4">
          <label className="text-foreground block text-sm font-medium">
            Frase de efeito (tagline)
          </label>
          <input
            value={tagline}
            onChange={(e) => setTagline(e.target.value)}
            maxLength={140}
            placeholder="O que te define como curadora"
            className={inputClassName}
          />
        </div>

        <div className="mb-4">
          <label className="text-foreground block text-sm font-medium">
            Sobre
          </label>
          <textarea
            value={about}
            onChange={(e) => setAbout(e.target.value)}
            rows={4}
            placeholder="Conte sua história"
            className={inputClassName}
          />
        </div>

        <div className="mb-4">
          <label className="text-foreground block text-sm font-medium">
            Áreas (separadas por vírgula)
          </label>
          <input
            value={areasText}
            onChange={(e) => setAreasText(e.target.value)}
            placeholder="Gastronomia, vida noturna, cultura"
            className={inputClassName}
          />
        </div>

        <div className="mb-4">
          <label className="text-foreground block text-sm font-medium">
            Capa
          </label>
          {coverUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={coverUrl}
              alt="Capa"
              className="mt-2 mb-2 h-28 w-full rounded-lg object-cover"
            />
          )}
          <label className="border-muted-foreground/25 hover:border-primary hover:bg-primary/5 flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed px-6 py-4 transition-colors">
            <Upload size={18} className="text-muted-foreground" />
            <span className="text-foreground text-sm font-medium">
              Trocar capa
            </span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  setCoverImage(file);
                  setCoverUrl(URL.createObjectURL(file));
                }
              }}
            />
          </label>
        </div>

        <div className="mb-4">
          <label className="text-foreground block text-sm font-medium">
            Avatar
          </label>
          <div className="mt-2 flex items-center gap-3">
            {avatarUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarUrl}
                alt="Avatar"
                className="size-16 rounded-full object-cover"
              />
            )}
            <label className="border-muted-foreground/25 hover:border-primary hover:bg-primary/5 flex cursor-pointer items-center gap-2 rounded-lg border-2 border-dashed px-4 py-3 transition-colors">
              <Upload size={16} className="text-muted-foreground" />
              <span className="text-foreground text-sm font-medium">
                Trocar avatar
              </span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    setAvatarImage(file);
                    setAvatarUrl(URL.createObjectURL(file));
                  }
                }}
              />
            </label>
          </div>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-4">
          <div>
            <label className="text-foreground block text-sm font-medium">
              Cor principal
            </label>
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="border-input mt-2 h-10 w-full rounded-lg border"
            />
          </div>
          <div>
            <label className="text-foreground block text-sm font-medium">
              Fonte
            </label>
            <select
              value={fontFamily}
              onChange={(e) => setFontFamily(e.target.value)}
              className={inputClassName}
            >
              {FONT_OPTIONS.map((font) => (
                <option key={font.id} value={font.id}>
                  {font.displayName}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mb-6">
          <label className="text-foreground block text-sm font-medium">
            Estilo da página
          </label>
          <select
            value={layoutTheme}
            onChange={(e) =>
              setLayoutTheme(e.target.value as typeof layoutTheme)
            }
            className={inputClassName}
          >
            {LAYOUT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="submit"
          disabled={mutation.isPending}
          className="bg-primary text-primary-foreground hover:bg-primary/90 flex w-full items-center justify-center gap-2 rounded-lg px-6 py-3 font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
        >
          {mutation.isPending ? "Salvando..." : "Salvar perfil"}
        </button>
      </form>
    </ResponsiveSheet>
  );
}
