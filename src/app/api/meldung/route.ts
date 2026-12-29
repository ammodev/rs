import { db } from "@/lib/db";
import { melde } from "@/lib/dienst";
import { route } from "@/lib/sitzung";

export const POST = (req: Request) => route(req, (n, e) => melde(db(), n.id, Number(e.frageId) || 0, e.text));
