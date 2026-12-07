import { redirect } from "next/navigation";
import { fetchCuratorBySlug } from "@/services/curators.service";
import { createSupabaseServerSessionClient } from "@/lib/supabase/server";
import { EditProfileClient } from "./edit-profile-client";

type EditProfilePageProps = {
  params: Promise<{ slug: string }>;
};

function decodeSlug(slug: string) {
  try {
    return decodeURIComponent(slug);
  } catch {
    return slug;
  }
}

export default async function CuratorEditProfilePage({
  params,
}: EditProfilePageProps) {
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
      `/login?redirectTo=${encodeURIComponent(`/curadoria/${decodedSlug}/editar`)}`,
    );
  }

  const { data: myCurations } = await supabase.rpc("my_curations");

  const canManage = (myCurations ?? []).some(
    (c: { collaborator_id: string }) => c.collaborator_id === curator.id,
  );

  if (!canManage) {
    redirect(`/curadoria/${decodedSlug}`);
  }

  return <EditProfileClient curator={curator} />;
}
