"use client";

import { useState } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";

interface ImageItem {
  id: string;
  image_url: string;
}

interface ProductGalleryProps {
  images: ImageItem[];
  productName: string;
  discountPercent?: number | null;
}

export function ProductGallery({ images, productName, discountPercent }: ProductGalleryProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const hasDiscount = (discountPercent ?? 0) > 0;

  if (!images || images.length === 0 || !images[activeIndex]?.image_url) {
    return (
      <div className="relative rounded-[24px] overflow-hidden border border-border/50 bg-card aspect-square flex items-center justify-center shadow-sm">
        {hasDiscount && (
          <Badge className="absolute top-5 left-5 z-10 bg-red-600 hover:bg-red-700 pointer-events-none text-white font-extrabold px-3 py-1 text-sm shadow-md border-none">
            -{discountPercent}%
          </Badge>
        )}
        <Image
          width={96}
          height={96}
          unoptimized
          alt={productName}
          className="object-contain opacity-40"
          src="/icons/luxecommerce.png"
        />
      </div>
    );
  }

  const mainImage = images[activeIndex];

  return (
    <div className="flex flex-col space-y-4">
      {/* Main Image */}
      <div className="relative rounded-[24px] overflow-hidden border border-border/50 bg-card group aspect-square flex items-center justify-center shadow-sm">
        {hasDiscount && (
          <Badge className="absolute top-5 left-5 z-10 bg-red-600 hover:bg-red-700 pointer-events-none text-white font-extrabold px-3 py-1 text-sm shadow-md border-none">
            -{discountPercent}%
          </Badge>
        )}
        <Image
          fill
          priority
          fetchPriority="high"
          sizes="(max-width: 768px) calc(100vw - 32px), 560px"
          quality={75}
          unoptimized={mainImage.image_url?.startsWith("data:")}
          alt={productName}
          className="object-contain p-6 transition-transform duration-500 ease-out will-change-transform group-hover:scale-105"
          src={mainImage.image_url}
        />
      </div>

      {/* Thumbnails */}
      {images.length > 1 && (
        <div className="flex space-x-4 overflow-x-auto hide-scrollbar pb-2">
          {images.map((image, index) => (
            <button
              key={image.id}
              type="button"
              aria-label={`Xem ảnh ${index + 1} của ${productName}`}
              onClick={() => setActiveIndex(index)}
              className={cn(
                "flex-shrink-0 w-24 h-24 m-1 rounded-[16px] overflow-hidden border-2 transition-all duration-300 relative bg-card/60",
                activeIndex === index
                  ? "border-primary shadow-md scale-105 ring-4 ring-primary/10"
                  : "border-transparent hover:border-border/80 hover:bg-card/80 opacity-70 hover:opacity-100"
              )}
            >
              <Image
                width={96}
                height={96}
                sizes="96px"
                quality={60}
                unoptimized={!image.image_url || image.image_url.startsWith("data:")}
                alt={`${productName} thumbnail ${index + 1}`}
                className="w-full h-full object-contain p-1.5"
                src={image.image_url || "/icons/luxecommerce.png"}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
