"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { createSupabaseBrowserClient } from "@/lib/supabase";
import { getAllPlaces } from "@/services/admin.service";
import { fetchEvents } from "@/services/events.service";
import { curatorHighlightSchema } from "@/lib/validators/curator";
import {
  createCuratorHighlight,
  fetchCuratorPosts,
  updateCuratorHighlight,
} from "@/services/curators.service";
import type { CuratorHighlight } from "@/types/curator-highlight";

type HighlightKind = "event" | "place" | "post" | "note";

type AddHighlightSheetProps = {
  open: boolean;
  onClose: () => void;
  collaboratorId: string;
  initialData?: CuratorHighlight;
  /** Pré-preenche visible_until (usado pelo "Montar seleção" do painel). */
  defaultVisibleUntil?: Date;
  /** Pré-seleciona o alvo (usado pelo "Destacar" do menu de conteúdo). */
  defaultTarget?: { kind: HighlightKind; id: string };
};

const LABEL_SUGGESTIONS = ["Pra esse fim de semana", "Imperdível", "De graça"];

function toLocalInputValue(date: Date | string | null | undefined): string {
  if (!date) return "";
  const d = typeof date === "string" ? new Date(date) : date;
  if (Number.isNaN(d.getTime())) return "";
  const offset = d.getTimezoneOffset();
  const local = new Date(d.getTime() - offset * 60000);
  return local.toISOString().slice(0, 16);
}

export function AddHighlightSheet({
  open,
  onClose,
  collaboratorId,
  initialData,
  defaultVisibleUntil,
  defaultTarget,
}: AddHighlightSheetProps) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const [kind, setKind] = useState<HighlightKind>(
    initialData?.kind ?? defaultTarget?.kind ?? "note",
  );
  const [eventId, setEventId] = useState(
    initialData?.event?.id ??
      (defaultTarget?.kind === "event" ? defaultTarget.id : ""),
  );
  const [placeId, setPlaceId] = useState(
    initialData?.place?.id ??
      (defaultTarget?.kind === "place" ? defaultTarget.id : ""),
  );
  const [postId, setPostId] = useState(
    initialData?.post?.id ??
      (defaultTarget?.kind === "post" ? defaultTarget.id : ""),
  );
  const [label, setLabel] = useState(initialData?.label ?? "");
  const [note, setNote] = useState(initialData?.note ?? "");
  const [visibleFrom, setVisibleFrom] = useState(
    toLocalInputValue(initialData?.visible_from),
  );
  const [visibleUntil, setVisibleUntil] = useState(
    toLocalInputValue(initialData?.visible_until ?? defaultVisibleUntil),
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setKind(initialData?.kind ?? defaultTarget?.kind ?? "note");
    setEventId(
      initialData?.event?.id ??
        (defaultTarget?.kind === "event" ? defaultTarget.id : ""),
    );
    setPlaceId(
      initialData?.place?.id ??
        (defaultTarget?.kind === "place" ? defaultTarget.id : ""),
    );
    setPostId(
      initialData?.post?.id ??
        (defaultTarget?.kind === "post" ? defaultTarget.id : ""),
    );
    setLabel(initialData?.label ?? "");
    setNote(initialData?.note ?? "");
    setVisibleFrom(toLocalInputValue(initialData?.visible_from));
    setVisibleUntil(
      toLocalInputValue(initialData?.visible_until ?? defaultVisibleUntil),
    );
    setError(null);
  }, [open, initialData, defaultTarget, defaultVisibleUntil]);

  const eventsQuery = useQuery({
    queryKey: ["curator-highlight-events", collaboratorId],
    queryFn: () => fetchEvents({ upcomingOnly: true, limit: 50 }),
    enabled: open && kind === "event",
  });

  const placesQuery = useQuery({
    queryKey: ["curator-highlight-places"],
    queryFn: async () => {
      const client = createSupabaseBrowserClient();
      if (!client) return [];
      return getAllPlaces(client);
    },
    enabled: open && kind === "place",
  });

  const postsQuery = useQuery({
    queryKey: ["curator-highlight-posts", collaboratorId],
    queryFn: () => fetchCuratorPosts(collaboratorId),
    enabled: open && kind === "post",
  });

  const mutation = useMutation({
    mutationFn: async () => {
      const parsed = curatorHighlightSchema.safeParse({
        kind,
        event_id: kind === "event" ? eventId : "",
        place_id: kind === "place" ? placeId : "",
        post_id: kind === "post" ? postId : "",
        label: label.trim(),
        note: note.trim(),
        visible_from: visibleFrom,
        visible_until: visibleUntil,
      });
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? "Dados inválidos");
      }

      const payload = {
        collaborator_id: collaboratorId,
        kind,
        event_id: kind === "event" ? eventId : null,
        place_id: kind === "place" ? placeId : null,
        post_id: kind === "post" ? postId : null,
        label: label.trim() || null,
        note: note.trim() || null,
        visible_from: visibleFrom ? new Date(visibleFrom).toISOString() : null,
        visible_until: visibleUntil
          ? new Date(visibleUntil).toISOString()
          : null,
      };

      if (initialData) {
        await updateCuratorHighlight(initialData.id, payload);
      } else {
        await createCuratorHighlight(payload);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["curator-painel-highlights", collaboratorId],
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
        err instanceof Error ? err.message : "Erro ao salvar o destaque";
      setError(message);
      toast.show(message, "error");
    },
  });

  const inputClassName =
    "border-input bg-background text-foreground placeholder:text-muted-foreground focus-visible:ring-ring mt-2 w-full rounded-lg border px-4 py-2 focus-visible:ring-2 focus-visible:outline-none";

  const kindOptions: Array<{ value: HighlightKind; label: string }> = [
    { value: "event", label: "Evento" },
    { value: "place", label: "Lugar" },
    { value: "post", label: "Publicação" },
    { value: "note", label: "Recado" },
  ];

  return (
    <ResponsiveSheet
      open={open}
      onClose={onClose}
      title={initialData ? "Editar destaque" : "Destacar algo"}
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
            O que você quer destacar?
          </label>
          <div className="mt-2 flex flex-wrap gap-2">
            {kindOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setKind(opt.value)}
                className={cn(
                  "rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
                  kind === opt.value
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border text-muted-foreground hover:bg-muted",
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {kind === "event" && (
          <div className="mb-4">
            <label className="text-foreground block text-sm font-medium">
              Evento
            </label>
            <select
              value={eventId}
              onChange={(e) => setEventId(e.target.value)}
              className={inputClassName}
            >
              <option value="">Selecione um evento</option>
              {(eventsQuery.data ?? []).map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {kind === "place" && (
          <div className="mb-4">
            <label className="text-foreground block text-sm font-medium">
              Lugar
            </label>
            <select
              value={placeId}
              onChange={(e) => setPlaceId(e.target.value)}
              className={inputClassName}
            >
              <option value="">Selecione um lugar</option>
              {(placesQuery.data ?? []).map((pl) => (
                <option key={pl.id} value={pl.id}>
                  {pl.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {kind === "post" && (
          <div className="mb-4">
            <label className="text-foreground block text-sm font-medium">
              Publicação do diário
            </label>
            <select
              value={postId}
              onChange={(e) => setPostId(e.target.value)}
              className={inputClassName}
            >
              <option value="">Selecione uma publicação</option>
              {(postsQuery.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="mb-4">
          <label className="text-foreground block text-sm font-medium">
            Etiqueta (opcional)
          </label>
          <div className="mt-2 mb-2 flex flex-wrap gap-2">
            {LABEL_SUGGESTIONS.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => setLabel(suggestion)}
                className="rounded-full bg-[#F6F2EC] px-3 py-1 text-xs font-medium text-[#241F1C]"
              >
                {suggestion}
              </button>
            ))}
          </div>
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            maxLength={60}
            placeholder="Ex.: Pra esse fim de semana"
            className={inputClassName}
          />
        </div>

        <div className="mb-4">
          <label className="text-foreground block text-sm font-medium">
            {kind === "note" ? "Recado *" : "Comentário pessoal (opcional)"}
          </label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={400}
            rows={3}
            placeholder="O que você quer dizer sobre isso?"
            className={inputClassName}
          />
        </div>

        <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <label className="text-foreground block text-sm font-medium">
              Visível a partir de
            </label>
            <input
              type="datetime-local"
              value={visibleFrom}
              onChange={(e) => setVisibleFrom(e.target.value)}
              className={inputClassName}
            />
          </div>
          <div>
            <label className="text-foreground block text-sm font-medium">
              Visível até
            </label>
            <input
              type="datetime-local"
              value={visibleUntil}
              onChange={(e) => setVisibleUntil(e.target.value)}
              className={inputClassName}
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={mutation.isPending}
          className="bg-primary text-primary-foreground hover:bg-primary/90 flex w-full items-center justify-center gap-2 rounded-lg px-6 py-3 font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
        >
          {mutation.isPending
            ? "Salvando..."
            : initialData
              ? "Salvar alterações"
              : "Destacar"}
        </button>
      </form>
    </ResponsiveSheet>
  );
}
