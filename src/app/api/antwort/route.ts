import { db } from "@/lib/db";
import { beantworte } from "@/lib/dienst";
import { route } from "@/lib/sitzung";

export const POST = (req: Request) => route(req, (n, e) => beantworte(db(), n.id, Number(e.frageId) || 0, e.antwort));
