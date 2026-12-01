import type { Metadata } from "next";
import { AuthLayout } from "@/components/layout";
import { PlanInviteClient } from "@/components/plans/plan-invite-client";
import { SITE_URL } from "@/lib/site-url";
import { getInviteView } from "@/lib/invite-preview";

type Props = { params: Promise<{ token: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const v = await getInviteView(token);
  if (!v) return { title: "Convite · Colalá", robots: { index: false } };
  const title = `${v.ownerName ?? "Alguém"} te chamou para um rolê!`;
  const description = [v.name, v.when, v.where].filter(Boolean).join(" · ");
  const url = `${SITE_URL}/convite/${token}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    robots: { index: false },
    openGraph: { title, description, url, type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function InvitePage({ params }: Props) {
  const { token } = await params;
  const view = await getInviteView(token);
  return (
    <AuthLayout>
      <PlanInviteClient token={token} view={view} />
    </AuthLayout>
  );
}
