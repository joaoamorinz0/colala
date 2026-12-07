"use client";

import { useQueryClient } from "@tanstack/react-query";
import { EventForm, type EventFormSubmitPayload } from "@/components/admin";
import { ResponsiveSheet } from "@/components/ui/responsive-sheet";
import { createEvent, updateEvent } from "@/services/events.service";
import type { Event } from "@/types/event";

type AddEventSheetProps = {
  open: boolean;
  onClose: () => void;
  collaboratorId: string;
  initialData?: Event;
};

export function AddEventSheet({
  open,
  onClose,
  collaboratorId,
  initialData,
}: AddEventSheetProps) {
  const queryClient = useQueryClient();

  async function handleSubmit(payload: EventFormSubmitPayload) {
    try {
      if (initialData) {
        await updateEvent(initialData.id, payload);
      } else {
        await createEvent(payload);
      }
      queryClient.invalidateQueries({
        queryKey: ["curator-painel-events", collaboratorId],
      });
      queryClient.invalidateQueries({
        queryKey: ["curator-updates", collaboratorId],
      });
      onClose();
    } catch {
      // o próprio EventForm já mostra o toast de erro
    }
  }

  return (
    <ResponsiveSheet
      open={open}
      onClose={onClose}
      title={initialData ? "Editar rolê" : "Adicionar um rolê"}
    >
      <EventForm
        initialData={initialData}
        onSubmit={handleSubmit}
        mode="curator"
        fixedCollaboratorId={collaboratorId}
        submitLabel={initialData ? "Salvar alterações" : "Publicar rolê"}
      />
    </ResponsiveSheet>
  );
}
