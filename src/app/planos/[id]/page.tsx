import { AuthLayout } from "@/components/layout";
import { PlanDetailClient } from "@/components/plans/plan-detail-client";

export default async function PlanDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <AuthLayout>
      <PlanDetailClient planId={id} />
    </AuthLayout>
  );
}
