import type { Metadata } from "next";
import Link from "next/link";
import { Legende, ThemenBalken } from "@/components/themen-balken";
import { datum, prozent } from "@/lib/abruf";
import { db } from "@/lib/db";
import { BESTANDEN_AB, pruefungsListe, themenStand } from "@/lib/dienst";
import { nutzerOderStart } from "@/lib/sitzung";

export const metadata: Metadata = { title: "Fortschritt" };

export default async function Fortschritt() {
  const n = await nutzerOderStart();
  const themen = themenStand(db(), n.id);
  const pruefungen = pruefungsListe(db(), n.id);
  const s = themen.reduce((a, t) => ({ gesamt: a.gesamt + t.gesamt, sicher: a.sicher + t.sicher, richtig: a.richtig + t.richtig, falsch: a.falsch + t.falsch }),
    { gesamt: 0, sicher: 0, richtig: 0, falsch: 0 });
  return (
    <>
      <h1 className="text-3xl font-bold">{s.sicher} von {s.gesamt} Fragen sitzen sicher</h1>
      <p className="mt-2 mb-5 text-muted-foreground">{s.richtig - s.sicher} weitere hast du schon gewusst, {s.falsch} waren zuletzt falsch.</p>
      <ThemenBalken t={s} />
      <div className="mt-3"><Legende /></div>

      <h2 className="mt-10 mb-3 text-xl font-bold">Prüfungen</h2>
      {!pruefungen.length ? <p className="text-muted-foreground">Noch keine. <Link href="/pruefung" className="font-medium text-foreground underline underline-offset-4">Erste Prüfung starten</Link></p> : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
          {pruefungen.map((p) => (
            <li key={p.id}>
              <Link href={`/pruefung/${p.id}/ergebnis`} className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-accent sm:px-5">
                <span>{datum(p.abgegeben)}<span className="block text-sm text-muted-foreground">{p.anzahl} Fragen, {p.format === "nrw" ? "wie in NRW" : "gemischt"}</span></span>
                <span className={`text-lg font-bold tabular-nums ${p.anteil >= BESTANDEN_AB - 1e-9 ? "text-richtig" : "text-falsch"}`}>{prozent(p.anteil)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
