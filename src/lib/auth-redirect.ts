export const DEFAULT_AUTH_REDIRECT = "/discover";

const AUTH_FLOW_PATHS = [
  "/login",
  "/register",
  "/forgot-password",
  "/update-password",
  "/verify-email",
  "/onboarding",
];

/** Telas de entrada e cadastro: nada deve interromper quem está nelas. */
export function isAuthFlowPath(pathname: string): boolean {
  return AUTH_FLOW_PATHS.includes(pathname);
}

/** Só aceita caminhos internos: "//site", "/\site" e "@site" viram o padrão. */
export function safeRedirectPath(value: string | null | undefined): string {
  if (!value?.startsWith("/")) return DEFAULT_AUTH_REDIRECT;

  try {
    const base = "http://internal.invalid";
    const url = new URL(value, base);
    if (url.origin !== base) return DEFAULT_AUTH_REDIRECT;
    // "/.//site" normaliza para "//site", que o navegador trata como externo.
    if (url.pathname.startsWith("//")) return DEFAULT_AUTH_REDIRECT;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return DEFAULT_AUTH_REDIRECT;
  }
}

export function onboardingPath(next: string): string {
  return `/onboarding?next=${encodeURIComponent(next)}`;
}
