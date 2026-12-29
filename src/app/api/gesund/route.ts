import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export const GET = () => Response.json({ fragen: db().prepare("SELECT COUNT(*) n FROM fragen WHERE aktiv=1").get()!.n });
