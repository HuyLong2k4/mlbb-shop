"use client";

import React, { useState, useEffect } from "react";
import {
  Zap,
  Clock,
  Save,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  ToggleLeft,
  ToggleRight,
} from "lucide-react";
import {
  FlashSaleSettings,
  isFlashSaleLive,
  formatCountdownParts,
} from "@/lib/pricing";

interface AdminFlashSalePanelProps {
  onFlashSaleChanged?: (settings: FlashSaleSettings) => void;
}

/**
 * Chuyển ISO string sang định dạng YYYY-MM-DDTHH:mm của input datetime-local (theo giờ máy local)
 */
function isoToLocalDatetimeInput(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const tzOffsetMs = d.getTimezoneOffset() * 60000;
  const localISOTime = new Date(d.getTime() - tzOffsetMs).toISOString().slice(0, 16);
  return localISOTime;
}

export default function AdminFlashSalePanel({
  onFlashSaleChanged,
}: AdminFlashSalePanelProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [percent, setPercent] = useState<number>(10);
  const [title, setTitle] = useState("FLASH SALE TOÀN SHOP");
  const [bannerText, setBannerText] = useState("");
  const [endAtInput, setEndAtInput] = useState("");
  const [defaultAnnouncement, setDefaultAnnouncement] = useState(
    "Bảo hành uy tín 3 tháng • Giao dịch nhanh chóng • Hỗ trợ 24/7"
  );

  const [savedSettings, setSavedSettings] = useState<FlashSaleSettings | null>(
    null
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  useEffect(() => {
    const loadSettings = async () => {
      setLoading(true);
      try {
        const res = await fetch("/api/settings/flash-sale", { cache: "no-store" });
        const json = await res.json();
        if (res.ok && json?.success && json.data) {
          const s: FlashSaleSettings = json.data;
          setSavedSettings(s);
          setEnabled(Boolean(s.flashSaleEnabled));
          setPercent(Number(s.flashSalePercent) || 10);
          setTitle(s.flashSaleTitle || "FLASH SALE TOÀN SHOP");
          setBannerText(s.flashSaleBannerText || "");
          setEndAtInput(isoToLocalDatetimeInput(s.flashSaleEndAt));
          setDefaultAnnouncement(
            s.defaultAnnouncementText ||
              "Bảo hành uy tín 3 tháng • Giao dịch nhanh chóng • Hỗ trợ 24/7"
          );
          onFlashSaleChanged?.(s);
        }
      } catch (err) {
        console.error("Không thể tải cấu hình Flash Sale:", err);
      } finally {
        setLoading(false);
      }
    };
    loadSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!savedSettings?.flashSaleEnabled || !savedSettings?.flashSaleEndAt) return;
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [savedSettings?.flashSaleEnabled, savedSettings?.flashSaleEndAt]);

  const applyDurationHours = (hours: number | null) => {
    if (hours === null) {
      setEndAtInput("");
      return;
    }
    const target = new Date(Date.now() + hours * 3600 * 1000);
    setEndAtInput(isoToLocalDatetimeInput(target.toISOString()));
  };

  const handleSave = async (nextEnabledOverride?: boolean) => {
    const targetEnabled =
      nextEnabledOverride !== undefined ? nextEnabledOverride : enabled;
    setSaving(true);
    setMsg(null);

    try {
      let endAtIso: string | null = null;
      if (endAtInput) {
        const parsed = new Date(endAtInput);
        if (isNaN(parsed.getTime())) {
          throw new Error("Thời gian kết thúc không hợp lệ.");
        }
        if (targetEnabled && parsed.getTime() <= Date.now()) {
          throw new Error(
            "Thời gian kết thúc đã qua! Hãy bấm chọn nhanh (+6 giờ, +24 giờ...) hoặc xóa thời gian giới hạn."
          );
        }
        endAtIso = parsed.toISOString();
      }

      const res = await fetch("/api/settings/flash-sale", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          flashSaleEnabled: targetEnabled,
          flashSalePercent: Number(percent) || 0,
          flashSaleTitle: title,
          flashSaleBannerText: bannerText,
          flashSaleEndAt: endAtIso,
          defaultAnnouncementText: defaultAnnouncement,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Không thể lưu cấu hình Flash Sale.");
      }

      setEnabled(Boolean(json.data.flashSaleEnabled));
      setSavedSettings(json.data);
      setNowMs(Date.now());
      setMsg({ type: "ok", text: json.message });
      onFlashSaleChanged?.(json.data);

      // Báo cho thanh Navbar cập nhật ngay lập tức
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("flash-sale-updated"));
      }
    } catch (err: any) {
      setMsg({
        type: "err",
        text: err.message || "Lỗi khi lưu chiến dịch Flash Sale.",
      });
    } finally {
      setSaving(false);
    }
  };

  const isCurrentlyLive = isFlashSaleLive(savedSettings, nowMs);
  const isExpired =
    Boolean(savedSettings?.flashSaleEnabled) &&
    Boolean(savedSettings?.flashSaleEndAt) &&
    !isCurrentlyLive;
  const countdown = isCurrentlyLive
    ? formatCountdownParts(savedSettings?.flashSaleEndAt, nowMs)
    : null;

  return (
    <div className="bg-navy-900 border border-gold-500/30 rounded-2xl p-5 sm:p-6 shadow-navy-card space-y-5">
      {/* Header & Nút Bật/Tắt nhanh */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-navy-800">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 text-gold-400">
              <Zap className="w-5 h-5 fill-current" />
              <h2 className="text-base font-bold uppercase tracking-wider text-slate-100">
                Chiến Dịch Flash Sale Toàn Shop
              </h2>
            </div>

            {loading ? (
              <span className="text-xs text-slate-400">Đang tải...</span>
            ) : isCurrentlyLive ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                <span>
                  Đang chạy (-{savedSettings?.flashSalePercent}%)
                  {countdown && !countdown.expired
                    ? ` • Còn ${countdown.compactText}`
                    : ""}
                </span>
              </span>
            ) : isExpired ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-amber-500/20 text-amber-300 border border-amber-500/40">
                <Clock className="w-3 h-3" />
                <span>Đã hết giờ (Giá đã tự về bình thường)</span>
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-navy-850 text-slate-400 border border-navy-700">
                Đang tắt
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400">
            Giảm đồng loạt thêm % trên toàn bộ tài khoản <strong>Còn hàng</strong>{" "}
            và hiển thị đồng hồ đếm ngược trên đầu trang. Khi tắt hoặc hết giờ, giá
            các acc tự động quay về mức ban đầu.
          </p>
        </div>

        {/* Công tắc bật/tắt 1 chạm */}
        <button
          type="button"
          disabled={loading || saving}
          onClick={() => {
            const next = !enabled;
            setEnabled(next);
            handleSave(next);
          }}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-wider border transition-all cursor-pointer disabled:opacity-50 ${
            enabled
              ? "bg-gradient-to-r from-red-600 to-amber-500 text-white border-gold-400 shadow-sm"
              : "bg-navy-950 hover:bg-navy-850 text-slate-300 border-navy-700"
          }`}
        >
          {enabled ? (
            <>
              <ToggleRight className="w-5 h-5" />
              <span>Đang Bật Flash Sale</span>
            </>
          ) : (
            <>
              <ToggleLeft className="w-5 h-5 text-slate-400" />
              <span>Bật Flash Sale Ngay</span>
            </>
          )}
        </button>
      </div>

      {msg && (
        <div
          className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 border ${
            msg.type === "ok"
              ? "bg-emerald-950/60 border-emerald-500/40 text-emerald-300"
              : "bg-red-950/60 border-red-500/40 text-red-300"
          }`}
        >
          {msg.type === "ok" ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          )}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Grid Cấu Hình Chi Tiết */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        {/* Mức % giảm đồng loạt */}
        <div className="md:col-span-4 space-y-2">
          <label className="block text-xs font-bold uppercase text-slate-300">
            Mức giảm toàn shop (%)
          </label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={1}
              max={90}
              value={percent}
              onChange={(e) => setPercent(Number(e.target.value))}
              className="w-24 px-3 py-2 bg-navy-950 border border-navy-700 rounded-xl text-sm font-mono font-bold text-gold-400 focus:outline-none focus:border-gold-500"
            />
            <div className="flex flex-wrap gap-1">
              {[5, 10, 15, 20, 25].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPercent(p)}
                  className={`px-2 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                    percent === p
                      ? "bg-gold-500 text-navy-950 border-gold-400"
                      : "bg-navy-950 text-slate-300 border-navy-750 hover:border-gold-500/40"
                  }`}
                >
                  {p}%
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Thời gian kết thúc & Nút hẹn giờ nhanh */}
        <div className="md:col-span-8 space-y-2">
          <label className="block text-xs font-bold uppercase text-slate-300">
            Thời điểm tự động kết thúc (Đếm ngược)
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="datetime-local"
              value={endAtInput}
              onChange={(e) => setEndAtInput(e.target.value)}
              className="px-3 py-2 bg-navy-950 border border-navy-700 rounded-xl text-xs sm:text-sm font-mono text-slate-200 focus:outline-none focus:border-gold-500"
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { label: "+3 giờ", hours: 3 },
                { label: "+6 giờ", hours: 6 },
                { label: "+24 giờ", hours: 24 },
                { label: "+3 ngày", hours: 72 },
                { label: "Không giới hạn", hours: null },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => applyDurationHours(preset.hours)}
                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-navy-950 hover:bg-navy-850 text-slate-300 hover:text-gold-300 border border-navy-750 hover:border-gold-500/40 transition-colors cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Tiêu đề & Nội dung thanh thông báo Navbar */}
        <div className="md:col-span-4">
          <label className="block text-xs font-bold uppercase text-slate-300 mb-1.5">
            Nhãn chiến dịch
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="VD: FLASH SALE CUỐI TUẦN"
            className="w-full px-3.5 py-2 bg-navy-950 border border-navy-700 rounded-xl text-xs sm:text-sm text-slate-100 focus:outline-none focus:border-gold-500"
          />
        </div>

        <div className="md:col-span-4">
          <label className="block text-xs font-bold uppercase text-slate-300 mb-1.5">
            Lời nhắn khi đang Sale (Để trống = Tự tạo)
          </label>
          <input
            type="text"
            value={bannerText}
            onChange={(e) => setBannerText(e.target.value)}
            placeholder={`Giảm trực tiếp ${percent}% toàn bộ Acc đang mở bán!`}
            className="w-full px-3.5 py-2 bg-navy-950 border border-navy-700 rounded-xl text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-gold-500"
          />
        </div>

        <div className="md:col-span-4">
          <label className="block text-xs font-bold uppercase text-slate-300 mb-1.5">
            Thông báo Navbar khi TẮT Sale
          </label>
          <input
            type="text"
            value={defaultAnnouncement}
            onChange={(e) => setDefaultAnnouncement(e.target.value)}
            placeholder="Bảo hành uy tín 3 tháng • Giao dịch nhanh chóng"
            className="w-full px-3.5 py-2 bg-navy-950 border border-navy-700 rounded-xl text-xs sm:text-sm text-slate-100 focus:outline-none focus:border-gold-500"
          />
        </div>
      </div>

      <div className="flex justify-end pt-2 border-t border-navy-800">
        <button
          type="button"
          disabled={loading || saving}
          onClick={() => handleSave()}
          className="px-5 py-2 rounded-xl text-xs font-black uppercase tracking-wider text-navy-950 bg-gradient-to-r from-gold-400 to-amber-500 hover:from-gold-300 hover:to-amber-400 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50 shadow-sm"
        >
          {saving ? (
            <>
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>Đang áp dụng...</span>
            </>
          ) : (
            <>
              <Save className="w-3.5 h-3.5" />
              <span>Lưu Cấu Hình Flash Sale</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
