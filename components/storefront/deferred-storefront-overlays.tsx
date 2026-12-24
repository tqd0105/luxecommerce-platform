"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useAuthModal } from "@/lib/store/use-auth-modal";

const LazyAuthModal = dynamic(
  () => import("@/components/auth/auth-modal").then((mod) => mod.AuthModal),
  { ssr: false }
);

const LazyChatWidget = dynamic(
  () => import("@/components/storefront/chatbot/chat-widget").then((mod) => mod.ChatWidget),
  { ssr: false }
);

/**
 * Trì hoãn tải JS của các overlay phụ (AuthModal, ChatWidget) để không chặn Main Thread
 * khi trình duyệt dựng trang chính (giảm TBT & Unused JS trên Lighthouse).
 */
export function DeferredStorefrontOverlays() {
  const isAuthOpen = useAuthModal((state) => state.isOpen);
  const [hasOpenedAuth, setHasOpenedAuth] = useState(false);
  const [shouldMountChat, setShouldMountChat] = useState(false);

  // Giữ AuthModal đã mount sau lần mở đầu tiên để hiệu ứng đóng dialog mượt mà
  useEffect(() => {
    if (!isAuthOpen || hasOpenedAuth) return;
    const timer = setTimeout(() => setHasOpenedAuth(true), 0);
    return () => clearTimeout(timer);
  }, [isAuthOpen, hasOpenedAuth]);

  // Nạp ChatWidget khi trình duyệt rảnh sau lần vẽ đầu tiên (idle / ~800ms)
  useEffect(() => {
    if (typeof window === "undefined") return;

    if ("requestIdleCallback" in window) {
      const idleId = window.requestIdleCallback(
        () => setShouldMountChat(true),
        { timeout: 1200 }
      );
      return () => window.cancelIdleCallback(idleId);
    }

    const timer = setTimeout(() => setShouldMountChat(true), 800);
    return () => clearTimeout(timer);
  }, []);

  const shouldRenderAuth = isAuthOpen || hasOpenedAuth;

  return (
    <>
      {shouldRenderAuth && <LazyAuthModal />}
      {shouldMountChat && <LazyChatWidget />}
    </>
  );
}
