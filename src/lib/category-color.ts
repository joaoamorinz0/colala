/** Cor editorial padrão quando `categories.color` não estiver definida. */
export const BRAND_COVER_COLOR = "#D97757";

export function categoryCoverColor(color?: string | null): string {
  return color?.trim() || BRAND_COVER_COLOR;
}
