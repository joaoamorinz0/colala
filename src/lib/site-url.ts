/** URL pública do ambiente: NEXT_PUBLIC_SITE_URL > produção oficial. */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://usecolala.com.br"
).replace(/\/$/, "");
