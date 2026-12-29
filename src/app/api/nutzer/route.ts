import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { anmelden } from "@/lib/dienst";
import { COOKIE, fehler, lies } from "@/lib/sitzung";

export async function POST(req: Request) {
  try {
    const n = anmelden(db(), (await lies(req)).name);
    (await cookies()).set(COOKIE, String(n.id), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
    return Response.json({ name: n.name, neu: n.neu });
  } catch (e) {
    return fehler(e);
  }
}

export async function DELETE() {
  (await cookies()).delete(COOKIE);
  return Response.json({ ok: true });
}
