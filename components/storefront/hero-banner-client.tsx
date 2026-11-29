"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { PromoBanner } from "@/lib/services/banner.service";

interface HeroBannerClientProps {
  initialBanners: PromoBanner[];
}

export function HeroBannerClient({ initialBanners }: HeroBannerClientProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [mounted, setMounted] = useState(false);
  const activeBanners = initialBanners || [];

  // Mount effect to trigger initial animation
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);

  // Auto slide rotation
  useEffect(() => {
    if (activeBanners.length <= 1) return;
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % activeBanners.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [activeBanners.length]);

  const safeIndex = currentIndex < activeBanners.length ? currentIndex : 0;
  const currentBanner = activeBanners[safeIndex];
  if (!currentBanner) return null;

  return (
    <section className="relative min-h-[calc(100vh-5rem)] w-full bg-secondary overflow-hidden flex flex-col select-none group    ">
      {/* Ambient Lighting tĩnh (giảm tải GPU blur lớn & bỏ animate-pulse liên tục) */}
      <div className="absolute top-1/4 left-1/4 size-80 bg-primary/15 rounded-full blur-3xl pointer-events-none z-0" />
      <div className="absolute bottom-1/3 right-1/4 size-80 bg-white/10 rounded-full blur-3xl pointer-events-none z-0" />

      {/* Background Image Carousel Layers: chỉ render slide hiện tại lúc khởi tạo để tối ưu LCP */}
      <div className="absolute inset-0 z-0">
        {activeBanners.map((banner, idx) => {
          const isActive = idx === safeIndex;
          const isNext = mounted && activeBanners.length > 1 && idx === (safeIndex + 1) % activeBanners.length;
          if (!isActive && !isNext) return null;

          return (
            <div
              key={banner.id}
              className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${
                isActive ? "opacity-100 z-10" : "opacity-0 z-0 pointer-events-none"
              }`}
            >
              <Image
                fill
                sizes="(max-width: 768px) 100vw, 1280px"
                quality={75}
                unoptimized={banner.image_url?.startsWith("data:")}
                priority={idx === 0}
                fetchPriority={idx === 0 ? "high" : "auto"}
                loading={idx === 0 ? "eager" : "lazy"}
                alt={banner.title}
                className={`object-contain object-center transform transition-transform duration-[6000ms] ease-out ${
                  mounted && isActive ? "scale-105" : "scale-100"
                }`}
                src={banner.image_url}
              />
              <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/45 to-transparent" />
            </div>
          );
        })}
      </div>

      {/* Main Hero Content: Hiển thị tức thì trên slide đầu (tránh delay LCP do opacity:0) */}
      <div className="relative z-20 flex-1 w-full max-w-7xl mx-auto px-4 md:px-10 flex flex-col justify-center py-20 my-auto">
        <div
          key={currentBanner.id}
          className={`w-full lg:w-2/3 space-y-6 sm:space-y-7 ${
            safeIndex > 0 ? "animate-in fade-in slide-in-from-bottom-4 duration-500 ease-out" : ""
          }`}
        >
          {/* Badge */}
          {currentBanner.badge_text && (
            <div>
              <span className="inline-block px-4 py-1.5 rounded-full bg-black/55 backdrop-blur-sm text-white text-xs font-bold uppercase tracking-widest border border-white/25 shadow-sm">
                {currentBanner.badge_text}
              </span>
            </div>
          )}

          {/* Title */}
          <h1 className="text-4xl sm:text-6xl lg:text-7xl font-extrabold text-white leading-[1.12] tracking-tight whitespace-pre-line drop-shadow-sm">
            {currentBanner.title}
          </h1>

          {/* Description */}
          {currentBanner.description && (
            <p className="text-base sm:text-lg lg:text-xl text-gray-200 max-w-xl line-clamp-3 font-normal opacity-90 leading-relaxed">
              {currentBanner.description}
            </p>
          )}

          {/* Call to action */}
          {currentBanner.link_url && (
            <div className="pt-4">
              <Link
                href={currentBanner.link_url}
                className="inline-flex items-center justify-center gap-2.5 bg-primary hover:bg-primary/90 text-primary-foreground px-9 py-4.5 rounded-full font-bold shadow-xl hover:scale-105 active:scale-95 transition-transform duration-300 text-sm tracking-wide uppercase group/btn"
              >
                <span>Khám phá ngay</span>
                <ChevronRight className="size-4 transition-transform group-hover/btn:translate-x-1" />
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Navigation Left/Right Arrows (Màu gốc) */}
      {activeBanners.length > 1 && (
        <>
          <button
            onClick={() => setCurrentIndex((prev) => (prev - 1 + activeBanners.length) % activeBanners.length)}
            aria-label="Previous Slide"
            className="absolute left-4 md:left-8 top-1/2 -translate-y-1/2 z-30 size-12 sm:size-14 rounded-full bg-black/30 hover:bg-black/60 text-white flex items-center justify-center backdrop-blur transition-all duration-300 opacity-0 group-hover:opacity-100 hover:scale-110 active:scale-95 border border-white/10"
          >
            <ChevronLeft className="size-6" />
          </button>
          <button
            onClick={() => setCurrentIndex((prev) => (prev + 1) % activeBanners.length)}
            aria-label="Next Slide"
            className="absolute right-4 md:right-8 top-1/2 -translate-y-1/2 z-30 size-12 sm:size-14 rounded-full bg-black/30 hover:bg-black/60 text-white flex items-center justify-center backdrop-blur transition-all duration-300 opacity-0 group-hover:opacity-100 hover:scale-110 active:scale-95 border border-white/10"
          >
            <ChevronRight className="size-6" />
          </button>
        </>
      )}

      {/* Carousel Indicators (Vùng bấm >= 28px đạt chuẩn Accessibility target-size) */}
      {activeBanners.length > 1 && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-1 z-30">
          {activeBanners.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setCurrentIndex(idx)}
              aria-label={`Chuyển đến slide ${idx + 1}`}
              aria-current={idx === currentIndex ? "true" : undefined}
              className="min-w-[28px] min-h-[28px] flex items-center justify-center p-1.5 cursor-pointer group/dot"
            >
              <span
                className={`block h-1.5 rounded-full transition-all duration-500 ${
                  idx === currentIndex
                    ? "w-10 bg-primary shadow-[0_0_12px_rgba(255,255,255,0.8)]"
                    : "w-3 bg-white/50 group-hover/dot:bg-white/80 group-hover/dot:scale-125"
                }`}
              />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
