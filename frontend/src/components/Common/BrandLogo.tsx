import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * C2: the site logo. The built-in icon goes through next/image; an admin-provided logo URL can be on any host,
 * so it is a plain <img> (next/image only allows the configured remote hosts).
 */
export default function BrandLogo({
  src,
  size,
  className,
  priority,
}: {
  src?: string | null;
  size: number;
  className?: string;
  priority?: boolean;
}) {
  if (!src || src === "/eventora-icon.png") {
    return <Image src="/eventora-icon.png" alt="" width={size} height={size} className={className} priority={priority} />;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" width={size} height={size} className={cn("object-contain", className)} />
  );
}
