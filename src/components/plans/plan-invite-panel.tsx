"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/components/ui/toast";
import { useSupabase } from "@/providers";
import {
  createPlanInviteLink,
  regeneratePlanInviteLink,
  updatePlanDetails,
} from "@/services/plans.service";

/** Texto único do aviso do link (telas de criação e detalhes). */
export const INVITE_NOTICE =
  "Quem tiver o link entra no plano. Compartilhe só com quem você quer por perto.";

const invitedKey = (planId: string) => `plan-invited:${planId}`;

/** shortcut: "convite pendente" é local (não há tabela por pessoa); trocar se existir rastreio no banco. */
export const wasInvited = (planId: string) =>
  typeof window !== "undefined" &&
  window.localStorage.getItem(invitedKey(planId)) === "1";

/** Copiar link / Compartilhar: sempre devolve o mesmo link permanente. */
export function InviteLinkActions({
  planId,
  title,
  onDone,
  compact,
  isOwner,
}: {
  planId: string;
  title: string;
  onDone?: () => void;
  /** Só "Reenviar" (compartilhar de novo), para linhas de convite pendente. */
  compact?: boolean;
  /** Dono pode regenerar o link quando o limite é atingido. */
  isOwner?: boolean;
}) {
  const { client } = useSupabase();
  const toast = useToast();
  const [limitReached, setLimitReached] = useState(false);

  const share = async (url: string, mode: "copy" | "share") => {
    if (mode === "share" && navigator.share) {
      try {
        await navigator.share({ title, text: `Bora? ${title}`, url });
      } catch {
        return;
      }
    } else {
      await navigator.clipboard.writeText(url);
      toast.show("Link copiado!", "success");
    }
    window.localStorage.setItem(invitedKey(planId), "1");
    onDone?.();
  };

  const link = useMutation({
    mutationFn: (mode: "copy" | "share") =>
      createPlanInviteLink(client!, planId).then((url) => share(url, mode)),
    onError: (err: Error & { code?: string }) => {
      if (err.code === "invite_limit_reached") {
        setLimitReached(true);
        return;
      }
      toast.show("Não foi possível gerar o link.", "error");
    },
  });

  const regen = useMutation({
    mutationFn: (mode: "copy" | "share") =>
      regeneratePlanInviteLink(client!, planId).then((url) => {
        setLimitReached(false);
        return share(url, mode);
      }),
    onError: () => toast.show("Não foi possível gerar novo link.", "error"),
  });

  const isPending = link.isPending || regen.isPending;

  if (limitReached && isOwner) {
    const btn =
      "flex-1 rounded-full border border-[#E4DED4] bg-white py-2.5 text-sm font-semibold disabled:opacity-60";
    return (
      <div className="space-y-2">
        <p className="text-xs text-[#B74D36]">
          O link atingiu o limite de 100 entradas.
        </p>
        <div className="flex gap-2">
          <button
            className={btn}
            onClick={() => regen.mutate("copy")}
            disabled={isPending}
          >
            Gerar novo link
          </button>
          <button
            className={btn}
            onClick={() => regen.mutate("share")}
            disabled={isPending}
          >
            Compartilhar novo
          </button>
        </div>
      </div>
    );
  }

  if (limitReached) {
    return (
      <p className="text-xs text-[#B74D36]">
        O link atingiu o limite de entradas. Peça ao organizador para gerar um
        novo.
      </p>
    );
  }

  if (compact)
    return (
      <button
        className="text-xs font-semibold text-[#B74D36] disabled:opacity-60"
        onClick={() => link.mutate("share")}
        disabled={isPending}
      >
        Reenviar
      </button>
    );

  const btn =
    "flex-1 rounded-full border border-[#E4DED4] bg-white py-2.5 text-sm font-semibold disabled:opacity-60";
  return (
    <div className="flex gap-2">
      <button
        className={btn}
        onClick={() => link.mutate("copy")}
        disabled={isPending}
      >
        Copiar link
      </button>
      <button
        className={btn}
        onClick={() => link.mutate("share")}
        disabled={isPending}
      >
        Compartilhar
      </button>
    </div>
  );
}

/** Toggle de organização colaborativa: fonte única `plans.allow_participant_invites`. */
export function CollabToggle({
  planId,
  checked,
  onChanged,
}: {
  planId: string;
  checked: boolean;
  onChanged?: (value: boolean) => void;
}) {
  const { client } = useSupabase();
  const toast = useToast();
  const qc = useQueryClient();
  const toggle = useMutation({
    mutationFn: (value: boolean) =>
      updatePlanDetails(client!, planId, { allowParticipantInvites: value }),
    onSuccess: (_, value) => {
      onChanged?.(value);
      void qc.invalidateQueries({ queryKey: ["plan-detail", planId] });
    },
    onError: () =>
      toast.show("Não foi possível atualizar a permissão.", "error"),
  });
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      Quem confirmar também pode convidar
      <Switch
        checked={checked}
        onCheckedChange={(v) => toggle.mutate(v)}
        disabled={toggle.isPending}
      />
    </label>
  );
}
