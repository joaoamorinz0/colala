import { redirect } from "next/navigation";
import { fetchCuratorBySlug } from "@/services/curators.service";
import { createSupabaseServerSessionClient } from "@/lib/supabase/server";
import { PainelClient } from "./painel-client";

type PainelPageProps = {
  params: Promise<{ slug: string }>;
};

function decodeSlug(slug: string) {
  try {
    return decodeURIComponent(slug);
  } catch {
    return slug;
  }
}

export default async function CuratorPainelPage({ params }: PainelPageProps) {
  const { slug } = await params;
  const decodedSlug = decodeSlug(slug);

  const curator = await fetchCuratorBySlug(decodedSlug);
  if (!curator) {
    redirect(`/curadoria/${decodedSlug}`);
  }

  const supabase = await createSupabaseServerSessionClient();
  if (!supabase) {
    redirect(`/curadoria/${decodedSlug}`);
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(
      `/login?redirectTo=${encodeURIComponent(`/curadoria/${decodedSlug}/painel`)}`,
    );
  }

  const [{ data: myCurations }, { data: isAdmin }] = await Promise.all([
    supabase.rpc("my_curations"),
    supabase.rpc("is_admin"),
  ]);

  const canManage =
    Boolean(isAdmin) ||
    (myCurations ?? []).some(
      (c: { collaborator_id: string }) => c.collaborator_id === curator.id,
    );

  if (!canManage) {
    redirect(`/curadoria/${decodedSlug}`);
  }

  return (
    <PainelClient
      curator={curator}
      userName={
        user.user_metadata?.full_name ?? user.user_metadata?.name ?? null
      }
    />
  );
}
