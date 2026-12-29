import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Pruefungslauf } from "@/components/pruefungslauf";
import { db } from "@/lib/db";
import { Hinweis, pruefungsbogen } from "@/lib/dienst";
import { nutzerOderStart } from "@/lib/sitzung";

export const metadata: Metadata = { title: "Laufende Prüfung" };

export default async function Seite({ params }: { params: Promise<{ id: string }> }) {
  const n = await nutzerOderStart();
  const id = Number((await params).id) || 0;
  let bogen;
  try {
    bogen = pruefungsbogen(db(), n.id, id);
  } catch (e) {
    if (e instanceof Hinweis) notFound();
    throw e;
  }
  if (bogen.abgegeben) redirect(`/pruefung/${id}/ergebnis`);
  return <Pruefungslauf id={id} fragen={bogen.fragen} start={bogen.antworten} endet={bogen.endet} />;
}
