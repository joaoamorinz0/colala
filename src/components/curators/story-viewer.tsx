"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { X, Bookmark, Check } from "lucide-react";
import { EditorialCover } from "@/components/curators/editorial-cover";
import { useSupabase } from "@/providers/supabase-provider";
import { addEventWantToGo } from "@/services/plans.service";
import { formatRelativeTime } from "@/lib/format-relative-time";
import { getEventLocationLabel, getEventPriceLabel } from "@/lib/event-format";
import { formatDayMonth } from "@/lib/event-format";
import type { CuratorPost } from "@/services/curators.service";
import type { CuratorHighlight } from "@/types/curator-highlight";
import type { Event } from "@/types/event";

export type StoryItem = {
  id: string;
  kind: "post" | "event" | "highlight";
  title: string | null;
  image: string | null;
  createdAt: string;
  post?: CuratorPost;
  event?: Event;
  highlight?: CuratorHighlight;
};

const DURATION_MS = 5000;

type StoryViewerProps = {
  items: StoryItem[];
  startIndex: number;
  curatorName: string;
  curatorAvatar: string | null;
  curatorColor: string;
  editorialFontFamily: string;
  redirectTo: string;
  onClose: () => void;
};

export function StoryViewer({
  items,
  startIndex,
  curatorName,
  curatorAvatar,
  curatorColor,
  editorialFontFamily,
  redirectTo,
  onClose,
}: StoryViewerProps) {
  const router = useRouter();
  const { client, user } = useSupabase();
  const queryClient = useQueryClient();
  const [index, setIndex] = useState(startIndex);
  const [paused, setPaused] = useState(false);
  const dragStart = useRef<{ x: number; y: number; t: number } | null>(null);
  const [dragY, setDragY] = useState(0);

  const item = items[index];

  function close() {
    onClose();
  }

  function goTo(next: number) {
    if (next < 0) return;
    if (next >= items.length) {
      close();
      return;
    }
    setIndex(next);
  }

  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => goTo(index + 1), DURATION_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, paused]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") goTo(index + 1);
      if (e.key === "ArrowLeft") goTo(index - 1);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  function handlePointerDown(e: React.PointerEvent) {
    dragStart.current = { x: e.clientX, y: e.clientY, t: Date.now() };
    setPaused(true);
  }

  function handlePointerMove(e: React.PointerEvent) {
    if (!dragStart.current) return;
    const dy = e.clientY - dragStart.current.y;
    if (dy > 0) setDragY(dy);
  }

  function handlePointerUp(e: React.PointerEvent) {
    const start = dragStart.current;
    dragStart.current = null;
    setPaused(false);
    if (!start) return;
    const dy = e.clientY - start.y;
    const dt = Date.now() - start.t;
    setDragY(0);
    if (dy > 80) {
      close();
      return;
    }
    // toque curto = navegação; toque longo (segurar) só pausou/retomou.
    if (dt < 300) {
      const width = window.innerWidth;
      if (e.clientX < width * 0.3) goTo(index - 1);
      else goTo(index + 1);
    }
  }

  function handleViewInDiary(postId: string) {
    close();
    setTimeout(() => {
      document
        .getElementById(`post-${postId}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 100);
  }

  const wantMutation = useMutation({
    mutationFn: async (eventId: string) => {
      if (!client || !user) {
        router.push(`/login?redirectTo=${encodeURIComponent(redirectTo)}`);
        return;
      }
      await addEventWantToGo(client, user.id, eventId);
    },
    onSuccess: (_data, eventId) => {
      queryClient.invalidateQueries({ queryKey: ["event-interest", eventId] });
    },
  });

  if (typeof document === "undefined" || !item) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex flex-col bg-black select-none"
      role="dialog"
      aria-modal="true"
      style={{ transform: `translateY(${dragY}px)`, opacity: 1 - dragY / 400 }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
    >
      <style>{`@keyframes story-progress { from { width: 0% } to { width: 100% } }`}</style>

      {/* barras de progresso */}
      <div className="flex gap-1 p-3 pt-[calc(env(safe-area-inset-top)+0.5rem)]">
        {items.map((it, i) => (
          <div
            key={it.id}
            className="h-1 flex-1 overflow-hidden rounded-full bg-white/30"
          >
            {i < index && <div className="h-full w-full bg-white" />}
            {i === index && (
              <div
                key={index}
                className="h-full bg-white"
                style={{
                  animation: `story-progress ${DURATION_MS}ms linear forwards`,
                  animationPlayState: paused ? "paused" : "running",
                }}
              />
            )}
          </div>
        ))}
      </div>

      {/* cabeçalho */}
      <div className="flex items-center gap-2 px-3 pb-2 text-white">
        <div className="size-8 shrink-0 overflow-hidden rounded-full bg-white/20">
          {curatorAvatar && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={curatorAvatar}
              alt={curatorName}
              className="size-full object-cover"
            />
          )}
        </div>
        <p className="flex-1 truncate text-sm font-semibold">{curatorName}</p>
        <p className="shrink-0 text-xs text-white/70">
          {formatRelativeTime(item.createdAt)}
        </p>
        <button
          type="button"
          aria-label="Fechar"
          onClick={close}
          className="flex size-9 shrink-0 items-center justify-center rounded-full text-white focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
        >
          <X className="size-5" />
        </button>
      </div>

      {/* conteúdo */}
      <div className="relative flex-1 overflow-hidden">
        {item.kind === "post" && item.post && (
          <PostStoryContent
            post={item.post}
            curatorColor={curatorColor}
            editorialFontFamily={editorialFontFamily}
            onViewInDiary={() => handleViewInDiary(item.post!.id)}
          />
        )}
        {item.kind === "event" && item.event && (
          <EventStoryContent
            event={item.event}
            curatorColor={curatorColor}
            editorialFontFamily={editorialFontFamily}
            onWantToGo={() => wantMutation.mutate(item.event!.id)}
            wantPending={wantMutation.isPending}
          />
        )}
        {item.kind === "highlight" && item.highlight && (
          <HighlightStoryContent
            highlight={item.highlight}
            curatorColor={curatorColor}
            editorialFontFamily={editorialFontFamily}
          />
        )}
      </div>
    </div>,
    document.body,
  );
}

function PostStoryContent({
  post,
  curatorColor,
  editorialFontFamily,
  onViewInDiary,
}: {
  post: CuratorPost;
  curatorColor: string;
  editorialFontFamily: string;
  onViewInDiary: () => void;
}) {
  const snippet = post.body
    ? post.body.split("\n").slice(0, 3).join("\n")
    : null;
  return (
    <div className="flex size-full flex-col">
      <div className="relative h-1/2 w-full shrink-0">
        {post.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={post.image_url}
            alt={post.title}
            className="size-full object-cover"
          />
        ) : (
          <EditorialCover
            color={curatorColor}
            title={post.title}
            editorialFontFamily={editorialFontFamily}
            showText={false}
            className="size-full"
          />
        )}
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto bg-[#F6F2EC] p-4">
        <h3
          className="text-xl font-bold text-[#241F1C]"
          style={{ fontFamily: editorialFontFamily }}
        >
          {post.title}
        </h3>
        {snippet && (
          <p className="line-clamp-3 text-sm leading-relaxed text-[#241F1C]">
            {snippet}
          </p>
        )}
        <button
          type="button"
          onClick={onViewInDiary}
          className="mt-2 inline-flex h-10 items-center rounded-full px-4 text-sm font-bold text-white"
          style={{ backgroundColor: curatorColor }}
        >
          Ver no diário
        </button>
      </div>
    </div>
  );
}

function EventStoryContent({
  event,
  curatorColor,
  editorialFontFamily,
  onWantToGo,
  wantPending,
}: {
  event: Event;
  curatorColor: string;
  editorialFontFamily: string;
  onWantToGo: () => void;
  wantPending: boolean;
}) {
  const { day, month } = formatDayMonth(event.start_date);
  return (
    <div className="flex size-full flex-col">
      <div className="relative h-1/2 w-full shrink-0">
        {event.cover_image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={event.cover_image}
            alt={event.name}
            className="size-full object-cover"
          />
        ) : (
          <EditorialCover
            color={curatorColor}
            title={event.name}
            editorialFontFamily={editorialFontFamily}
            showText={false}
            className="size-full"
          />
        )}
      </div>
      <div className="flex-1 space-y-2 overflow-y-auto bg-[#F6F2EC] p-4">
        <h3
          className="text-xl font-bold text-[#241F1C]"
          style={{ fontFamily: editorialFontFamily }}
        >
          {event.name}
        </h3>
        <p className="text-sm text-[#6B625B]">
          {day} {month} · {getEventLocationLabel(event)} ·{" "}
          {getEventPriceLabel(event)}
        </p>
        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={onWantToGo}
            disabled={wantPending}
            className="inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-bold text-white disabled:opacity-70"
            style={{ backgroundColor: curatorColor }}
          >
            <Bookmark className="size-4" />
            Quero ir
          </button>
          <a
            href={`/experiencias/${event.id}`}
            className="inline-flex h-10 items-center rounded-full bg-white px-4 text-sm font-semibold text-[#241F1C]"
          >
            Ver evento
          </a>
        </div>
      </div>
    </div>
  );
}

function HighlightStoryContent({
  highlight,
  curatorColor,
  editorialFontFamily,
}: {
  highlight: CuratorHighlight;
  curatorColor: string;
  editorialFontFamily: string;
}) {
  const target =
    highlight.event?.name ?? highlight.place?.name ?? highlight.post?.title;
  return (
    <div
      className="flex size-full flex-col items-center justify-center gap-3 p-6 text-center"
      style={{ backgroundColor: curatorColor }}
    >
      {highlight.label && (
        <p className="text-xs font-bold tracking-[0.15em] text-white/80 uppercase">
          {highlight.label}
        </p>
      )}
      {highlight.note && (
        <p
          className="text-xl leading-relaxed text-white italic"
          style={{ fontFamily: editorialFontFamily }}
        >
          &ldquo;{highlight.note}&rdquo;
        </p>
      )}
      {target && (
        <p className="flex items-center gap-1.5 text-sm font-semibold text-white/90">
          <Check className="size-4" />
          {target}
        </p>
      )}
    </div>
  );
}
