import dbConnect from "@/lib/dbConnect";
import ShopSettings from "@/models/ShopSettings";

export const DEFAULT_FLASH_SALE_SETTINGS = {
  key: "global",
  flashSaleEnabled: false,
  flashSalePercent: 10,
  flashSaleTitle: "FLASH SALE TOÀN SHOP",
  flashSaleBannerText: "",
  flashSaleEndAt: null,
  defaultAnnouncementText:
    "Bảo hành uy tín 3 tháng • Giao dịch nhanh chóng • Hỗ trợ 24/7",
};

/**
 * Đọc cấu hình Flash Sale từ MongoDB (chỉ 1 document siêu nhẹ, không ghi thừa nếu chưa cấu hình).
 */
export async function getFlashSaleSettings() {
  try {
    await dbConnect();
    const doc = await ShopSettings.findOne({ key: "global" }).lean();
    if (!doc) {
      return { ...DEFAULT_FLASH_SALE_SETTINGS };
    }
    return {
      key: "global",
      flashSaleEnabled: Boolean(doc.flashSaleEnabled),
      flashSalePercent: Number(doc.flashSalePercent) || 0,
      flashSaleTitle: doc.flashSaleTitle || DEFAULT_FLASH_SALE_SETTINGS.flashSaleTitle,
      flashSaleBannerText: doc.flashSaleBannerText || "",
      flashSaleEndAt: doc.flashSaleEndAt ? new Date(doc.flashSaleEndAt).toISOString() : null,
      defaultAnnouncementText:
        doc.defaultAnnouncementText || DEFAULT_FLASH_SALE_SETTINGS.defaultAnnouncementText,
    };
  } catch (err) {
    console.warn("Không thể tải cấu hình Flash Sale, dùng mặc định:", err?.message);
    return { ...DEFAULT_FLASH_SALE_SETTINGS };
  }
}
