"use client";

import { useEffect } from "react";
import { getGoogleFontImportUrl } from "@/lib/font-catalog";

export type GoogleFontLoaderProps = {
  /** IDs do catálogo (`font-catalog.ts`), ex. "fira-sans" — não o nome da fonte. */
  fonts?: Array<string | null | undefined>;
};

export function GoogleFontLoader({ fonts = [] }: GoogleFontLoaderProps) {
  const fontsKey = fonts.filter(Boolean).join("|");

  useEffect(() => {
    const uniqueFontIds = Array.from(
      new Set(fontsKey.split("|").filter((font) => font.length > 0)),
    );

    if (!uniqueFontIds.length) return;

    const currentLinks = Array.from(
      document.head.querySelectorAll("link[data-google-font-loader='true']"),
    );
    currentLinks.forEach((link) => link.remove());

    const imports = uniqueFontIds
      .map((fontId) => getGoogleFontImportUrl(fontId))
      .filter((href): href is string => Boolean(href))
      .map((href) => {
        const existing = document.head.querySelector(`link[href="${href}"]`);
        if (existing) return existing;

        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = href;
        link.setAttribute("data-google-font-loader", "true");
        document.head.appendChild(link);
        return link;
      });

    return () => {
      imports.forEach((link) => link.remove());
    };
  }, [fontsKey]);

  return null;
}
