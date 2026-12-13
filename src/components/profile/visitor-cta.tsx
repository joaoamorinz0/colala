"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";

const DISMISS_KEY = "colala:profile-cta-dismissed";

/**
 * CTA fixo de conversão para visitante sem sessão, acima da navegação
 * inferior. Aparece após pequeno scroll ou 3s, e fica fechado pelo resto
 * da sessão (sessionStorage) se o usuário descartar.
 */
export function VisitorCta({ firstName }: { firstName: string }) {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    setDismissed(sessionStorage.getItem(DISMISS_KEY) === "1");
  }, []);

  useEffect(() => {
    if (dismissed) return;

    const onScroll = () => {
      if (window.scrollY > 200) setVisible(true);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    const timer = setTimeout(() => setVisible(true), 3000);

    return () => {
      window.removeEventListener("scroll", onScroll);
      clearTimeout(timer);
    };
  }, [dismissed]);

  if (dismissed || !visible) return null;

  const redirectTo = encodeURIComponent(pathname ?? "/");

  function handleDismiss() {
    sessionStorage.setItem(DISMISS_KEY, "1");
    setDismissed(true);
  }

  return (
    <div className="fixed inset-x-0 bottom-[86px] z-40 px-4">
      <div className="relative mx-auto max-w-md rounded-[22px] bg-[#222] p-4 shadow-lg">
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Fechar"
          className="absolute top-3 right-3 text-[#bdb6ad] hover:text-white"
        >
          <X className="size-4" />
        </button>
        <p className="pr-6 text-sm font-bold text-[#F8F7F4]">
          Descubra Brasília com {firstName}
        </p>
        <p className="mt-0.5 text-xs text-[#bdb6ad]">
          Salve lugares, monte planos e siga curadores.
        </p>
        <div className="mt-3 flex items-center gap-4">
          <Link
            href={`/register?redirectTo=${redirectTo}`}
            className="bg-primary flex-1 rounded-full py-2 text-center text-sm font-bold text-white"
          >
            Criar conta grátis
          </Link>
          <Link
            href={`/login?redirectTo=${redirectTo}`}
            className="text-sm font-semibold text-[#F8F7F4]"
          >
            Já tenho conta
          </Link>
        </div>
      </div>
    </div>
  );
}
