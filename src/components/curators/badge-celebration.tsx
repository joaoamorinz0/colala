"use client";

import { useEffect, useState } from "react";

const CONFETTI_COLORS = ["#f97316", "#22c55e", "#3b82f6", "#ec4899", "#eab308"];

/**
 * Celebração leve (confete CSS + texto) quando o usuário cruza o marco de
 * 3 rolês com a curadoria. Só visual, client-side; não grava nada no banco.
 * Dispara uma vez por curadoria usando sessionStorage.
 */
export function BadgeCelebration({
  collaboratorId,
  achieved,
}: {
  collaboratorId: string;
  achieved: boolean;
}) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!achieved) return;
    const key = `colala_badge_seen_${collaboratorId}`;
    try {
      if (window.sessionStorage.getItem(key)) return;
      window.sessionStorage.setItem(key, "1");
    } catch {
      // shortcut: sessionStorage indisponível (ex. modo privado) — mostra sem persistir
    }
    setShow(true);
    const timer = setTimeout(() => setShow(false), 3500);
    return () => clearTimeout(timer);
  }, [achieved, collaboratorId]);

  if (!show) return null;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] flex justify-center overflow-hidden"
      aria-live="polite"
    >
      <div className="relative mt-24 flex flex-col items-center">
        <div className="relative h-0 w-64">
          {Array.from({ length: 24 }).map((_, i) => (
            <span
              key={i}
              className="absolute top-0 size-2 animate-[confetti-fall_1.6s_ease-in_forwards] rounded-sm opacity-90"
              style={{
                left: `${(i * 37) % 100}%`,
                backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                animationDelay: `${(i % 6) * 80}ms`,
              }}
            />
          ))}
        </div>
        <p className="mt-2 rounded-full bg-[#241F1C] px-4 py-2 text-sm font-bold text-white shadow-lg">
          🎉 Você ganhou o selo Olhar de Curadoria
        </p>
      </div>
      <style jsx global>{`
        @keyframes confetti-fall {
          0% {
            transform: translateY(0) rotate(0deg);
            opacity: 1;
          }
          100% {
            transform: translateY(140px) rotate(320deg);
            opacity: 0;
          }
        }
      `}</style>
    </div>
  );
}
