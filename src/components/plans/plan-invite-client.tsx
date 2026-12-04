"use client";

import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { CalendarClock, MapPin } from "lucide-react";
import { EmptyState } from "@/components/layout";
import { EventCover } from "@/components/events/event-cover";
import { useToast } from "@/components/ui/toast";
import type { InviteView } from "@/lib/invite-preview";
import { useSupabase } from "@/providers";
import { joinPlanByInvite } from "@/services/plans.service";

export function PlanInviteClient({
  token,
  view,
}: {
  token: string;
  view: InviteView | null;
}) {
  const { client, user } = useSupabase();
  const router = useRouter();
  const toast = useToast();

  const join = useMutation({
    mutationFn: () => joinPlanByInvite(client!, token),
    onSuccess: (planId) => {
      toast.show("Você entrou no rolê! Agora confirme sua presença.", "success");
      router.push(`/planos/${planId}`);
    },
    onError: () => toast.show("Convite inválido ou expirado.", "error"),
  });

  if (!view) {
    return (
      <EmptyState
        title="Convite inválido ou expirado"
        description="Peça um novo link para quem te convidou."
      />
    );
  }

  function handleJoin() {
    if (!user) {
      router.push(
        `/login?redirectTo=${encodeURIComponent(`/convite/${token}`)}`,
      );
      return;
    }
    join.mutate();
  }

  return (
    <section className="border-border bg-card rounded-card-lg space-y-4 overflow-hidden border text-center">
      {view.event ? (
        <EventCover
          event={view.event}
          decorative
          className="aspect-[5/4] w-full"
        />
      ) : view.coverImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={view.coverImage}
          alt=""
          className="aspect-[5/4] w-full object-cover"
        />
      ) : null}
      <div className="space-y-3 px-5 pb-5">
        <p className="text-muted-foreground text-sm">
          {view.ownerName
            ? `${view.ownerName} te chamou para um rolê`
            : "Você foi chamado para um rolê"}
        </p>
        <h1 className="text-foreground text-xl font-extrabold">{view.name}</h1>
        <ul className="text-muted-foreground space-y-1 text-sm">
          {view.when && (
            <li className="flex items-center justify-center gap-1.5">
              <CalendarClock className="size-4" aria-hidden />
              {view.when}
            </li>
          )}
          {view.where && (
            <li className="flex items-center justify-center gap-1.5">
              <MapPin className="size-4" aria-hidden />
              {view.where}
            </li>
          )}
        </ul>
        <button
          type="button"
          onClick={handleJoin}
          disabled={join.isPending}
          className="bg-primary text-primary-foreground h-12 w-full rounded-full font-bold disabled:opacity-60"
        >
          {join.isPending ? "Entrando..." : "Entrar no rolê"}
        </button>
      </div>
    </section>
  );
}
