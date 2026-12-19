"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { getOptimizedImageUrl } from "@/lib/imageOptimizer";
import { useSession, signOut } from "next-auth/react";
import {
  PlusCircle,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ArrowLeft,
  Eye,
  Database,
  List,
  LogOut,
  UploadCloud,
  ImageIcon,
  X,
  Sparkles,
  ToggleLeft,
  ToggleRight,
  Edit,
  Trash2,
  Clock,
  Zap,
} from "lucide-react";
import AdminFlashSalePanel from "@/components/AdminFlashSalePanel";
import AdminDiscountHelper from "@/components/AdminDiscountHelper";
import {
  FlashSaleSettings,
  computeEffectivePricing,
  formatVND,
} from "@/lib/pricing";

interface AccountFormData {
  id: string;
  title: string;
  price: number | "";
  originalPrice: number | "";
  rank?: string;
  collectionTier: string;
  heroCount: number | "";
  skinCount: number | "";
  highlightSkins: string; // Phân cách bằng dấu phẩy
  status: string;
  emblems: string; // "Full" | "Gần Full"
  description: string;
}

const initialForm: AccountFormData = {
  id: "",
  title: "",
  price: "",
  originalPrice: "",
  rank: "Thần Thoại",
  collectionTier: "Sưu tập siêu cấp",
  heroCount: 80,
  skinCount: 100,
  highlightSkins: "Gusion - Cosmic Gleam (Legend), Chou - Iori Yagami (KOF)",
  status: "Còn hàng",
  emblems: "Full",
  description: "Tài khoản chính chủ trắng thông tin, bảo hành đổi trả vĩnh viễn.",
};

export default function AdminPage() {
  const { data: session, status } = useSession();
  const router = useRouter();

  const [formData, setFormData] = useState<AccountFormData>(initialForm);
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Điều hướng về trang đăng nhập nếu chưa xác thực
  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/auth/login?callbackUrl=/admin");
    }
  }, [status, router]);

  // State quản lý danh sách URL ảnh Cloudinary đã tải lên
  const [uploadedImages, setUploadedImages] = useState<string[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string>("");

  // Danh sách tài khoản hiện có trong Database để đối soát nhanh
  const [existingAccounts, setExistingAccounts] = useState<any[]>([]);
  const [activeFlashSale, setActiveFlashSale] = useState<FlashSaleSettings | null>(
    null
  );
  const [loadingList, setLoadingList] = useState(true);

  // State cho việc cập nhật trạng thái nhanh
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);

  // Tải danh sách tài khoản hiện có
  const loadExistingAccounts = async () => {
    setLoadingList(true);
    try {
      const res = await fetch("/api/accounts?status=ALL&limit=500", { cache: "no-store" });
      const data = await res.json();
      if (data.success) {
        setExistingAccounts(data.data || []);
        if (data.flashSale) {
          setActiveFlashSale(data.flashSale);
        }
      }
    } catch (err) {
      console.error("Lỗi khi tải danh sách:", err);
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    loadExistingAccounts();
  }, []);

  // Hàm cập nhật trạng thái tài khoản (Còn hàng <-> Đã bán)
  const handleToggleStatus = async (accId: string, currentStatus: string) => {
    const newStatus = currentStatus === "Còn hàng" ? "Đã bán" : "Còn hàng";
    setUpdatingStatusId(accId);
    try {
      const res = await fetch(`/api/accounts/${encodeURIComponent(accId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      const result = await res.json();
      if (!res.ok || !result.success) {
        throw new Error(result.message || "Không thể cập nhật trạng thái");
      }
      // Cập nhật ngay trong state không cần reload toàn bộ
      setExistingAccounts((prev) =>
        prev.map((a) => (a.id === accId ? { ...a, status: newStatus } : a))
      );
      router.refresh();
    } catch (err: any) {
      alert(`Lỗi: ${err.message}`);
    } finally {
      setUpdatingStatusId(null);
    }
  };

  // Trạng thái chạy dọn dẹp ảnh các acc đã bán > 10 ngày
  const [isCleaning, setIsCleaning] = useState(false);

  const handleCleanupSoldAccounts = async () => {
    const confirmed = window.confirm(
      "Hệ thống sẽ quét các tài khoản đã bán từ 10 ngày trước và xóa toàn bộ ảnh chi tiết trên Cloudinary (chỉ giữ lại 1 ảnh thumbnail đại diện làm lịch sử giao dịch).\n\nBạn có chắc chắn muốn thực hiện dọn dẹp ngay bây giờ?"
    );
    if (!confirmed) return;

    setIsCleaning(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await fetch("/api/cron/cleanup-sold", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ days: 10 }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Không thể dọn dẹp ảnh tài khoản");
      }

      setSuccessMsg(data.message);
      await loadExistingAccounts();
      router.refresh();
    } catch (err: any) {
      setErrorMsg(err.message || "Lỗi khi thực thi dọn dẹp ảnh");
    } finally {
      setIsCleaning(false);
    }
  };

  // Xử lý thay đổi input văn bản/số
  const handleChange = (
    e: React.ChangeEvent<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >
  ) => {
    const { name, value, type } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === "number" ? (value === "" ? "" : Number(value)) : value,
    }));
  };

  // Nén ảnh nếu dung lượng vượt quá ngưỡng (> 300KB) trước khi tải lên Cloudinary
  const compressImageIfNeeded = async (file: File): Promise<File> => {
    // Ngưỡng 300KB: Tự động nén và chuyển sang định dạng WebP để tiết kiệm tối đa dung lượng Cloudinary
    if (file.size <= 300 * 1024 || !file.type.startsWith("image/")) {
      return file;
    }

    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = (event) => {
        const img = new window.Image();
        img.src = event.target?.result as string;
        img.onload = () => {
          const canvas = document.createElement("canvas");
          const MAX_WIDTH = 1920;
          const MAX_HEIGHT = 1080;
          let width = img.width;
          let height = img.height;

          if (width > height) {
            if (width > MAX_WIDTH) {
              height = Math.round((height * MAX_WIDTH) / width);
              width = MAX_WIDTH;
            }
          } else {
            if (height > MAX_HEIGHT) {
              width = Math.round((width * MAX_HEIGHT) / height);
              height = MAX_HEIGHT;
            }
          }

          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          ctx?.drawImage(img, 0, 0, width, height);

          canvas.toBlob(
            (blob) => {
              if (blob) {
                const compressedFile = new File(
                  [blob],
                  file.name.replace(/\.[^.]+$/, ".webp"),
                  {
                    type: "image/webp",
                    lastModified: Date.now(),
                  }
                );
                resolve(compressedFile);
              } else {
                resolve(file);
              }
            },
            "image/webp",
            0.82
          );
        };
        img.onerror = () => resolve(file);
      };
      reader.onerror = () => resolve(file);
    });
  };

  // Xử lý chọn nhiều file ảnh & tự động upload từng ảnh lên Cloudinary
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsUploading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    const fileList = Array.from(files);
    const successfullyUploadedUrls: string[] = [];
    let errorCount = 0;
    let lastErrorMsg = "";

    for (let i = 0; i < fileList.length; i++) {
      const originalFile = fileList[i];
      setUploadProgress(
        `Đang xử lý & tải lên ảnh ${i + 1}/${fileList.length} (${originalFile.name})...`
      );

      try {
        const fileToUpload = await compressImageIfNeeded(originalFile);
        let imageUrl = "";

        // 1. Thử tải trực tiếp lên Cloudinary bằng Unsigned Preset (Nhanh, không cần API Secret, không giới hạn Vercel)
        try {
          const directFormData = new FormData();
          directFormData.append("file", fileToUpload);
          directFormData.append("upload_preset", "mlbb_preset");

          const directRes = await fetch("https://api.cloudinary.com/v1_1/daksfvybx/image/upload", {
            method: "POST",
            body: directFormData,
          });

          const directData = await directRes.json();
          if (directRes.ok && directData.secure_url) {
            imageUrl = directData.secure_url;
          }
        } catch {
          // Bỏ qua nếu chưa cấu hình unsigned preset, chuyển sang fallback
        }

        // 2. Nếu direct unsigned chưa có preset, fallback qua API route nội bộ
        if (!imageUrl) {
          const singleFormData = new FormData();
          singleFormData.append("file", fileToUpload);

          const res = await fetch("/api/upload", {
            method: "POST",
            body: singleFormData,
          });

          const result = await res.json();
          if (res.ok && result.success && result.urls?.length > 0) {
            imageUrl = result.urls[0];
          } else {
            errorCount++;
            lastErrorMsg = result?.message || `Lỗi tải ảnh ${originalFile.name}`;
            console.error(`Lỗi tải ảnh ${originalFile.name}:`, lastErrorMsg);
          }
        }

        if (imageUrl) {
          successfullyUploadedUrls.push(imageUrl);
        }
      } catch (uploadErr: any) {
        errorCount++;
        lastErrorMsg = uploadErr?.message || "Lỗi kết nối khi gửi ảnh.";
        console.error(`Lỗi kết nối khi tải ảnh ${originalFile.name}:`, uploadErr);
      }
    }

    if (successfullyUploadedUrls.length > 0) {
      setUploadedImages((prev) => [...prev, ...successfullyUploadedUrls]);
      if (errorCount === 0) {
        setSuccessMsg(
          `📸 Đã upload thành công toàn bộ ${successfullyUploadedUrls.length} ảnh lên Cloudinary!`
        );
      } else {
        setSuccessMsg(
          `📸 Đã upload ${successfullyUploadedUrls.length} ảnh thành công (${errorCount} ảnh bị lỗi).`
        );
      }
    } else {
      setErrorMsg(
        lastErrorMsg ||
          "Không thể tải ảnh lên Cloudinary. Vui lòng kiểm tra lại kích thước ảnh hoặc đường truyền mạng."
      );
    }

    setIsUploading(false);
    setUploadProgress("");
    e.target.value = ""; // Reset input để cho phép chọn lại
  };

  // Xóa ảnh đã upload khỏi danh sách trước khi lưu
  const handleRemoveImage = (indexToRemove: number) => {
    setUploadedImages((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  // Submit Form: Lưu toàn bộ thông tin tài khoản và mảng URL ảnh vào MongoDB
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg(null);
    setErrorMsg(null);

    const numPrice = Number(formData.price);
    const numOriginal =
      formData.originalPrice !== "" && formData.originalPrice !== undefined
        ? Number(formData.originalPrice)
        : 0;

    if (numOriginal > 0 && numOriginal <= numPrice) {
      setErrorMsg(
        "Giá gốc ban đầu phải lớn hơn Giá bán thực tế (hoặc để trống nếu không giảm giá)."
      );
      return;
    }

    setSubmitting(true);

    const skinsArray = formData.highlightSkins
      ? formData.highlightSkins
          .split(",")
          .map((s) => s.trim())
          .filter((s) => s.length > 0)
      : [];

    // Chuyển mảng URL ảnh Cloudinary thành cấu trúc screenshots chuẩn
    const screenshotsArray =
      uploadedImages.length > 0
        ? uploadedImages.map((url, idx) => ({
            id: idx + 1,
            title:
              idx === 0
                ? "Ảnh Rank & Tổng Quan"
                : idx === 1
                ? "Bộ Sưu Tập Tướng & Skin"
                : `Ảnh In-Game #${idx + 1}`,
            caption: "Ảnh chụp màn hình thực tế",
            imageUrl: url,
          }))
        : [
            {
              id: 1,
              title: "Trang Cá Nhân & Rank",
              caption: `Huy hiệu Rank ${formData.rank}`,
              imageUrl: "",
            },
          ];

    const payload = {
      id: formData.id.trim().toUpperCase(),
      title: formData.title.trim(),
      price: Number(formData.price),
      originalPrice: formData.originalPrice ? Number(formData.originalPrice) : undefined,
      rank: formData.rank,
      collectionTier: formData.collectionTier,
      heroCount: Number(formData.heroCount) || 0,
      skinCount: Number(formData.skinCount) || 0,
      highlightSkins: skinsArray,
      status: formData.status,
      emblems: formData.emblems || "Full",
      description: formData.description,
      reputationScore: 100,
      securityInfo: "Thông Tin Đẹp",
      screenshots: screenshotsArray,
      images: uploadedImages, // Lưu mảng URL Cloudinary trực tiếp
    };

    try {
      const res = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = await res.json();

      if (!res.ok || !result.success) {
        throw new Error(result.message || "Không thể tạo tài khoản");
      }

      setSuccessMsg(
        `🎉 Tạo tài khoản #${payload.id} thành công với ${uploadedImages.length} ảnh đã lưu vào MongoDB!`
      );

      // Reset form & ảnh đã tải
      setFormData({
        ...initialForm,
        id: "",
        title: "",
      });
      setUploadedImages([]);

      // Cập nhật lại danh sách đối soát
      loadExistingAccounts();

      // Làm mới Router Cache phía client
      router.refresh();
    } catch (err: any) {
      setErrorMsg(err.message || "Đã xảy ra lỗi khi lưu vào cơ sở dữ liệu.");
    } finally {
      setSubmitting(false);
    }
  };

  if (status === "loading") {
    return (
      <div className="min-h-[80vh] flex items-center justify-center">
        <div className="flex items-center gap-3 text-gold-400">
          <RefreshCw className="w-6 h-6 animate-spin" />
          <span className="text-sm font-bold uppercase tracking-wider text-slate-300">
            Đang xác thực quyền quản trị...
          </span>
        </div>
      </div>
    );
  }

  if (status === "unauthenticated") {
    return null;
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-navy-800">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded text-[11px] font-black uppercase tracking-wider bg-red-600 text-white">
              ADMIN PANEL
            </span>
            <span className="text-xs text-slate-400">MLBB Account Manager</span>
          </div>
          <h1 className="text-2xl font-black uppercase text-slate-100 tracking-tight mt-1">
            Quản Trị Đăng Bán Tài Khoản
          </h1>
        </div>

        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="px-3.5 py-2 rounded-lg bg-navy-850 hover:bg-navy-800 border border-navy-700 text-xs font-bold text-slate-200 transition-colors flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Về Trang Chủ</span>
          </Link>
          <button
            type="button"
            onClick={handleCleanupSoldAccounts}
            disabled={isCleaning}
            className="px-3.5 py-2 rounded-lg bg-navy-850 hover:bg-navy-800 border border-gold-500/40 text-gold-300 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-sm"
            title="Quét và xóa ảnh chi tiết của các tài khoản đã bán từ 10 ngày trước"
          >
            <Trash2 className={`w-3.5 h-3.5 text-gold-400 ${isCleaning ? "animate-spin" : ""}`} />
            <span>{isCleaning ? "Đang dọn dẹp..." : "Dọn dẹp ảnh đã bán (>10 ngày)"}</span>
          </button>
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/auth/login" })}
            className="px-3 py-2 rounded-lg bg-red-950/60 hover:bg-red-900/60 border border-red-500/40 text-red-300 text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
            title="Đăng xuất quyền Admin"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Đăng Xuất</span>
          </button>
        </div>
      </div>

      {/* Thông báo Thành công hoặc Thất bại */}
      {successMsg && (
        <div className="p-4 rounded-xl bg-emerald-950/60 border border-emerald-500/50 text-emerald-300 text-sm flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <Link href="/" className="text-xs font-bold underline hover:text-white">
            Xem trên trang chủ →
          </Link>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-950/60 border border-red-500/50 text-red-300 text-sm flex items-center gap-2.5">
          <AlertCircle className="w-5 h-5 text-red-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* BẢNG ĐIỀU KHIỂN CHIẾN DỊCH FLASH SALE TOÀN SHOP */}
      <AdminFlashSalePanel
        onFlashSaleChanged={(settings) => setActiveFlashSale(settings)}
      />

      {/* FORM NHẬP THÔNG TIN TÀI KHOẢN MỚI */}
      <div className="bg-navy-900 border border-navy-700 rounded-2xl p-6 shadow-navy-card">
        <div className="flex items-center gap-2 pb-4 mb-5 border-b border-navy-800 text-gold-400">
          <PlusCircle className="w-5 h-5" />
          <h2 className="text-base font-bold uppercase tracking-wider text-slate-100">
            Form Thêm Tài Khoản MLBB Mới
          </h2>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Hàng 1: ID & Tiêu Đề */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-300 mb-1.5">
                Mã ID Tài Khoản <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                name="id"
                required
                placeholder="VD: MLBB-VIP-009"
                value={formData.id}
                onChange={handleChange}
                className="w-full px-3.5 py-2.5 bg-navy-950 border border-navy-700 rounded-xl text-sm font-mono text-gold-400 placeholder:text-slate-600 focus:outline-none focus:border-gold-500 uppercase"
              />
              <span className="text-[11px] text-slate-400">Mã ID phải là duy nhất</span>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold uppercase text-slate-300 mb-1.5">
                Tiêu đề rao bán <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                name="title"
                required
                placeholder="VD: Acc Thần Thoại Vinh Quang - Full Skin Collector Gusion & Chou"
                value={formData.title}
                onChange={handleChange}
                className="w-full px-3.5 py-2.5 bg-navy-950 border border-navy-700 rounded-xl text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-gold-500"
              />
            </div>
          </div>

          {/* Hàng 2: Giá Bán, Giá Gốc, Điểm Sưu Tập, Trạng Thái */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-300 mb-1.5">
                Giá bán (VNĐ) <span className="text-red-400">*</span>
              </label>
              <input
                type="number"
                name="price"
                required
                min={0}
                placeholder="VD: 1500000"
                value={formData.price}
                onChange={handleChange}
                className="w-full px-3.5 py-2.5 bg-navy-950 border border-navy-700 rounded-xl text-sm font-mono text-gold-400 placeholder:text-slate-600 focus:outline-none focus:border-gold-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-300 mb-1.5">
                Giá gốc ban đầu (VNĐ)
              </label>
              <input
                type="number"
                name="originalPrice"
                min={0}
                placeholder="VD: 2000000"
                value={formData.originalPrice}
                onChange={handleChange}
                className="w-full px-3.5 py-2.5 bg-navy-950 border border-navy-700 rounded-xl text-sm font-mono text-slate-300 placeholder:text-slate-600 focus:outline-none focus:border-gold-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-300 mb-1.5">
                Điểm Sưu Tập <span className="text-red-400">*</span>
              </label>
              <select
                name="collectionTier"
                value={formData.collectionTier}
                onChange={handleChange}
                className="w-full px-3.5 py-2.5 bg-navy-950 border border-navy-700 rounded-xl text-sm font-semibold text-slate-200 focus:outline-none focus:border-gold-500 cursor-pointer"
              >
                <option value="Sưu tập thiên hà">Sưu tập thiên hà</option>
                <option value="Nhà đại sưu tập">Nhà đại sưu tập</option>
                <option value="Sưu tập siêu cấp">Sưu tập siêu cấp</option>
                <option value="Sưu tập truyền kỳ">Sưu tập truyền kỳ</option>
                <option value="Khác">Khác (Điểm sưu tập khác)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-300 mb-1.5">
                Trạng thái <span className="text-red-400">*</span>
              </label>
              <select
                name="status"
                value={formData.status}
                onChange={handleChange}
                className="w-full px-3.5 py-2.5 bg-navy-950 border border-navy-700 rounded-xl text-sm font-semibold text-slate-200 focus:outline-none focus:border-gold-500 cursor-pointer"
              >
                <option value="Còn hàng">Còn hàng</option>
                <option value="Đã bán">Đã bán</option>
              </select>
            </div>
          </div>

          {/* Công cụ tạo giảm giá 1 chạm & Xem trước */}
          <AdminDiscountHelper
            price={formData.price}
            originalPrice={formData.originalPrice}
            onUpdate={(next) =>
              setFormData((prev) => ({
                ...prev,
                ...(next.price !== undefined ? { price: next.price } : {}),
                ...(next.originalPrice !== undefined
                  ? { originalPrice: next.originalPrice }
                  : {}),
              }))
            }
          />

          {/* =================================================================== */}
          {/* MỤC UPLOAD ẢNH CHỤP IN-GAME LÊN CLOUDINARY                          */}
          {/* =================================================================== */}
          <div className="p-5 rounded-2xl bg-navy-950 border border-navy-800 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-gold-400" />
                  <span>Ảnh Chụp Màn Hình Game (Rank, Tướng, Skin)</span>
                </label>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Chọn một hoặc nhiều file ảnh (.png, .jpg, .webp). Hệ thống sẽ tự động upload lên Cloudinary.
                </p>
              </div>

              {uploadedImages.length > 0 && (
                <span className="text-xs font-mono font-bold text-gold-400 bg-navy-900 px-2.5 py-1 rounded-md border border-gold-500/30">
                  {uploadedImages.length} ảnh đã sẵn sàng
                </span>
              )}
            </div>

            {/* Input chọn nhiều file ảnh */}
            <div className="relative">
              <input
                type="file"
                multiple
                accept="image/*"
                disabled={isUploading}
                onChange={handleImageUpload}
                id="screenshot-files"
                className="hidden"
              />
              <label
                htmlFor="screenshot-files"
                className={`w-full py-6 px-4 rounded-xl border-2 border-dashed flex flex-col items-center justify-center gap-2 cursor-pointer transition-all ${
                  isUploading
                    ? "border-gold-500/40 bg-navy-900/40 opacity-70 cursor-wait"
                    : "border-navy-700 hover:border-gold-400 bg-navy-900/60 hover:bg-navy-900"
                }`}
              >
                {isUploading ? (
                  <>
                    <RefreshCw className="w-8 h-8 text-gold-400 animate-spin" />
                    <span className="text-xs font-bold text-gold-300">
                      {uploadProgress || "Đang tải ảnh lên Cloudinary... Vui lòng đợi"}
                    </span>
                  </>
                ) : (
                  <>
                    <UploadCloud className="w-8 h-8 text-gold-400" />
                    <span className="text-xs font-bold text-slate-200">
                      Bấm vào đây để chọn nhiều file ảnh từ máy tính
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Tự động tối ưu dung lượng & upload trực tiếp lên Cloudinary
                    </span>
                  </>
                )}
              </label>
            </div>

            {/* Xem trước (Preview) danh sách ảnh đã upload */}
            {uploadedImages.length > 0 && (
              <div className="pt-2">
                <div className="text-[11px] font-bold uppercase text-slate-400 mb-2">
                  Danh sách ảnh sẽ lưu vào tài khoản:
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
                  {uploadedImages.map((url, idx) => (
                    <div
                      key={idx}
                      className="group relative aspect-video rounded-xl overflow-hidden bg-navy-900 border border-navy-700 hover:border-gold-400 transition-all shadow-sm"
                    >
                      <Image
                        src={getOptimizedImageUrl(url, { width: 300 })}
                        alt={`Ảnh ${idx + 1}`}
                        fill
                        sizes="160px"
                        className="object-cover"
                        unoptimized
                      />
                      <div className="absolute top-1 left-1 px-1.5 py-0.5 rounded text-[9px] font-mono font-bold bg-black/80 text-gold-400">
                        #{idx + 1}
                      </div>

                      {/* Nút xóa ảnh khỏi danh sách */}
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(idx)}
                        className="absolute top-1 right-1 p-1 rounded-full bg-red-600/90 hover:bg-red-500 text-white transition-opacity opacity-0 group-hover:opacity-100 cursor-pointer shadow-md"
                        title="Xóa ảnh này"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Hàng 3: Số Tướng, Số Skin */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-300 mb-1.5">
                Số lượng tướng
              </label>
              <input
                type="number"
                name="heroCount"
                min={0}
                value={formData.heroCount}
                onChange={handleChange}
                className="w-full px-3.5 py-2.5 bg-navy-950 border border-navy-700 rounded-xl text-sm font-mono text-slate-200 focus:outline-none focus:border-gold-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-300 mb-1.5">
                Số lượng skin
              </label>
              <input
                type="number"
                name="skinCount"
                min={0}
                value={formData.skinCount}
                onChange={handleChange}
                className="w-full px-3.5 py-2.5 bg-navy-950 border border-navy-700 rounded-xl text-sm font-mono text-slate-200 focus:outline-none focus:border-gold-500"
              />
            </div>
          </div>

          {/* Hàng 4: Danh Sách Skin Hiếm */}
          <div>
            <label className="block text-xs font-bold uppercase text-slate-300 mb-1.5">
              Danh sách Skin hiếm (Phân cách bằng dấu phẩy)
            </label>
            <input
              type="text"
              name="highlightSkins"
              placeholder="VD: Granger - Starfall Knight (Legend), Ling - Serene Plume (Collector), Chou - Iori Yagami (KOF)"
              value={formData.highlightSkins}
              onChange={handleChange}
              className="w-full px-3.5 py-2.5 bg-navy-950 border border-navy-700 rounded-xl text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-gold-500"
            />
          </div>

          {/* Hàng 5: Bảng Ngọc & Mô tả */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase text-slate-300 mb-1.5">
                Tình trạng Bảng ngọc
              </label>
              <select
                name="emblems"
                value={formData.emblems}
                onChange={handleChange}
                className="w-full px-3.5 py-2.5 bg-navy-950 border border-navy-700 rounded-xl text-sm text-slate-100 focus:outline-none focus:border-gold-500"
              >
                <option value="Full">Full (Đầy đủ bảng ngọc max cấp)</option>
                <option value="Gần Full">Gần Full (Đã nâng gần hết)</option>
              </select>
              <p className="text-[11px] text-slate-500 mt-1">
                * Khách hàng có thể xem chi tiết từng cấp ngọc ở ảnh chụp màn hình in-game.
              </p>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase text-slate-300 mb-1.5">
                Mô tả tài khoản
              </label>
              <textarea
                name="description"
                rows={2}
                value={formData.description}
                onChange={handleChange}
                className="w-full px-3.5 py-2 bg-navy-950 border border-navy-700 rounded-xl text-sm text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-gold-500"
              />
            </div>
          </div>

          {/* Nút Submit POST */}
          <div className="pt-3 border-t border-navy-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => {
                setFormData(initialForm);
                setUploadedImages([]);
              }}
              className="px-4 py-2.5 rounded-xl text-xs font-bold uppercase text-slate-400 hover:text-white bg-navy-850 hover:bg-navy-800 transition-colors"
            >
              Làm mới form
            </button>

            <button
              type="submit"
              disabled={submitting || isUploading}
              className="px-6 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider text-navy-950 bg-gradient-to-r from-gold-400 via-amber-400 to-gold-500 hover:from-gold-300 hover:to-amber-400 shadow-gold-sm transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Đang lưu vào MongoDB...</span>
                </>
              ) : (
                <>
                  <PlusCircle className="w-4 h-4" />
                  <span>LƯU TÀI KHOẢN KÈM {uploadedImages.length} ẢNH</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* DANH SÁCH TÀI KHOẢN HIỆN CÓ ĐỂ ADMIN QUẢN LÝ NHANH */}
      <div className="bg-navy-900 border border-navy-700 rounded-2xl p-6 shadow-navy-card space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-navy-800">
          <div className="flex items-center gap-2 text-slate-200">
            <List className="w-5 h-5 text-gold-400" />
            <h3 className="text-sm font-bold uppercase tracking-wider">
              Tài Khoản Hiện Có Trong Database ({existingAccounts.length})
            </h3>
          </div>

          <button
            onClick={loadExistingAccounts}
            className="text-xs text-gold-400 hover:text-gold-300 flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? "animate-spin" : ""}`} />
            <span>Làm mới danh sách</span>
          </button>
        </div>

        {loadingList ? (
          <div className="py-8 text-center text-xs text-slate-400 flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-gold-400" />
            <span>Đang tải danh sách từ MongoDB...</span>
          </div>
        ) : existingAccounts.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            Chưa có tài khoản nào trong database. Hãy dùng form phía trên để thêm mới!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-navy-950 text-slate-400 uppercase font-bold border-b border-navy-800">
                <tr>
                  <th className="py-3 px-3">Mã ID</th>
                  <th className="py-3 px-3">Ảnh</th>
                  <th className="py-3 px-3">Tiêu đề</th>
                  <th className="py-3 px-3">Giá bán</th>
                  <th className="py-3 px-3">Điểm Sưu Tập</th>
                  <th className="py-3 px-3">Tướng / Skin</th>
                  <th className="py-3 px-3">Trạng thái</th>
                  <th className="py-3 px-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-800">
                {existingAccounts.map((acc: any) => {
                  const firstImg =
                    acc.images?.[0] || acc.screenshots?.[0]?.imageUrl || "";

                  return (
                    <tr key={acc.id} className="hover:bg-navy-850/50 transition-colors">
                      <td className="py-3 px-3 font-mono font-bold text-gold-400">
                        #{acc.id}
                      </td>
                      <td className="py-3 px-3">
                        {firstImg ? (
                          <div className="relative w-10 h-7 rounded overflow-hidden border border-navy-700">
                            <Image
                              src={getOptimizedImageUrl(firstImg, { width: 100 })}
                              alt={acc.id}
                              fill
                              sizes="40px"
                              className="object-cover"
                              unoptimized
                            />
                          </div>
                        ) : (
                          <div className="w-10 h-7 rounded bg-navy-950 border border-navy-700 flex items-center justify-center text-[9px] text-slate-500">
                            HUD
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-slate-200 max-w-xs truncate font-medium">
                        {acc.title}
                      </td>
                      <td className="py-3 px-3 font-mono">
                        <div className="font-bold text-slate-100">
                          {formatVND(acc.price)}
                        </div>
                        {acc.originalPrice && acc.originalPrice > acc.price && (
                          <div className="flex items-center gap-1 mt-0.5">
                            <span className="text-[10px] text-slate-500 line-through">
                              {formatVND(acc.originalPrice)}
                            </span>
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-black bg-red-600/20 text-red-300 border border-red-500/30">
                              -
                              {Math.round(
                                ((acc.originalPrice - acc.price) / acc.originalPrice) *
                                  100
                              )}
                              %
                            </span>
                          </div>
                        )}
                        {(() => {
                          const eff = computeEffectivePricing(acc, activeFlashSale);
                          if (!eff.isFlashSaleApplied) return null;
                          return (
                            <div className="mt-0.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-500/15 text-gold-300 border border-gold-500/30">
                              <Zap className="w-2.5 h-2.5 fill-current" />
                              <span>Sale: {formatVND(eff.finalPrice)}</span>
                            </div>
                          );
                        })()}
                      </td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-navy-950 border border-gold-500/30 text-gold-300 inline-block">
                          {acc.collectionTier || "Sưu tập truyền kỳ"}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-slate-400 font-mono">
                        {acc.heroCount} / {acc.skinCount}
                      </td>
                      <td className="py-3 px-3">
                        <button
                          onClick={() => handleToggleStatus(acc.id, acc.status)}
                          disabled={updatingStatusId === acc.id}
                          title={acc.status === "Còn hàng" ? "Nhấn để đánh dấu Đã bán" : "Nhấn để mở lại Còn hàng"}
                          className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[10px] font-bold border transition-all cursor-pointer disabled:opacity-50 ${
                            acc.status === "Còn hàng"
                              ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-red-500/20 hover:text-red-300 hover:border-red-500/40"
                              : "bg-red-500/20 text-red-300 border-red-500/40 hover:bg-emerald-500/20 hover:text-emerald-300 hover:border-emerald-500/40"
                          }`}
                        >
                          {updatingStatusId === acc.id ? (
                            <RefreshCw className="w-3 h-3 animate-spin" />
                          ) : acc.status === "Còn hàng" ? (
                            <ToggleRight className="w-3.5 h-3.5" />
                          ) : (
                            <ToggleLeft className="w-3.5 h-3.5" />
                          )}
                          <span>{updatingStatusId === acc.id ? "Đang lưu..." : acc.status}</span>
                        </button>
                        {acc.status === "Đã bán" && (
                          <div className="mt-1 flex items-center gap-1 text-[9px]">
                            {acc.isImageCleaned ? (
                              <span className="text-emerald-400 font-medium">✓ Đã dọn dẹp ảnh</span>
                            ) : acc.soldAt ? (
                              (() => {
                                const days = Math.floor(
                                  (Date.now() - new Date(acc.soldAt).getTime()) /
                                    (1000 * 60 * 60 * 24)
                                );
                                return days >= 10 ? (
                                  <span className="text-amber-400 font-bold flex items-center gap-0.5">
                                    <Clock className="w-2.5 h-2.5" /> Chờ dọn ({days} ngày)
                                  </span>
                                ) : (
                                  <span className="text-slate-400 flex items-center gap-0.5">
                                    <Clock className="w-2.5 h-2.5" /> Đã bán {days} ngày
                                  </span>
                                );
                              })()
                            ) : (
                              <span className="text-slate-500">Đã bán gần đây</span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <div className="flex items-center justify-end gap-2.5">
                          <Link
                            href={`/admin/edit/${acc.id}`}
                            className="inline-flex items-center gap-1 text-[11px] text-blue-400 hover:text-blue-300 font-semibold hover:underline"
                          >
                            <Edit className="w-3.5 h-3.5" />
                            <span>Sửa</span>
                          </Link>
                          <span className="text-slate-600">|</span>
                          <Link
                            href={`/acc/${acc.id}`}
                            target="_blank"
                            className="inline-flex items-center gap-1 text-[11px] text-gold-400 hover:text-gold-300 font-semibold hover:underline"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Xem</span>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
