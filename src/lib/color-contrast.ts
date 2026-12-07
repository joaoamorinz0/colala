const COLALA_FALLBACK = "#E07455";

function relativeLuminance(hex: string): number | null {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return null;
  const num = parseInt(clean, 16);
  const srgb = [(num >> 16) & 255, (num >> 8) & 255, num & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
}

/** Contraste de `hex` contra branco (WCAG). Retorna null se `hex` for inválido. */
function contrastWithWhite(hex: string): number | null {
  const l = relativeLuminance(hex);
  if (l === null) return null;
  return (1.0 + 0.05) / (l + 0.05);
}

/**
 * Cor da curadora para usar em fundos com texto/ícone branco por cima.
 * Se `cor_primaria` não bater contraste AA (4.5:1) com branco, cai para a
 * cor padrão do Colalá (#E07455), que já é validada.
 */
export function getAccessibleBrandColor(
  hex: string | null | undefined,
): string {
  if (!hex) return COLALA_FALLBACK;
  const contrast = contrastWithWhite(hex);
  if (contrast === null || contrast < 4.5) return COLALA_FALLBACK;
  return hex;
}
