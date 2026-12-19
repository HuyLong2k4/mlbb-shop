import mongoose from "mongoose";

const ShopSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: "global",
      index: true,
    },
    flashSaleEnabled: {
      type: Boolean,
      default: false,
    },
    flashSalePercent: {
      type: Number,
      default: 10,
      min: [0, "Phần trăm giảm không được nhỏ hơn 0%"],
      max: [90, "Phần trăm giảm tối đa là 90%"],
    },
    flashSaleTitle: {
      type: String,
      default: "FLASH SALE TOÀN SHOP",
      trim: true,
      maxlength: [80, "Tiêu đề Flash Sale tối đa 80 ký tự"],
    },
    flashSaleBannerText: {
      type: String,
      default: "",
      trim: true,
      maxlength: [160, "Nội dung thông báo tối đa 160 ký tự"],
    },
    flashSaleEndAt: {
      type: Date,
      default: null,
    },
    defaultAnnouncementText: {
      type: String,
      default: "Bảo hành uy tín 3 tháng • Giao dịch nhanh chóng • Hỗ trợ 24/7",
      trim: true,
      maxlength: [160, "Thông báo mặc định tối đa 160 ký tự"],
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

if (mongoose.models && mongoose.models.ShopSettings) {
  delete mongoose.models.ShopSettings;
}

const ShopSettings =
  mongoose.models.ShopSettings ||
  mongoose.model("ShopSettings", ShopSettingsSchema);

export default ShopSettings;
