/** URL pública do ambiente: NEXT_PUBLIC_SITE_URL > preview da Vercel > produção oficial. */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_ENV === "preview" && process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : "https://usecolala.com.br")
).replace(/\/$/, "");
