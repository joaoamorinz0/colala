import Link from "next/link";
import { User } from "lucide-react";
import { AuthLayout } from "@/components/layout";
import { PlansClient } from "@/components/plans/plans-client";
import { SECTION_STACK } from "@/constants/design";

export default function PlanosPage() {
  return (
    <AuthLayout>
      <div className={SECTION_STACK}>
        <header className="relative text-[#292522]">
          <Link
            href="/profile"
            aria-label="Perfil"
            className="absolute top-1 right-0 flex size-11 items-center justify-center rounded-full border border-[#DDD8CE] bg-[#F9F7F2]"
          >
            <User className="size-5" />
          </Link>
          <h1 className="text-[2rem] font-extrabold tracking-tight">
            Seus planos
          </h1>
          <p className="mt-1 text-base font-medium text-[#7A716A]">
            Onde você quer ir e com quem
          </p>
        </header>

        <PlansClient />
      </div>
    </AuthLayout>
  );
}
