"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

interface TocItem {
  title: string;
  url: string;
  items?: TocItem[];
}

interface TocProps {
  items: TocItem[];
}

function getIds(items: TocItem[]): string[] {
  const ids: string[] = [];
  for (const item of items) {
    if (item.url) ids.push(item.url.slice(1));
    if (item.items) ids.push(...getIds(item.items));
  }
  return ids;
}

export function Toc({ items }: TocProps) {
  const [activeId, setActiveId] = useState<string>("");

  useEffect(() => {
    const ids = getIds(items);
    if (ids.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id);
          }
        }
      },
      { rootMargin: "0px 0px -80% 0px", threshold: 0.1 }
    );

    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    }

    return () => observer.disconnect();
  }, [items]);

  if (items.length === 0) return null;

  return (
    <nav className="space-y-1 text-sm">
      <TocItems items={items} activeId={activeId} depth={0} />
    </nav>
  );
}

function TocItems({
  items,
  activeId,
  depth,
}: {
  items: TocItem[];
  activeId: string;
  depth: number;
}) {
  return (
    <ul className={cn(depth > 0 && "ml-3")}>
      {items.map((item) => {
        const id = item.url?.slice(1);
        const isActive = activeId === id;
        return (
          <li key={item.url}>
            <a
              href={item.url}
              className={cn(
                "block py-1 transition-colors hover:text-foreground",
                isActive ? "font-medium text-foreground" : "text-muted-foreground"
              )}
            >
              {item.title}
            </a>
            {item.items && item.items.length > 0 && (
              <TocItems items={item.items} activeId={activeId} depth={depth + 1} />
            )}
          </li>
        );
      })}
    </ul>
  );
}
