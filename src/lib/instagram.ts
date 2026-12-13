/**
 * Normaliza um handle de Instagram digitado como @handle, URL completa
 * (com ou sem protocolo/www) ou texto solto, para o formato canônico salvo
 * em profiles.instagram: minúsculas, sem @/domínio, só [a-z0-9._].
 */
export function normalizeInstagramHandle(input: string): string | null {
  let value = input.trim().toLowerCase();
  if (!value) return null;

  if (/^(?:https?:\\/\\/)?(?:www\\.)?instagram\\.com\\/?$/i.test(value)) {
    return null;
  }

  const urlMatch = value.match(
    /^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([^/?#]+)/i,
  );
  if (urlMatch?.[1]) {
    value = urlMatch[1];
  } else {
    value = value.replace(/^@/, "").split(/[/?#]/)[0] ?? "";
  }

  value = value.replace(/[^a-z0-9._]/g, "");
  return value ? value.slice(0, 30) : null;
}
