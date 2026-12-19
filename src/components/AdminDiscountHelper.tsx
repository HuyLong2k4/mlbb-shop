"use client";

import React from "react";
import { AlertCircle, CheckCircle2, Sparkles, X } from "lucide-react";
import {
  calcOriginalFromSalePrice,
  calcSaleFromOriginalPrice,
  formatVND,
} from "@/lib/pricing";

interface AdminDiscountHelperProps {
  price: number | "";
  originalPrice: number | "";
  onUpdate: (next: { price?: number | ""; originalPrice?: number | "" }) => void;
}

const PRESET_PERCENTS = [15, 20, 25, 30, 40];

export default function AdminDiscountHelper({
  price,
  originalPrice,
  onUpdate,
}: AdminDiscountHelperProps) {
  const numPrice = typeof price === "number" ? price : Number(price) || 0;
  const numOriginal =
    originalPrice === "" || originalPrice === null || originalPrice === undefined
      ? 0
      : Number(originalPrice) || 0;

  const hasInvalidOriginal =
    originalPrice !== "" && numOriginal > 0 && numOriginal <= numPrice;
  const hasValidDiscount = numPrice > 0 && numOriginal > numPrice;

  const discountPct = hasValidDiscount
    ? Math.max(1, Math.round(((numOriginal - numPrice) / numOriginal) * 100))
    : 0;
  const savedAmount = hasValidDiscount ? numOriginal - numPrice : 0;

  return (
    <div className="p-3.5 rounded-xl bg-navy-950/90 border border-navy-800 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-gold-400">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Công cụ tạo giảm giá nhanh (1 chạm)</span>
        </div>

        {originalPrice !== "" && (
          <button
            type="button"
            onClick={() => onUpdate({ originalPrice: "" })}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-navy-850 hover:bg-red-950/60 text-slate-300 hover:text-red-300 border border-navy-700 hover:border-red-500/40 transition-colors cursor-pointer"
          >
            <X className="w-3 h-3" />
            <span>Xóa giá gốc (Không giảm)</span>
          </button>
        )}
      </div>

      {/* Hàng nút 1: Đã có Giá bán -> Tự tính ngược Giá gốc tròn đẹp */}
      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="text-slate-400 text-[11px] mr-1">
          Giữ nguyên Giá bán, tự tạo Giá gốc để hiện giảm:
        </span>
        {PRESET_PERCENTS.map((pct) => (
          <button
            key={`orig-${pct}`}
            type="button"
            disabled={numPrice <= 0}
            onClick={() => {
              const computedOrig = calcOriginalFromSalePrice(numPrice, pct);
              if (computedOrig > 0) {
                onUpdate({ originalPrice: computedOrig });
              }
            }}
            title={
              numPrice > 0
                ? `Đặt giá gốc sao cho Giá bán hiện tại tương ứng mức giảm -${pct}%`
                : "Hãy nhập Giá bán trước"
            }
            className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-navy-900 hover:bg-gold-500/20 text-gold-300 border border-gold-500/30 hover:border-gold-400 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            -{pct}%
          </button>
        ))}
      </div>

      {/* Hàng nút 2: Đã có Giá gốc -> Tự hạ Giá bán theo % */}
      {numOriginal > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs pt-1 border-t border-navy-850">
          <span className="text-slate-400 text-[11px] mr-1">
            Hoặc giảm trực tiếp từ Giá gốc ({formatVND(numOriginal)}) xuống Giá bán:
          </span>
          {[10, 15, 20, 25, 30].map((pct) => (
            <button
              key={`sale-${pct}`}
              type="button"
              onClick={() => {
                const computedSale = calcSaleFromOriginalPrice(numOriginal, pct);
                if (computedSale > 0) {
                  onUpdate({ price: computedSale });
                }
              }}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-navy-900 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 hover:border-emerald-400 transition-all cursor-pointer"
            >
              Giảm {pct}%
            </button>
          ))}
        </div>
      )}

      {/* Cảnh báo lỗi hoặc Xem trước hiển thị của khách */}
      {hasInvalidOriginal && (
        <div className="p-2.5 rounded-lg bg-red-950/60 border border-red-500/40 text-red-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          <span>
            Giá gốc ({formatVND(numOriginal)}) phải <strong>lớn hơn</strong> Giá bán (
            {formatVND(numPrice)}). Hãy chọn nút % ở trên hoặc bấm &quot;Xóa giá gốc&quot;.
          </span>
        </div>
      )}

      {hasValidDiscount && (
        <div className="p-2.5 rounded-lg bg-emerald-950/40 border border-emerald-500/30 text-emerald-200 text-xs flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              Hiển thị với khách:{" "}
              <span className="line-through text-slate-400 font-mono">
                {formatVND(numOriginal)}
              </span>{" "}
              →{" "}
              <strong className="text-gold-400 font-mono">
                {formatVND(numPrice)}
              </strong>
            </span>
          </div>
          <span className="px-2 py-0.5 rounded bg-gradient-to-r from-red-600 to-amber-500 text-white font-black text-[10px] uppercase">
            -{discountPct}% (Tiết kiệm {formatVND(savedAmount)})
          </span>
        </div>
      )}
    </div>
  );
}
