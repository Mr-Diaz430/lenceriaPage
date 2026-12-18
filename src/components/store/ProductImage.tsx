import Image from "next/image";
import { cn } from "@/lib/cn";

/**
 * One image slot for the catalogue. Local placeholders are SVG, which the image
 * optimizer cannot transform, so they are served as-is.
 */
export function ProductImage({
  src,
  alt,
  sizes,
  priority = false,
  className,
}: {
  src: string;
  alt: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      priority={priority}
      unoptimized={src.endsWith(".svg")}
      className={cn("object-cover", className)}
    />
  );
}
