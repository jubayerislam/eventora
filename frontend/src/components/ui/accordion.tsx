"use client";

import * as React from "react";
import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

export interface AccordionItemData {
  id: string;
  title: React.ReactNode;
  content: React.ReactNode;
}

interface AccordionProps {
  items: AccordionItemData[];
  /** Index of the item open on first render, or null for all closed. */
  defaultOpen?: number | null;
  /** Heading level used for each trigger (WAI-ARIA accordion pattern). */
  headingLevel?: 2 | 3 | 4;
  className?: string;
}

/**
 * Accessible single-open accordion following the WAI-ARIA Authoring Practices
 * (button inside heading, aria-expanded, aria-controls, region + aria-labelledby).
 */
export function Accordion({ items, defaultOpen = 0, headingLevel = 3, className }: AccordionProps) {
  const [open, setOpen] = React.useState<number | null>(defaultOpen);
  const baseId = React.useId();
  const Heading = `h${headingLevel}` as "h2" | "h3" | "h4";

  return (
    <div className={cn("space-y-3", className)}>
      {items.map((item, index) => {
        const isOpen = open === index;
        const triggerId = `${baseId}-trigger-${item.id}`;
        const panelId = `${baseId}-panel-${item.id}`;
        return (
          <div
            key={item.id}
            className={cn(
              "rounded-2xl border bg-white transition-all duration-200",
              isOpen ? "border-primary/20 shadow-lg shadow-primary/5" : "border-slate-200 hover:border-slate-300 shadow-sm"
            )}
          >
            <Heading className="m-0">
              <button
                type="button"
                id={triggerId}
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpen(isOpen ? null : index)}
                className="w-full flex items-center justify-between gap-4 p-5 md:p-6 text-left rounded-2xl group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                <span
                  className={cn(
                    "font-bold text-sm md:text-base tracking-tight transition-colors",
                    isOpen ? "text-primary-dark" : "text-slate-800"
                  )}
                >
                  {item.title}
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    "shrink-0 w-8 h-8 rounded-full flex items-center justify-center transition-colors duration-300",
                    isOpen ? "bg-primary text-primary-foreground" : "bg-slate-100 text-slate-500 group-hover:bg-slate-200"
                  )}
                >
                  {isOpen ? <Minus size={16} /> : <Plus size={16} />}
                </span>
              </button>
            </Heading>
            <div
              id={panelId}
              role="region"
              aria-labelledby={triggerId}
              hidden={!isOpen}
              className="px-5 md:px-6 pb-6 text-slate-600 text-sm leading-relaxed font-medium"
            >
              <div className="pt-3 border-t border-slate-100">{item.content}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
