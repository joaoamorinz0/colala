"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Upload, X } from "lucide-react";
import { Navbar } from "@/components/navigation/navbar";
import { APP_SHELL, PAGE_X, SECTION_GAP } from "@/constants/design";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";
import { FONT_OPTIONS } from "@/lib/font-catalog";
import { getAccessibleBrandColor } from "@/lib/color-contrast";
import { cropToAspect } from "@/lib/image-compress";
import { curatorEditProfileSchema } from "@/lib/validators/curator";
import {
  removeCuratorImage,
  updateCollaboratorProfile,
  uploadCuratorImage,
} from "@/services/curators.service";
import type { Collaborator } from "@/types/collaborator";

const COLOR_PRESETS = [
  { label: "Coral", value: "#E07455" },
  { label: "Rosa", value: "#D6467E" },
  { label: "Roxo", value: "#7B4FE0" },
  { label: "Azul", value: "#3E6FE0" },
  { label: "Verde-azulado", value: "#1E9E8C" },
  { label: "Verde", value: "#3C9A4A" },
  { label: "Âmbar", value: "#D69A1E" },
  { label: "Grafite", value: "#4A443F" },
];

const LAYOUT_OPTIONS = [
  { value: "magazine", label: "Revista", description: "Capa grande, visual" },
  { value: "journal", label: "Diário", description: "Foco no texto" },
  { value: "guide", label: "Guia", description: "Listas e destaques" },
] as const;

const MAX_AREAS = 5;

type FormState = {
  name: string;
  tagline: string;
  about: string;
  areas: string[];
  coverImage: string | null;
  avatarImage: string | null;
  instagram: string;
  website_url: string;
  cor_primaria: string;
  font_family: string;
  layout_theme: "magazine" | "journal" | "guide";
};

function toFormState(curator: Collaborator): FormState {
  return {
    name: curator.name ?? curator.nome ?? "",
    tagline: curator.tagline ?? "",
    about: curator.about ?? "",
    areas: curator.areas ?? [],
    coverImage: curator.cover_image ?? null,
    avatarImage: curator.avatar_url ?? null,
    instagram: (curator.instagram ?? "").replace(/^@/, ""),
    website_url: curator.website_url ?? "",
    cor_primaria: curator.cor_primaria || "#E07455",
    font_family: curator.font_family ?? "inter",
    layout_theme: curator.layout_theme ?? "magazine",
  };
}

export function EditProfileClient({ curator }: { curator: Collaborator }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();

  const initial = useMemo(() => toFormState(curator), [curator]);
  const [form, setForm] = useState<FormState>(initial);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [newArea, setNewArea] = useState("");
  const [error, setError] = useState<string | null>(null);

  const dirty = useMemo(() => {
    return (
      JSON.stringify(form) !== JSON.stringify(initial) ||
      coverFile !== null ||
      avatarFile !== null
    );
  }, [form, initial, coverFile, avatarFile]);

  // Avisa antes de recarregar/fechar a aba com alterações não salvas.
  useEffect(() => {
    if (!dirty) return;
    function onBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  function goBack() {
    if (dirty && !window.confirm("Descartar as alterações não salvas?")) {
      return;
    }
    router.push(`/curadoria/${curator.slug}` as never);
  }

  const backUrl = `/curadoria/${curator.slug}`;

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const contrastOk = useMemo(
    () => getAccessibleBrandColor(form.cor_primaria) === form.cor_primaria,
    [form.cor_primaria],
  );

  const mutation = useMutation({
    mutationFn: async () => {
      let finalCoverUrl = form.coverImage;
      const oldCover = curator.cover_image;
      if (coverFile) {
        const cropped = await cropToAspect(coverFile, 16 / 9);
        finalCoverUrl = await uploadCuratorImage(curator.id, cropped, "cover");
      }
      let finalAvatarUrl = form.avatarImage;
      const oldAvatar = curator.avatar_url;
      if (avatarFile) {
        const cropped = await cropToAspect(avatarFile, 1);
        finalAvatarUrl = await uploadCuratorImage(
          curator.id,
          cropped,
          "avatar",
        );
      }

      const instagramNormalized = form.instagram.trim().replace(/^@/, "");

      const parsed = curatorEditProfileSchema.safeParse({
        name: form.name.trim(),
        tagline: form.tagline.trim(),
        about: form.about.trim(),
        areas: form.areas,
        cover_image: finalCoverUrl,
        avatar_url: finalAvatarUrl,
        instagram: instagramNormalized,
        website_url: form.website_url.trim(),
        cor_primaria: form.cor_primaria,
        font_family: form.font_family,
        layout_theme: form.layout_theme,
      });
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
      }

      await updateCollaboratorProfile(curator.id, {
        name: parsed.data.name,
        tagline: parsed.data.tagline || null,
        about: parsed.data.about || null,
        areas: parsed.data.areas,
        cover_image: finalCoverUrl || null,
        avatar_url: finalAvatarUrl || null,
        instagram: instagramNormalized || null,
        website_url: parsed.data.website_url || null,
        cor_primaria: form.cor_primaria,
        font_family: form.font_family,
        layout_theme: form.layout_theme,
      });

      if (coverFile && oldCover && oldCover !== finalCoverUrl) {
        await removeCuratorImage(oldCover);
      }
      if (avatarFile && oldAvatar && oldAvatar !== finalAvatarUrl) {
        await removeCuratorImage(oldAvatar);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["curator", curator.slug] });
      queryClient.invalidateQueries({ queryKey: ["discover-curators"] });
      toast.show("Perfil atualizado", "success");
      router.push(backUrl as never);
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
    <div className={cn(APP_SHELL, "relative min-h-dvh bg-[#F6F2EC]")}>
      <div
        className={cn(PAGE_X, SECTION_GAP, "mx-auto pt-6 pb-36 md:max-w-2xl")}
      >
        <div className="flex items-center justify-between">
          <h1 className="text-[22px] font-extrabold text-[#241F1C]">
            Editar perfil
          </h1>
          <button
            type="button"
            onClick={goBack}
            aria-label="Fechar"
            className="flex size-9 items-center justify-center rounded-full bg-white text-[#241F1C]"
          >
            <X className="size-5" />
          </button>
        </div>

        {error && (
          <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* Prévia ao vivo */}
        <div className="overflow-hidden rounded-[20px] bg-white">
          <div
            className="h-24 w-full"
            style={{
              backgroundImage: form.coverImage
                ? `url(${form.coverImage})`
                : undefined,
              backgroundColor: form.coverImage ? undefined : form.cor_primaria,
              backgroundSize: "cover",
              backgroundPosition: "center",
            }}
          />
          <div className="flex items-center gap-3 p-4">
            {form.avatarImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={form.avatarImage}
                alt="Avatar"
                className="-mt-8 size-16 rounded-full border-4 border-white object-cover"
              />
            ) : (
              <div className="-mt-8 size-16 rounded-full border-4 border-white bg-[#EDE6DC]" />
            )}
            <div>
              <p className="text-base font-extrabold text-[#241F1C]">
                {form.name || "Nome de exibição"}
              </p>
              <p className="text-sm text-[#6B625B]">
                {form.tagline || "Frase de apresentação"}
              </p>
            </div>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            mutation.mutate();
          }}
          className="space-y-5"
        >
          {/* Avatar */}
          <Field label="Foto de perfil">
            <div className="flex items-center gap-3">
              {form.avatarImage && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={form.avatarImage}
                  alt="Avatar"
                  className="size-16 rounded-full object-cover"
                />
              )}
              <UploadButton
                label="Trocar foto"
                onFile={(file) => {
                  setAvatarFile(file);
                  update("avatarImage", URL.createObjectURL(file));
                }}
              />
            </div>
          </Field>

          {/* Capa */}
          <Field label="Capa">
            {form.coverImage && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={form.coverImage}
                alt="Capa"
                className="mt-2 mb-2 h-28 w-full rounded-lg object-cover"
              />
            )}
            <div className="flex gap-2">
              <UploadButton
                label="Trocar capa"
                onFile={(file) => {
                  setCoverFile(file);
                  update("coverImage", URL.createObjectURL(file));
                }}
              />
              {form.coverImage && (
                <button
                  type="button"
                  onClick={() => {
                    setCoverFile(null);
                    update("coverImage", null);
                  }}
                  className="rounded-lg border border-[#EDE6DC] px-4 py-2 text-sm font-medium text-[#6B625B]"
                >
                  Remover capa
                </button>
              )}
            </div>
          </Field>

          {/* Nome */}
          <Field label="Nome de exibição">
            <input
              value={form.name}
              onChange={(e) => update("name", e.target.value)}
              maxLength={60}
              required
              className={inputClassName}
            />
          </Field>

          {/* Tagline */}
          <Field
            label="Frase de apresentação"
            hint={`${form.tagline.length}/140`}
          >
            <input
              value={form.tagline}
              onChange={(e) => update("tagline", e.target.value)}
              maxLength={140}
              placeholder="O que te define como curadora"
              className={inputClassName}
            />
          </Field>

          {/* Sobre */}
          <Field label="Sobre" hint={`${form.about.length}/1500`}>
            <textarea
              value={form.about}
              onChange={(e) => update("about", e.target.value)}
              maxLength={1500}
              rows={Math.min(
                14,
                Math.max(4, form.about.split("\n").length + 1),
              )}
              placeholder="Conte sua história"
              className={cn(inputClassName, "resize-none whitespace-pre-wrap")}
            />
          </Field>

          {/* Áreas */}
          <Field label={`Áreas (até ${MAX_AREAS})`}>
            <div className="mt-2 flex flex-wrap gap-2">
              {form.areas.map((area) => (
                <span
                  key={area}
                  className="flex items-center gap-1.5 rounded-full bg-[#F6F2EC] px-3 py-1.5 text-sm font-medium text-[#241F1C]"
                >
                  {area}
                  <button
                    type="button"
                    aria-label={`Remover ${area}`}
                    onClick={() =>
                      update(
                        "areas",
                        form.areas.filter((a) => a !== area),
                      )
                    }
                  >
                    <X className="size-3.5" />
                  </button>
                </span>
              ))}
            </div>
            {form.areas.length < MAX_AREAS && (
              <div className="mt-2 flex gap-2">
                <input
                  value={newArea}
                  onChange={(e) => setNewArea(e.target.value)}
                  placeholder="Adicionar área"
                  className={cn(inputClassName, "mt-0")}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      const trimmed = newArea.trim();
                      if (trimmed && !form.areas.includes(trimmed)) {
                        update("areas", [...form.areas, trimmed]);
                      }
                      setNewArea("");
                    }
                  }}
                />
                <button
                  type="button"
                  aria-label="Adicionar área"
                  onClick={() => {
                    const trimmed = newArea.trim();
                    if (trimmed && !form.areas.includes(trimmed)) {
                      update("areas", [...form.areas, trimmed]);
                    }
                    setNewArea("");
                  }}
                  className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-[#EDE6DC] text-[#241F1C]"
                >
                  <Plus className="size-4" />
                </button>
              </div>
            )}
          </Field>

          {/* Instagram */}
          <Field label="Instagram">
            <div className="relative mt-2">
              <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-[#6B625B]">
                @
              </span>
              <input
                value={form.instagram}
                onChange={(e) =>
                  update("instagram", e.target.value.replace(/^@/, ""))
                }
                placeholder="seu.perfil"
                className={cn(inputClassName, "mt-0 pl-8")}
              />
            </div>
          </Field>

          {/* Site */}
          <Field label="Site (opcional)">
            <input
              value={form.website_url}
              onChange={(e) => update("website_url", e.target.value)}
              placeholder="https://..."
              type="url"
              className={inputClassName}
            />
          </Field>

          {/* Cor */}
          <Field label="Cor da curadoria">
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {COLOR_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  aria-label={preset.label}
                  onClick={() => update("cor_primaria", preset.value)}
                  className={cn(
                    "size-9 rounded-full border-2",
                    form.cor_primaria.toLowerCase() ===
                      preset.value.toLowerCase()
                      ? "border-[#241F1C]"
                      : "border-transparent",
                  )}
                  style={{ backgroundColor: preset.value }}
                />
              ))}
              <input
                type="color"
                value={form.cor_primaria}
                onChange={(e) => update("cor_primaria", e.target.value)}
                className="size-9 rounded-full border border-[#EDE6DC]"
                aria-label="Cor personalizada"
              />
            </div>
            {!contrastOk && (
              <p className="mt-2 text-xs text-amber-700">
                Essa cor tem pouco contraste com texto branco. Considere um tom
                mais escuro.
              </p>
            )}
          </Field>

          {/* Fonte */}
          <Field label="Fonte">
            <select
              value={form.font_family}
              onChange={(e) => update("font_family", e.target.value)}
              className={inputClassName}
            >
              {FONT_OPTIONS.map((font) => (
                <option key={font.id} value={font.id}>
                  {font.displayName}
                </option>
              ))}
            </select>
          </Field>

          {/* Estilo da página */}
          <Field label="Estilo da página">
            <div className="mt-2 grid grid-cols-3 gap-2">
              {LAYOUT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => update("layout_theme", opt.value)}
                  className={cn(
                    "rounded-lg border p-3 text-left",
                    form.layout_theme === opt.value
                      ? "border-[#241F1C] bg-[#F6F2EC]"
                      : "border-[#EDE6DC]",
                  )}
                >
                  <p className="text-sm font-bold text-[#241F1C]">
                    {opt.label}
                  </p>
                  <p className="text-xs text-[#6B625B]">{opt.description}</p>
                </button>
              ))}
            </div>
          </Field>
        </form>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[#EDE6DC] bg-white p-4">
        <div className={cn("mx-auto", "md:max-w-2xl")}>
          <button
            type="button"
            disabled={!dirty || !form.name.trim() || mutation.isPending}
            onClick={() => {
              setError(null);
              mutation.mutate();
            }}
            className="bg-primary text-primary-foreground flex h-12 w-full items-center justify-center gap-2 rounded-full font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50"
          >
            {mutation.isPending ? "Salvando..." : "Salvar"}
          </button>
        </div>
      </div>

      <Navbar />
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <div className="flex items-center justify-between">
        <label className="block text-sm font-medium text-[#241F1C]">
          {label}
        </label>
        {hint && <span className="text-xs text-[#6B625B]">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function UploadButton({
  label,
  onFile,
}: {
  label: string;
  onFile: (file: File) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <label className="border-muted-foreground/25 hover:border-primary hover:bg-primary/5 flex cursor-pointer items-center gap-2 rounded-lg border-2 border-dashed px-4 py-3 transition-colors">
      <Upload size={16} className="text-muted-foreground" />
      <span className="text-foreground text-sm font-medium">{label}</span>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
        }}
      />
    </label>
  );
}
