/**
 * Normaliza um handle de Instagram digitado como @handle, URL completa ou
 * texto solto, para o formato canônico salvo em `profiles.instagram`
 * (minúsculas, sem @, sem domínio, só [a-z0-9._]).
 */
export function normalizeInstagramHandle(input: string): string | null {
  let value = input.trim().toLowerCase();
  if (!value) return null;

  value = value.replace(/^https?:\/\/(www\.)?instagram\.com\//, "");
  value = value.replace(/^@/, "");
  value = value.split(/[/?#]/)[0] ?? "";
  value = value.replace(/[^a-z0-9._]/g, "");

  return value ? value.slice(0, 30) : null;
}
