import { NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";
import dbConnect from "@/lib/dbConnect";
import ShopSettings from "@/models/ShopSettings";
import { verifyAdminSession } from "@/lib/serverAuth";
import {
  getFlashSaleSettings,
  DEFAULT_FLASH_SALE_SETTINGS,
} from "@/lib/flashSaleServer";

export const dynamic = "force-dynamic";

/**
 * GET /api/settings/flash-sale
 * Lấy cấu hình Flash Sale toàn shop
 */
export async function GET() {
  const settings = await getFlashSaleSettings();
  return NextResponse.json({
    success: true,
    data: settings,
  });
}

/**
 * PUT /api/settings/flash-sale
 * Cập nhật cấu hình Chiến dịch Flash Sale (Chỉ Admin)
 */
export async function PUT(request) {
  const authError = await verifyAdminSession();
  if (authError) return authError;

  try {
    await dbConnect();
    const body = await request.json();

    const flashSaleEnabled = Boolean(body.flashSaleEnabled);
    const rawPercent = Number(body.flashSalePercent ?? 0);

    if (isNaN(rawPercent) || rawPercent < 0 || rawPercent > 90) {
      return NextResponse.json(
        {
          success: false,
          message: "Mức giảm Flash Sale phải nằm trong khoảng từ 0% đến 90%.",
        },
        { status: 400 }
      );
    }

    if (flashSaleEnabled && rawPercent <= 0) {
      return NextResponse.json(
        {
          success: false,
          message: "Khi bật Flash Sale, mức giảm giá phải lớn hơn 0%.",
        },
        { status: 400 }
      );
    }

    let parsedEndAt = null;
    if (body.flashSaleEndAt) {
      const d = new Date(body.flashSaleEndAt);
      if (isNaN(d.getTime())) {
        return NextResponse.json(
          {
            success: false,
            message: "Thời gian kết thúc Flash Sale không hợp lệ.",
          },
          { status: 400 }
        );
      }
      if (flashSaleEnabled && d.getTime() <= Date.now()) {
        return NextResponse.json(
          {
            success: false,
            message: "Thời gian kết thúc Flash Sale phải nằm ở tương lai.",
          },
          { status: 400 }
        );
      }
      parsedEndAt = d;
    }

    const updatePayload = {
      key: "global",
      flashSaleEnabled,
      flashSalePercent: Math.round(rawPercent),
      flashSaleTitle:
        String(body.flashSaleTitle || DEFAULT_FLASH_SALE_SETTINGS.flashSaleTitle)
          .trim()
          .slice(0, 80) || DEFAULT_FLASH_SALE_SETTINGS.flashSaleTitle,
      flashSaleBannerText: String(body.flashSaleBannerText || "")
        .trim()
        .slice(0, 160),
      flashSaleEndAt: parsedEndAt,
      defaultAnnouncementText:
        String(
          body.defaultAnnouncementText ||
            DEFAULT_FLASH_SALE_SETTINGS.defaultAnnouncementText
        )
          .trim()
          .slice(0, 160) || DEFAULT_FLASH_SALE_SETTINGS.defaultAnnouncementText,
    };

    const updated = await ShopSettings.findOneAndUpdate(
      { key: "global" },
      { $set: updatePayload },
      { new: true, upsert: true, runValidators: true }
    ).lean();

    try {
      revalidatePath("/", "layout");
      revalidatePath("/", "page");
      revalidatePath("/acc-vip", "page");
      revalidatePath("/acc-sinh-vien", "page");
      revalidateTag("accounts");
      revalidateTag("flash-sale");
    } catch (revalErr) {
      console.warn("Revalidate flash-sale warning:", revalErr);
    }

    return NextResponse.json({
      success: true,
      message: flashSaleEnabled
        ? `Đã kích hoạt Flash Sale giảm ${updatePayload.flashSalePercent}% toàn shop!`
        : "Đã tắt chiến dịch Flash Sale toàn shop.",
      data: {
        key: "global",
        flashSaleEnabled: Boolean(updated.flashSaleEnabled),
        flashSalePercent: Number(updated.flashSalePercent) || 0,
        flashSaleTitle: updated.flashSaleTitle,
        flashSaleBannerText: updated.flashSaleBannerText || "",
        flashSaleEndAt: updated.flashSaleEndAt
          ? new Date(updated.flashSaleEndAt).toISOString()
          : null,
        defaultAnnouncementText: updated.defaultAnnouncementText,
      },
    });
  } catch (error) {
    console.error("Lỗi PUT /api/settings/flash-sale:", error);
    return NextResponse.json(
      {
        success: false,
        message: "Lỗi máy chủ khi lưu cấu hình Flash Sale.",
        error: error.message,
      },
      { status: 500 }
    );
  }
}
