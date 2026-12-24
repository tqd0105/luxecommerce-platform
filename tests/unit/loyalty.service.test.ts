import { describe, it, expect } from "vitest";
import { calculateCoinDiscount } from "@/lib/services/loyalty.service";

describe("loyalty.service — calculateCoinDiscount (1 Xu = 1 VNĐ, max 50% tiền hàng)", () => {
  it("dùng đúng số xu yêu cầu khi trong giới hạn", () => {
    const r = calculateCoinDiscount({
      coinsToUse: 200_000,
      subtotal: 1_000_000,
      userBalance: 500_000,
    });
    expect(r.effectiveCoins).toBe(200_000);
    expect(r.discountAmount).toBe(200_000);
    expect(r.remainingSubtotal).toBe(800_000);
    expect(r.maxCoinsAllowedByOrder).toBe(500_000);
  });

  it("giới hạn 50% tiền hàng khi yêu cầu vượt trần", () => {
    const r = calculateCoinDiscount({
      coinsToUse: 800_000,
      subtotal: 1_000_000,
      userBalance: 1_000_000,
    });
    expect(r.effectiveCoins).toBe(500_000); // 50% của 1tr
    expect(r.discountAmount).toBe(500_000);
    expect(r.remainingSubtotal).toBe(500_000);
  });

  it("giới hạn theo số dư ví khi balance thấp", () => {
    const r = calculateCoinDiscount({
      coinsToUse: 300_000,
      subtotal: 1_000_000,
      userBalance: 120_000,
    });
    expect(r.effectiveCoins).toBe(120_000);
    expect(r.discountAmount).toBe(120_000);
  });

  it("subtotal nhỏ -> trần 50% tính trên đơn nhỏ", () => {
    const r = calculateCoinDiscount({
      coinsToUse: 100_000,
      subtotal: 100_000,
      userBalance: 1_000_000,
    });
    expect(r.maxCoinsAllowedByOrder).toBe(50_000);
    expect(r.effectiveCoins).toBe(50_000);
    expect(r.remainingSubtotal).toBe(50_000);
  });

  it("input âm/0 -> effectiveCoins = 0", () => {
    const r = calculateCoinDiscount({
      coinsToUse: -50,
      subtotal: 1_000_000,
      userBalance: 500_000,
    });
    expect(r.effectiveCoins).toBe(0);
    expect(r.discountAmount).toBe(0);
    expect(r.remainingSubtotal).toBe(1_000_000);
  });
});
