import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { revalidatePath, revalidateTag } from "next/cache";
import dbConnect from "@/lib/dbConnect";
import Account from "@/models/Account";
import { verifyAdminSession } from "@/lib/serverAuth";
import { getFlashSaleSettings } from "@/lib/flashSaleServer";

/**
 * GET /api/accounts/[id]
 * Lấy chi tiết tài khoản theo mã ID từ MongoDB
 */
export async function GET(request, { params }) {
  try {
    const { id } = params;
    if (!id) {
      return NextResponse.json(
        { success: false, message: "Mã tài khoản không hợp lệ" },
        { status: 400 }
      );
    }

    let normalizedId = String(id).trim();
    try {
      normalizedId = decodeURIComponent(normalizedId).trim();
    } catch {
      // Giữ nguyên nếu không giải mã được
    }

    // 1. Kết nối cơ sở dữ liệu MongoDB
    try {
      await dbConnect();
    } catch (dbErr) {
      console.warn("Cảnh báo dbConnect:", dbErr.message);
    }

    // 2. Tìm tài khoản trong MongoDB (hỗ trợ tìm chính xác, chữ hoa, chữ thường, ObjectId)
    let account = null;
    try {
      const orConditions = [
        { id: normalizedId },
        { id: normalizedId.toUpperCase() },
        { id: normalizedId.toLowerCase() },
      ];

      // Regex an toàn chống ký tự đặc biệt
      try {
        const escaped = normalizedId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        orConditions.push({ id: new RegExp(`^${escaped}$`, "i") });
      } catch {}

      // Tìm theo _id nếu là MongoDB ObjectId hợp lệ
      if (mongoose.Types.ObjectId.isValid(normalizedId)) {
        orConditions.push({ _id: new mongoose.Types.ObjectId(normalizedId) });
      }

      account = await Account.findOne({ $or: orConditions }).lean();
    } catch (queryErr) {
      console.warn("Lỗi truy vấn MongoDB Account.findOne:", queryErr.message);
    }

    // 3. Nếu không tìm thấy tài khoản trong MongoDB
    if (!account) {
      return NextResponse.json(
        {
          success: false,
          message: `Không tìm thấy tài khoản #${normalizedId}`,
        },
        { status: 404 }
      );
    }

    // 5. Chuẩn hóa dữ liệu ảnh chụp màn hình (screenshots & images)
    if ((!account.screenshots || account.screenshots.length === 0) && account.images?.length > 0) {
      account.screenshots = account.images.map((url, idx) => ({
        id: idx + 1,
        title: `Ảnh in-game #${idx + 1}`,
        caption: `Chi tiết tài khoản #${account.id}`,
        imageUrl: url,
      }));
    }

    // Nếu có screenshots mà chưa có images thì đồng bộ images
    if ((!account.images || account.images.length === 0) && account.screenshots?.length > 0) {
      account.images = account.screenshots.map((s) => s.imageUrl).filter(Boolean);
    }

    // Chuẩn hóa các trường bổ sung
    account.highlightSkins = Array.isArray(account.highlightSkins) ? account.highlightSkins : [];
    account.emblems =
      typeof account.emblems === "string"
        ? account.emblems
        : Array.isArray(account.emblems) && account.emblems.length > 0
        ? account.emblems.some((e) =>
            String(e).toLowerCase().includes("gần full") ||
            String(e).includes("55") ||
            String(e).includes("52") ||
            String(e).includes("48")
          )
          ? "Gần Full"
          : "Full"
        : "Full";
    account.reputationScore = account.reputationScore ?? 100;
    account.securityInfo = account.securityInfo || " Thông Tin Đẹp (Chính chủ)";
    account.winRate = account.winRate || {
      overall: "55.0%",
      totalMatches: 1000,
      rankWinRate: "55.0%",
    };

    const flashSale = await getFlashSaleSettings();

    return NextResponse.json({
      success: true,
      flashSale,
      data: account,
    });
  } catch (error) {
    console.error("Lỗi GET /api/accounts/[id]:", error);
    return NextResponse.json(
      {
        success: false,
        message: "Lỗi máy chủ khi lấy chi tiết tài khoản",
        error: error.message,
      },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/accounts/[id]
 * Cập nhật một phần tài khoản (ví dụ: thay đổi trạng thái Còn hàng / Đã bán)
 */
export async function PATCH(request, { params }) {
  // 1. BẢO MẬT: Bắt buộc đăng nhập quyền Admin mới được cập nhật trạng thái/giá
  const authError = await verifyAdminSession();
  if (authError) return authError;

  try {
    await dbConnect();

    const { id } = params;
    if (!id) {
      return NextResponse.json(
        { success: false, message: "Mã tài khoản không hợp lệ" },
        { status: 400 }
      );
    }

    const body = await request.json();

    // Chỉ cho phép cập nhật các trường an toàn
    const allowedFields = ["status", "price", "originalPrice", "collectionTier", "description"];
    const updatePayload = {};
    for (const key of allowedFields) {
      if (body[key] !== undefined) {
        updatePayload[key] = body[key];
      }
    }

    // Kiểm tra tính hợp lệ của giá bán nếu có cập nhật
    if (updatePayload.price !== undefined) {
      const numPrice = Number(updatePayload.price);
      if (isNaN(numPrice) || numPrice < 0) {
        return NextResponse.json(
          { success: false, message: "Giá bán không hợp lệ (không được nhỏ hơn 0 VNĐ)." },
          { status: 400 }
        );
      }
      updatePayload.price = numPrice;
    }

    if (updatePayload.originalPrice !== undefined) {
      if (updatePayload.originalPrice === "" || updatePayload.originalPrice === null) {
        updatePayload.originalPrice = null;
      } else {
        const numOrig = Number(updatePayload.originalPrice);
        if (isNaN(numOrig) || numOrig < 0) {
          return NextResponse.json(
            { success: false, message: "Giá gốc niêm yết không hợp lệ." },
            { status: 400 }
          );
        }
        updatePayload.originalPrice = numOrig === 0 ? null : numOrig;
      }
    }

    if (
      updatePayload.originalPrice !== undefined &&
      updatePayload.originalPrice !== null &&
      updatePayload.price !== undefined &&
      updatePayload.originalPrice <= updatePayload.price
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Giá gốc niêm yết phải lớn hơn Giá bán thực tế (hoặc để trống nếu không giảm giá).",
        },
        { status: 400 }
      );
    }

    if (Object.keys(updatePayload).length === 0) {
      return NextResponse.json(
        { success: false, message: "Không có dữ liệu hợp lệ để cập nhật" },
        { status: 400 }
      );
    }

    const normalizedId = decodeURIComponent(String(id).trim());

    // Quản lý vòng đời tài khoản: Ghi nhận soldAt khi chuyển sang "Đã bán"
    if (updatePayload.status !== undefined) {
      if (updatePayload.status === "Đã bán") {
        const existing = await Account.findOne({
          $or: [
            { id: normalizedId },
            { id: normalizedId.toUpperCase() },
            { id: normalizedId.toLowerCase() },
          ],
        }).select("soldAt");

        if (!existing?.soldAt) {
          updatePayload.soldAt = new Date();
        }
      } else if (updatePayload.status === "Còn hàng") {
        updatePayload.soldAt = null;
        updatePayload.isImageCleaned = false;
      }
    }

    const updatedAccount = await Account.findOneAndUpdate(
      {
        $or: [
          { id: normalizedId },
          { id: normalizedId.toUpperCase() },
          { id: normalizedId.toLowerCase() },
        ],
      },
      { $set: updatePayload },
      { new: true, runValidators: true }
    ).lean();

    if (!updatedAccount) {
      return NextResponse.json(
        { success: false, message: `Không tìm thấy tài khoản #${normalizedId}` },
        { status: 404 }
      );
    }

    // Xóa cache trang chủ ngay sau khi cập nhật trạng thái
    try {
      revalidatePath("/", "layout");
      revalidatePath("/", "page");
      revalidatePath("/acc-vip", "page");
      revalidatePath("/acc-sinh-vien", "page");
      revalidatePath(`/acc/${updatedAccount.id}`, "page");
      revalidateTag("accounts");
    } catch (revalErr) {
      console.warn("Revalidate warning:", revalErr);
    }

    return NextResponse.json({
      success: true,
      message: `Cập nhật tài khoản #${updatedAccount.id} thành công!`,
      data: updatedAccount,
    });
  } catch (error) {
    console.error("Lỗi PATCH /api/accounts/[id]:", error);
    return NextResponse.json(
      {
        success: false,
        message: "Lỗi máy chủ khi cập nhật tài khoản",
        error: error.message,
      },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/accounts/[id]
 * Cập nhật toàn diện thông tin tài khoản bằng findByIdAndUpdate
 * Hỗ trợ nhận _id từ body hoặc URL params
 * Tự động phát hiện ảnh cũ bị xóa để dọn dẹp trên Cloudinary
 */
export async function PUT(request, { params }) {
  // 1. BẢO MẬT: Bắt buộc đăng nhập quyền Admin mới được chỉnh sửa thông tin tài khoản
  const authError = await verifyAdminSession();
  if (authError) return authError;

  try {
    await dbConnect();

    const { id } = params;
    const body = await request.json();

    // 1. Xác định _id của tài khoản trong MongoDB
    let targetObjectId = null;
    if (body._id && mongoose.Types.ObjectId.isValid(body._id)) {
      targetObjectId = body._id;
    } else if (id && mongoose.Types.ObjectId.isValid(id)) {
      targetObjectId = id;
    } else if (id) {
      // Nếu id trên URL là mã acc (ví dụ: MLBB-VIP-001), tìm doc để lấy _id
      const existing = await Account.findOne({
        $or: [{ id: id }, { id: id.toUpperCase() }, { id: id.toLowerCase() }],
      }).select("_id images screenshots");
      if (existing) {
        targetObjectId = existing._id;
      }
    }

    if (!targetObjectId) {
      return NextResponse.json(
        { success: false, message: "Không tìm thấy _id hợp lệ của tài khoản để cập nhật." },
        { status: 400 }
      );
    }

    // 2. Lấy dữ liệu cũ trước khi update để so sánh dọn dẹp ảnh Cloudinary
    const oldAccount = await Account.findById(targetObjectId).lean();
    if (!oldAccount) {
      return NextResponse.json(
        { success: false, message: "Tài khoản không tồn tại trong hệ thống." },
        { status: 404 }
      );
    }

    // 3. Chuẩn bị dữ liệu cập nhật
    const updateData = {};

    if (body.title !== undefined) updateData.title = String(body.title).trim();
    if (body.price !== undefined) {
      const numPrice = Number(body.price);
      if (isNaN(numPrice) || numPrice < 0) {
        return NextResponse.json(
          { success: false, message: "Giá bán không hợp lệ (không được nhỏ hơn 0 VNĐ)." },
          { status: 400 }
        );
      }
      updateData.price = numPrice;
    }
    if (body.originalPrice !== undefined) {
      if (body.originalPrice === "" || body.originalPrice === null) {
        updateData.originalPrice = null;
      } else {
        const numOrig = Number(body.originalPrice);
        if (isNaN(numOrig) || numOrig < 0) {
          return NextResponse.json(
            { success: false, message: "Giá gốc niêm yết không hợp lệ." },
            { status: 400 }
          );
        }
        const effectiveCheckPrice =
          updateData.price !== undefined ? updateData.price : Number(oldAccount.price) || 0;
        if (numOrig === 0) {
          updateData.originalPrice = null;
        } else if (numOrig <= effectiveCheckPrice) {
          return NextResponse.json(
            {
              success: false,
              message: "Giá gốc niêm yết phải lớn hơn Giá bán thực tế (hoặc để trống nếu không giảm giá).",
            },
            { status: 400 }
          );
        } else {
          updateData.originalPrice = numOrig;
        }
      }
    } else if (
      updateData.price !== undefined &&
      oldAccount.originalPrice &&
      Number(oldAccount.originalPrice) <= updateData.price
    ) {
      // Nếu Admin tăng giá bán vượt quá giá gốc cũ mà không sửa giá gốc -> tự xóa giá gốc cũ để tránh lỗi giảm giá âm
      updateData.originalPrice = null;
    }
    if (body.collectionTier !== undefined) updateData.collectionTier = body.collectionTier;
    if (body.heroCount !== undefined) updateData.heroCount = Number(body.heroCount) || 0;
    if (body.skinCount !== undefined) updateData.skinCount = Number(body.skinCount) || 0;
    if (body.status !== undefined) {
      updateData.status = body.status;
      if (body.status === "Đã bán") {
        if (!oldAccount.soldAt) {
          updateData.soldAt = new Date();
        }
      } else if (body.status === "Còn hàng") {
        updateData.soldAt = null;
        updateData.isImageCleaned = false;
      }
    }
    if (body.emblems !== undefined) updateData.emblems = body.emblems;
    if (body.description !== undefined) updateData.description = String(body.description).trim();

    // Chuẩn hóa highlightSkins (từ chuỗi sang mảng hoặc giữ mảng)
    if (body.highlightSkins !== undefined) {
      if (typeof body.highlightSkins === "string") {
        updateData.highlightSkins = body.highlightSkins
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
      } else if (Array.isArray(body.highlightSkins)) {
        updateData.highlightSkins = body.highlightSkins.map((s) => String(s).trim()).filter(Boolean);
      }
    }

    // Cập nhật danh sách ảnh (images & screenshots)
    if (Array.isArray(body.images)) {
      updateData.images = body.images;
      updateData.screenshots = body.images.map((url, idx) => ({
        id: idx + 1,
        title: `Ảnh in-game #${idx + 1}`,
        caption: `Chi tiết tài khoản #${oldAccount.id}`,
        imageUrl: url,
      }));
    }

    // 4. Thực thi findByIdAndUpdate để lưu dữ liệu mới vào MongoDB
    const updatedAccount = await Account.findByIdAndUpdate(
      targetObjectId,
      { $set: updateData },
      { new: true, runValidators: true }
    ).lean();

    // 5. Tự động dọn dẹp ảnh cũ trên Cloudinary (thu thập link cũ từ cả images và screenshots)
    if (Array.isArray(body.images)) {
      const oldUrls = new Set([
        ...(Array.isArray(oldAccount.images) ? oldAccount.images : []),
        ...(Array.isArray(oldAccount.screenshots)
          ? oldAccount.screenshots.map((s) => s.imageUrl).filter(Boolean)
          : []),
      ]);

      const newUrls = new Set(body.images);
      const deletedImages = Array.from(oldUrls).filter((oldUrl) => oldUrl && !newUrls.has(oldUrl));

      if (deletedImages.length > 0) {
        try {
          const { deleteMultipleFromCloudinary } = await import("@/lib/cloudinary");
          // Bắt buộc dùng await để Serverless container không bị freeze trước khi lệnh xóa tới Cloudinary
          await deleteMultipleFromCloudinary(deletedImages);
          console.log(`[Cloudinary Cleanup] Đã xóa thành công ${deletedImages.length} ảnh cũ trên Cloudinary.`);
        } catch (cleanErr) {
          console.warn("[Cloudinary Cleanup Warning] Không thể xóa ảnh cũ:", cleanErr.message);
        }
      }
    }

    // 6. Xóa cache On-demand ISR để trang chủ & trang chi tiết cập nhật tức thì
    try {
      revalidatePath("/", "layout");
      revalidatePath("/", "page");
      revalidatePath(`/acc/${updatedAccount.id}`, "page");
      revalidatePath("/admin", "page");
      revalidatePath("/acc-vip", "page");
      revalidatePath("/acc-sinh-vien", "page");
      revalidateTag("accounts");
    } catch (revalErr) {
      console.warn("Revalidate warning:", revalErr);
    }

    return NextResponse.json({
      success: true,
      message: `Cập nhật tài khoản #${updatedAccount.id} thành công!`,
      data: updatedAccount,
    });
  } catch (error) {
    console.error("Lỗi PUT /api/accounts/[id]:", error);
    return NextResponse.json(
      {
        success: false,
        message: "Lỗi máy chủ khi cập nhật tài khoản.",
        error: error.message,
      },
      { status: 500 }
    );
  }
}
