import Image from "next/image";
import { cn } from "@/lib/utils";

export function BrandEmblem({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <span className={cn("inline-flex shrink-0 overflow-hidden rounded-lg", className)}>
      <Image src="/brand/Logo%20nova.jpeg" alt="" width={size} height={size} loading="eager" unoptimized className="object-contain" />
    </span>
  );
}
