import Link from "next/link";
import { aktuellerNutzer } from "@/lib/sitzung";
import { NameWechseln } from "./name-form";
import { Navigation } from "./navigation";

export async function Kopf() {
  const nutzer = await aktuellerNutzer();
  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-6 px-4 sm:px-6">
        <Link href="/" className="flex h-14 items-center gap-2 text-lg font-bold">
          <svg viewBox="0 0 32 32" className="size-7" aria-hidden>
            <rect width="32" height="32" rx="7" className="fill-[#16202c]" />
            <path d="M4 17h6l3-8 5 15 3-7h7" fill="none" stroke="#e4f222" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          RS-Trainer
        </Link>
        {nutzer && (
          <>
            <div className="order-last w-full sm:order-none sm:w-auto"><Navigation /></div>
            <div className="ml-auto"><NameWechseln name={nutzer.name} /></div>
          </>
        )}
      </div>
    </header>
  );
}
