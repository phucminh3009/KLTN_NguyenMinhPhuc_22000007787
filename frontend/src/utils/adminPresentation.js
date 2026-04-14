import { getBusinessMedia, getBusinessLogoMedia, getCategoryMedia } from "./publicMedia";

export const statusLabels = {
  pending: "Chờ xử lý",
  confirmed: "Đã xác nhận",
  completed: "Hoàn tất",
  cancelled: "Đã hủy",
  approved: "Đã duyệt",
  rejected: "Từ chối",
  active: "Đang hoạt động",
  suspended: "Tạm ngưng",
  hidden: "Đang ẩn",
  draft: "Bản nháp",
  new: "Mới tiếp nhận",
  consulting: "Đang tư vấn",
  done: "Hoàn tất",
};

export function formatStatusLabel(value) {
  const key = String(value || "").toLowerCase();
  return statusLabels[key] || String(value || "—");
}

export function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function formatDateTime(dateValue, timeValue) {
  const date = formatDate(dateValue);
  return timeValue ? `${date} · ${timeValue}` : date;
}

export function getInitials(name) {
  return String(name || "U")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

export function getProgressWidth(value, max) {
  const safeValue = Number(value || 0);
  const safeMax = Number(max || 0);
  if (!safeMax) return 0;
  return Math.max(10, Math.round((safeValue / safeMax) * 100));
}

export function getBusinessVisual(item) {
  return getBusinessMedia(item) || getCategoryMedia(item?.category);
}

export function getBusinessLogo(item) {
  return getBusinessLogoMedia(item) || getCategoryMedia(item?.category);
}

export function sortByTotalDesc(items, field = "total") {
  return [...(items || [])].sort((a, b) => Number(b?.[field] || 0) - Number(a?.[field] || 0));
}
