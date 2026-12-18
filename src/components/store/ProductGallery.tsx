"use client";

import { useState } from "react";
import { ProductImage } from "@/components/store/ProductImage";
import { cn } from "@/lib/cn";

type GalleryImage = { url: string; alt: string };

export function ProductGallery({
  images,
  productName,
}: {
  images: GalleryImage[];
  productName: string;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const active = images[activeIndex];

  if (!active) {
    return (
      <div className="flex aspect-3/4 items-center justify-center rounded-3xl bg-cream text-xs tracking-[0.2em] text-ink-soft/50 uppercase">
        Sin foto
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="relative aspect-3/4 overflow-hidden rounded-3xl bg-cream">
        <ProductImage
          src={active.url}
          alt={active.alt || productName}
          sizes="(max-width: 768px) 100vw, 50vw"
          priority
        />
      </div>

      {images.length > 1 ? (
        <ul className="flex gap-2 overflow-x-auto">
          {images.map((image, index) => (
            <li key={image.url}>
              <button
                type="button"
                onClick={() => setActiveIndex(index)}
                aria-label={`Ver foto ${index + 1} de ${productName}`}
                aria-pressed={index === activeIndex}
                className={cn(
                  "relative size-16 overflow-hidden rounded-xl border transition-colors",
                  index === activeIndex ? "border-gold" : "border-line hover:border-ink/30",
                )}
              >
                <ProductImage src={image.url} alt="" sizes="64px" />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
