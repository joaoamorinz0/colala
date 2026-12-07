"use client";

import { useEffect } from "react";

/**
 * O service worker (PWA) só é gerado/registrado em produção
 * (`disable: development` no next-pwa). Mas se o navegador já tinha
 * registrado um SW de uma build de produção anterior no mesmo
 * origin/porta, ele continua ativo mesmo rodando `next dev` depois —
 * e passa a interceptar e falhar os assets com hash novos do dev
 * server, quebrando a página inteira. Isso limpa esse resíduo.
 */
export function DevSwCleanup() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    if (!("serviceWorker" in navigator)) return;

    navigator.serviceWorker.getRegistrations().then((registrations) => {
      registrations.forEach((registration) => registration.unregister());
    });

    if ("caches" in window) {
      caches.keys().then((keys) => {
        keys.forEach((key) => caches.delete(key));
      });
    }
  }, []);

  return null;
}
