import { db } from "@/lib/db";
import { gibAb, sichereAntworten } from "@/lib/dienst";
import { route } from "@/lib/sitzung";

type Kontext = { params: Promise<{ id: string }> };

/** Zwischenstand sichern */
export const PUT = (req: Request, { params }: Kontext) =>
  route(req, async (n, e) => {
    sichereAntworten(db(), n.id, Number((await params).id) || 0, e.antworten);
  });

/** Abgeben */
export const POST = (req: Request, { params }: Kontext) =>
  route(req, async (n, e) => {
    gibAb(db(), n.id, Number((await params).id) || 0, e.antworten);
  });
