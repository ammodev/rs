"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const ZIELE = [
  { href: "/", text: "Lernen", aktiv: (p: string) => p === "/" || p.startsWith("/lernen") },
  { href: "/pruefung", text: "Prüfung", aktiv: (p: string) => p.startsWith("/pruefung") },
  { href: "/fortschritt", text: "Fortschritt", aktiv: (p: string) => p.startsWith("/fortschritt") },
];

export function Navigation() {
  const pfad = usePathname();
  return (
    <nav aria-label="Hauptmenü" className="flex gap-5">
      {ZIELE.map((z) => {
        const aktiv = z.aktiv(pfad);
        return (
          <Link key={z.href} href={z.href} aria-current={aktiv ? "page" : undefined}
            className={cn("flex h-11 items-center border-b-[3px] border-transparent pt-0.5 font-medium text-muted-foreground hover:text-foreground sm:h-14",
              aktiv && "border-signal text-foreground")}>
            {z.text}
          </Link>
        );
      })}
    </nav>
  );
}
