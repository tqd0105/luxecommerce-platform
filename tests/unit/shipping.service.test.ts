import { describe, it, expect } from "vitest";
import {
  calculateDistanceKm,
  calculateShippingFee,
  WAREHOUSE_LOCATION,
  FREE_SHIPPING_THRESHOLD,
} from "@/lib/services/shipping.service";

describe("shipping.service — calculateDistanceKm (Haversine x 1.35)", () => {
  it("trả về 0 khi 2 điểm trùng nhau", () => {
    expect(calculateDistanceKm(WAREHOUSE_LOCATION, WAREHOUSE_LOCATION)).toBe(0);
  });

  it("khoảng cách HCM -> Hà Nội ~ 1500km (sau hệ số 1.35)", () => {
    const hanoi = { lat: 21.0285, lng: 105.8542 };
    const d = calculateDistanceKm(hanoi, WAREHOUSE_LOCATION);
    expect(d).toBeGreaterThan(1000);
    expect(d).toBeLessThan(2000);
  });

  it("điểm gần kho (< 5km) cho distance nhỏ", () => {
    const near = { lat: WAREHOUSE_LOCATION.lat + 0.01, lng: WAREHOUSE_LOCATION.lng };
    const d = calculateDistanceKm(near, WAREHOUSE_LOCATION);
    expect(d).toBeGreaterThan(0);
    expect(d).toBeLessThan(5);
  });
});

describe("shipping.service — calculateShippingFee (4 bậc phí + Freeship)", () => {
  it("không có GPS -> mặc định 5km -> phí 15.000đ (Hỏa tốc)", () => {
    const r = calculateShippingFee(100_000, null);
    expect(r.distanceKm).toBe(5);
    expect(r.originalFee).toBe(15_000);
    expect(r.shippingFee).toBe(15_000);
    expect(r.isFreeShipping).toBe(false);
  });

  it("subtotal >= 500.000đ -> Freeship", () => {
    const r = calculateShippingFee(FREE_SHIPPING_THRESHOLD, null);
    expect(r.isFreeShipping).toBe(true);
    expect(r.shippingFee).toBe(0);
    expect(r.originalFee).toBe(15_000); // phí gốc vẫn tính để hiển thị gạch ngang
  });

  it("đơn > 500k nhưng không đủ -> vẫn tính phí", () => {
    const r = calculateShippingFee(FREE_SHIPPING_THRESHOLD - 1, null);
    expect(r.isFreeShipping).toBe(false);
    expect(r.shippingFee).toBe(15_000);
  });

  it("khoảng cách > 35km -> phí cap tối đa 80.000đ", () => {
    const hanoi = { lat: 21.0285, lng: 105.8542 };
    const r = calculateShippingFee(50_000, hanoi);
    expect(r.distanceKm).toBeGreaterThan(35);
    expect(r.originalFee).toBe(80_000);
    expect(r.shippingFee).toBe(80_000);
    expect(r.estimatedDeliveryText).toBe("2 - 3 ngày");
  });

  it("khoảng cách 5-15km -> bậc nội thành mở rộng", () => {
    // ~10km từ kho
    const coords = { lat: WAREHOUSE_LOCATION.lat + 0.08, lng: WAREHOUSE_LOCATION.lng };
    const r = calculateShippingFee(100_000, coords);
    expect(r.distanceKm).toBeGreaterThan(5);
    expect(r.distanceKm).toBeLessThanOrEqual(15);
    expect(r.originalFee).toBeGreaterThanOrEqual(25_000);
    expect(r.originalFee).toBeLessThanOrEqual(40_000);
  });
});
