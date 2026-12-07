"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Upload, X } from "lucide-react";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useToast } from "@/components/ui/toast";
import { curatorPostSchema } from "@/lib/validators/curator";
import {
  createCuratorPost,
  removeCuratorImage,
  updateCuratorPost,
  uploadCuratorImage,
  type CuratorPost,
} from "@/services/curators.service";

type AddPostSheetProps = {
  open: boolean;
  onClose: () => void;
  collaboratorId: string;
  initialData?: CuratorPost;
};

export function AddPostSheet({
  open,
  onClose,
  collaboratorId,
  initialData,
}: AddPostSheetProps) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [title, setTitle] = useState(initialData?.title ?? "");
  const [body, setBody] = useState(initialData?.body ?? "");
  const [isFeatured, setIsFeatured] = useState(
    initialData?.is_featured ?? false,
  );
  const [image, setImage] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(
    initialData?.image_url ?? null,
  );
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: async () => {
      let finalImageUrl = imageUrl;
      if (image) {
        finalImageUrl = await uploadCuratorImage(collaboratorId, image);
      }

      const parsed = curatorPostSchema.safeParse({
        title: title.trim(),
        body: body.trim(),
        image_url: finalImageUrl,
        is_featured: isFeatured,
      });
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
      }

      if (initialData) {
        await updateCuratorPost(initialData.id, {
          title: parsed.data.title,
          body: parsed.data.body,
          image_url: finalImageUrl || null,
          is_featured: isFeatured,
        });
        // Imagem trocada: remove a antiga do bucket só depois do update ter dado certo.
        if (
          image &&
          initialData.image_url &&
          initialData.image_url !== finalImageUrl
        ) {
          await removeCuratorImage(initialData.image_url);
        }
      } else {
        await createCuratorPost({
          collaborator_id: collaboratorId,
          title: parsed.data.title,
          body: parsed.data.body,
          image_url: finalImageUrl || null,
          is_featured: isFeatured,
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["curator-painel-posts", collaboratorId],
      });
      queryClient.invalidateQueries({
        queryKey: ["curator-posts", collaboratorId],
      });
      queryClient.invalidateQueries({
        queryKey: ["curator-updates", collaboratorId],
      });
      toast.show(
        "Publicado! Seus seguidores vão ver nas novidades.",
        "success",
      );
      onClose();
    },
    onError: (err) => {
      const message =
        err instanceof Error ? err.message : "Erro ao salvar o post";
      setError(message);
      toast.show(message, "error");
    },
  });

  function handleImageChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      setImage(file);
      setImageUrl(URL.createObjectURL(file));
    }
  }

  const inputClassName =
    "border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring mt-2 w-full rounded-lg border px-4 py-2 focus-visible:ring-2 focus-visible:outline-none";

  return (
    <ResponsiveSheet
      open={open}
      onClose={onClose}
      title={initialData ? "Editar post" : "Escrever no diário"}
    >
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
            Título
          </label>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            placeholder="O que você quer contar?"
            className={inputClassName}
            required
          />
        </div>

        <div className="mb-4">
          <label className="text-foreground block text-sm font-medium">
            Texto
          </label>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={2000}
            rows={6}
            placeholder="Conte como foi, o que recomenda, uma dica..."
            className={inputClassName}
            required
          />
          <p className="text-muted-foreground mt-1 text-right text-xs">
            {body.length}/2000
          </p>
        </div>

        <div className="mb-4">
          <label className="text-foreground block text-sm font-medium">
            Foto (opcional)
          </label>
          {imageUrl && (
            <div className="relative mt-2 mb-3 inline-block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageUrl}
                alt="Preview"
                className="h-32 w-32 rounded-lg object-cover"
              />
              <button
                type="button"
                onClick={() => {
                  setImage(null);
                  setImageUrl(null);
                }}
                className="bg-destructive text-destructive-foreground absolute -top-2 -right-2 rounded-full p-1"
              >
                <X size={16} />
              </button>
            </div>
          )}
          <label className="border-muted-foreground/25 hover:border-primary hover:bg-primary/5 flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed px-6 py-6 transition-colors">
            <Upload size={18} className="text-muted-foreground" />
            <span className="text-foreground text-sm font-medium">
              Adicionar foto
            </span>
            <input
              type="file"
              accept="image/*"
              onChange={handleImageChange}
              className="hidden"
            />
          </label>
        </div>

        <label className="mb-6 flex items-center gap-2 text-sm font-medium text-[#241F1C]">
          <input
            type="checkbox"
            checked={isFeatured}
            onChange={(e) => setIsFeatured(e.target.checked)}
            className="size-4"
          />
          Destacar este post no topo do diário
        </label>

        <button
          type="submit"
          disabled={mutation.isPending}
          className="bg-primary text-primary-foreground hover:bg-primary/90 flex w-full items-center justify-center gap-2 rounded-lg px-6 py-3 font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
        >
          {mutation.isPending
            ? "Publicando..."
            : initialData
              ? "Salvar alterações"
              : "Publicar no diário"}
        </button>
      </form>
    </ResponsiveSheet>
  );
}
