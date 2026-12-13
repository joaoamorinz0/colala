"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import type { ProfileInterest } from "@/types/profile-interest";

export type InterestChipsProps = {
  interests: ProfileInterest[];
  className?: string;
};

const MAX_VISIBLE = 8;

/**
 * Seção "Você curte" com chips de categoria.
 * Retorna null quando a lista está vazia (seção não deve aparecer vazia).
 */
export function InterestChips({ interests, className }: InterestChipsProps) {
  const [expanded, setExpanded] = useState(false);

  if (interests.length === 0) {
    return null;
  }

  const visible = expanded ? interests : interests.slice(0, MAX_VISIBLE);
  const hasMore = interests.length > MAX_VISIBLE;

  return (
    <section className={cn(className)}>
      <h2 className="text-foreground text-lg font-bold tracking-tight">
        Você curte
      </h2>
      <ul className="mt-stack-sm flex flex-wrap gap-2">
        {visible.map((interest) => {
          const category = interest.category;

          if (!category) {
            return null;
          }

          return (
            <li
              key={interest.category_id}
              className="bg-muted text-foreground inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-medium"
            >
              {category.icon ? (
                <span aria-hidden="true" className="text-base leading-none">
                  {category.icon}
                </span>
              ) : null}
              {category.name}
            </li>
          );
        })}
      </ul>
      {hasMore ? (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="text-primary mt-2 text-sm font-semibold"
        >
          {expanded
            ? "Ver menos"
            : `Ver mais (+${interests.length - MAX_VISIBLE})`}
        </button>
      ) : null}
    </section>
  );
}
