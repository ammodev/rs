import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Ergebnis } from "@/components/ergebnis";
import { db } from "@/lib/db";
import { BESTANDEN_AB, Hinweis, pruefungsErgebnis } from "@/lib/dienst";
import { nutzerOderStart } from "@/lib/sitzung";

export const metadata: Metadata = { title: "Ergebnis" };

export default async function Seite({ params }: { params: Promise<{ id: string }> }) {
  const n = await nutzerOderStart();
  const id = Number((await params).id) || 0;
  let e;
  try {
    e = pruefungsErgebnis(db(), n.id, id);
  } catch (x) {
    if (x instanceof Hinweis) notFound();
    throw x;
  }
  if (!e.abgegeben) redirect(`/pruefung/${id}`);
  return <Ergebnis fragen={e.fragen} minuten={Math.max(1, Math.round((e.abgegeben - e.begonnen) / 60000))} grenze={BESTANDEN_AB} />;
}
