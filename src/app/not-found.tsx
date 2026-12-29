import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NichtGefunden() {
  return (
    <>
      <h1 className="text-3xl font-bold">Diese Seite gibt es nicht</h1>
      <Link href="/" className={buttonVariants({ size: "lg", className: "mt-6" })}>Zur Übersicht</Link>
    </>
  );
}
