export interface FlashSaleSettings {
  key?: string;
  flashSaleEnabled: boolean;
  flashSalePercent: number;
  flashSaleTitle?: string;
  flashSaleBannerText?: string;
  flashSaleEndAt?: string | null;
  defaultAnnouncementText?: string;
}

export interface EffectivePricing {
  finalPrice: number;
  basePrice: number;
  displayOriginalPrice: number | null;
  discountPercent: number;
  savedAmount: number;
  hasDiscount: boolean;
  isFlashSaleApplied: boolean;
  flashSalePercent: number;
}

/**
 * Định dạng tiền tệ VNĐ chuẩn
 */
export function formatVND(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return new Intl.NumberFormat("vi-VN").format(safe) + " ₫";
}

/**
 * Kiểm tra chiến dịch Flash Sale toàn shop có đang còn hiệu lực không
 */
export function isFlashSaleLive(
  flashSale?: FlashSaleSettings | null,
  nowMs: number = Date.now()
): boolean {
  if (!flashSale || !flashSale.flashSaleEnabled) return false;
  const pct = Number(flashSale.flashSalePercent) || 0;
  if (pct <= 0 || pct > 90) return false;

  if (flashSale.flashSaleEndAt) {
    const endMs = new Date(flashSale.flashSaleEndAt).getTime();
    if (!Number.isFinite(endMs) || endMs <= nowMs) {
      return false;
    }
  }
  return true;
}

/**
 * Làm tròn giá VNĐ đẹp (đến hàng nghìn đồng khi >= 10.000đ)
 */
export function roundCleanVND(amount: number, step: number = 1000): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  if (amount < step) return Math.round(amount);
  return Math.max(step, Math.round(amount / step) * step);
}

/**
 * Tính toán giá hiển thị cuối cùng cho khách hàng (kết hợp giảm giá riêng từng acc + Flash Sale toàn shop)
 * Lưu ý: Chỉ áp dụng hiển thị huy hiệu giảm giá và Flash Sale cho các acc "Còn hàng".
 */
export function computeEffectivePricing(
  account: {
    price?: number | null;
    originalPrice?: number | null;
    status?: string | null;
  },
  flashSale?: FlashSaleSettings | null,
  nowMs: number = Date.now()
): EffectivePricing {
  const basePrice = Math.max(0, Number(account?.price) || 0);
  const rawOriginal =
    account?.originalPrice !== undefined && account?.originalPrice !== null
      ? Number(account.originalPrice)
      : 0;
  const isAvailable = (account?.status || "Còn hàng") === "Còn hàng";
  const flashActive = isAvailable && basePrice > 0 && isFlashSaleLive(flashSale, nowMs);
  const flashPct = flashActive ? Number(flashSale?.flashSalePercent) || 0 : 0;

  let finalPrice = basePrice;
  if (flashActive && flashPct > 0) {
    const discounted = basePrice * (1 - flashPct / 100);
    finalPrice = roundCleanVND(discounted, 1000);
  }

  let displayOriginalPrice: number | null = null;
  if (isAvailable) {
    if (rawOriginal > basePrice) {
      displayOriginalPrice = rawOriginal;
    } else if (flashActive && basePrice > finalPrice) {
      displayOriginalPrice = basePrice;
    }
  }

  const hasDiscount =
    isAvailable &&
    displayOriginalPrice !== null &&
    displayOriginalPrice > finalPrice &&
    finalPrice >= 0;

  const savedAmount = hasDiscount && displayOriginalPrice ? displayOriginalPrice - finalPrice : 0;
  const discountPercent =
    hasDiscount && displayOriginalPrice
      ? Math.max(1, Math.min(99, Math.round((savedAmount / displayOriginalPrice) * 100)))
      : 0;

  return {
    finalPrice,
    basePrice,
    displayOriginalPrice: hasDiscount ? displayOriginalPrice : null,
    discountPercent,
    savedAmount,
    hasDiscount,
    isFlashSaleApplied: flashActive && finalPrice < basePrice,
    flashSalePercent: flashPct,
  };
}

/**
 * Công cụ hỗ trợ Admin: Từ Giá bán thực tế + % muốn hiển thị giảm -> Tự tính ngược ra Giá gốc tròn đẹp (bội số 10.000đ)
 */
export function calcOriginalFromSalePrice(
  salePrice: number,
  discountPercent: number
): number {
  if (!salePrice || salePrice <= 0 || discountPercent <= 0 || discountPercent >= 95) {
    return 0;
  }
  const rawOriginal = salePrice / (1 - discountPercent / 100);
  const step = salePrice >= 100000 ? 10000 : 1000;
  const rounded = roundCleanVND(rawOriginal, step);
  return rounded > salePrice ? rounded : salePrice + step;
}

/**
 * Công cụ hỗ trợ Admin: Từ Giá gốc niêm yết + % giảm -> Tự tính ra Giá bán thực tế tròn đẹp
 */
export function calcSaleFromOriginalPrice(
  originalPrice: number,
  discountPercent: number
): number {
  if (!originalPrice || originalPrice <= 0 || discountPercent <= 0 || discountPercent >= 95) {
    return 0;
  }
  const rawSale = originalPrice * (1 - discountPercent / 100);
  const step = originalPrice >= 100000 ? 10000 : 1000;
  return roundCleanVND(rawSale, step);
}

/**
 * Định dạng đồng hồ đếm ngược từ thời điểm kết thúc ISO
 */
export function formatCountdownParts(
  endAtIso?: string | null,
  nowMs: number = Date.now()
): {
  expired: boolean;
  days: number;
  hours: string;
  minutes: string;
  seconds: string;
  compactText: string;
} | null {
  if (!endAtIso) return null;
  const endMs = new Date(endAtIso).getTime();
  if (!Number.isFinite(endMs)) return null;

  const diff = Math.max(0, endMs - nowMs);
  if (diff <= 0) {
    return {
      expired: true,
      days: 0,
      hours: "00",
      minutes: "00",
      seconds: "00",
      compactText: "00:00:00",
    };
  }

  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hoursNum = Math.floor((totalSec % 86400) / 3600);
  const minutesNum = Math.floor((totalSec % 3600) / 60);
  const secondsNum = totalSec % 60;

  const hours = String(hoursNum).padStart(2, "0");
  const minutes = String(minutesNum).padStart(2, "0");
  const seconds = String(secondsNum).padStart(2, "0");

  const compactText =
    days > 0 ? `${days}n ${hours}:${minutes}:${seconds}` : `${hours}:${minutes}:${seconds}`;

  return {
    expired: false,
    days,
    hours,
    minutes,
    seconds,
    compactText,
  };
}
