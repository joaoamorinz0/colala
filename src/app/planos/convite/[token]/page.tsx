import { redirect } from "next/navigation";

// Links antigos continuam valendo; o link público é /convite/[token].
export default async function LegacyInvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  redirect(`/convite/${(await params).token}`);
}
