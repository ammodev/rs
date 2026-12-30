import { db } from "@/lib/db";
import { uebersicht } from "@/lib/verwaltung";

export const dynamic = "force-dynamic";

export const GET = () => {
  const { aktive_fragen, themen } = uebersicht(db());
  return Response.json({ fragen: aktive_fragen, themen: Object.fromEntries(themen.map((t) => [t.slug, t.aktiv])) });
};
