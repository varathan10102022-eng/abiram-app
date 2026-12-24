import Image from "next/image";
import { COMPANY } from "@/lib/company";

/**
 * The Abirami Home Furniture logo. "wide" = mark + name (headers, documents); "mark" = the round AF
 * symbol alone (small spaces). Size it with a height class, e.g. className="h-10 w-auto".
 */
export function BrandLogo({ variant = "wide", className = "h-10 w-auto", priority = false }: { variant?: "wide" | "mark"; className?: string; priority?: boolean }) {
  return variant === "wide" ? (
    <Image src="/brand/logo-wide.png" alt={COMPANY.name} width={946} height={240} priority={priority} className={className} />
  ) : (
    <Image src="/brand/logo-mark.png" alt={COMPANY.name} width={256} height={256} priority={priority} className={className} />
  );
}
