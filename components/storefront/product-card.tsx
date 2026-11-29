import Link from "next/link";
import Image from "next/image";
import { Badge } from "@/components/ui/badge";

import { cn } from "@/lib/utils";

export interface ProductCardData {
  id: string;
  name: string;
  image_url?: string;
  price: number;
  discount_percent?: number | null;
  stock_quantity?: number | null;
  sold?: number; // Not in DB yet, make it optional
  brand?: string | null;
  categories?: { name: string } | null;
}

interface ProductCardProps {
  product: ProductCardData;
  priority?: boolean;
}

export function ProductCard({ product, priority = false }: ProductCardProps) {
  const stock = product.stock_quantity || 0;
  const isOutOfStock = stock <= 0;
  const sold = product.sold || 0;
  const totalOriginalStock = stock + sold; // Assuming stock_quantity is current available stock
  const progress = totalOriginalStock > 0 ? Math.min(100, Math.round((sold / totalOriginalStock) * 100)) : 0;

  const hasDiscount = (product.discount_percent ?? 0) > 0;
  const originalPrice = product.price;
  const salePrice = hasDiscount
    ? Math.round(originalPrice * (1 - (product.discount_percent as number) / 100))
    : originalPrice;

  return (
    <div className="group relative h-full">
      <div
        className={cn(
          "border border-border/50 rounded-[24px] overflow-hidden cursor-pointer bg-card transition-[transform,box-shadow,border-color] duration-300 ease-out will-change-transform relative flex flex-col h-full",
          isOutOfStock
            ? "group-hover:border-border"
            : "group-hover:shadow-xl group-hover:shadow-primary/5 group-hover:-translate-y-1 group-hover:border-primary/25"
        )}
      >
        {hasDiscount && (
          <Badge className="absolute top-5 left-5 z-10 bg-red-600 hover:bg-red-700 text-white shadow-md border-none px-2.5 py-1 text-xs font-extrabold pointer-events-none">
            -{product.discount_percent}%
          </Badge>
        )}

        <Link href={`/product/${product.id}`} className="relative aspect-square overflow-hidden bg-secondary/10 m-3 rounded-[16px] block cursor-pointer">
          {product.image_url ? (
            <Image
              fill
              priority={priority}
              fetchPriority={priority ? "high" : "auto"}
              sizes="(max-width: 640px) 360px, (max-width: 1024px) 320px, 280px"
              quality={75}
              unoptimized={product.image_url.startsWith("data:")}
              alt={product.name}
              className={cn(
                "object-contain p-4 transition-[transform,opacity] duration-300 ease-out will-change-transform",
                isOutOfStock ? "opacity-40 group-hover:opacity-70" : "group-hover:scale-105"
              )}
              src={product.image_url}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center p-6 opacity-40">
              <Image
                width={64}
                height={64}
                unoptimized
                alt={product.name}
                src="/icons/luxecommerce.png"
                className="object-contain"
              />
            </div>
          )}
          {isOutOfStock && (
            <div className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none">
              <div className="border-[4px] border-red-600/80 text-red-600/80 px-4 py-2 rounded-md font-black text-xl tracking-[0.15em] uppercase transform -rotate-[15deg] shadow-2xl bg-white/10 backdrop-blur-[1px]">
                Cháy hàng
              </div>
            </div>
          )}
        </Link>
        <div className="p-4 pt-2 flex flex-col flex-grow">
          <Link href={`/product/${product.id}`} className="flex justify-between items-start mb-2">
            <div className="flex flex-col gap-1">
              <h3 className="font-bold text-base sm:text-[17px] leading-snug tracking-tight text-foreground line-clamp-2 group-hover:text-primary transition-colors duration-200 cursor-pointer pr-2">
                {product.name}
              </h3>
              {product.brand && (
                <span className="text-primary/80 font-bold text-[10px] uppercase tracking-widest">
                  {product.brand}
                </span>
              )}
            </div>
            <div className="flex flex-col items-end shrink-0">

              <div className="mt-auto">
                <div className="flex justify-between text-xs font-semibold text-muted-foreground ">
                  <span>{sold > 0 ? `Đã bán ${sold}` : ''}</span>
                  {isOutOfStock ? (
                    <span className="text-white bg-red-700 shadow-sm px-2.5 py-0.5 rounded-full font-bold">Hết hàng</span>
                  ) : (
                    <span>Còn {stock}</span>
                  )}
                </div>
                {!isOutOfStock && sold > 0 && (
                  <div className="w-full bg-secondary h-2 rounded-full overflow-hidden">
                    <div className="bg-red-600 h-full rounded-full" style={{ width: `${progress}%` }}></div>
                  </div>
                )}
              </div>

            </div>
          </Link>
          <div className="flex justify-between items-end flex-wrap gap-x-3 gap-y-1 mt-auto pt-2">
            <div className="flex flex-col items-start gap-1">
              <span className={cn(
                "font-extrabold text-xl leading-none",
                isOutOfStock ? "text-muted-foreground" : "text-red-600 dark:text-red-400"
              )}>
                {new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(salePrice)}
              </span>
              {hasDiscount && (
                <span className="text-muted-foreground line-through text-xs font-semibold leading-none">
                  {new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(originalPrice)}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
