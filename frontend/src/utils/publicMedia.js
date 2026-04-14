const CATEGORY_MEDIA = {
  "Làm đẹp": "https://images.unsplash.com/photo-1521590832167-7bcbfaa6381f?auto=format&fit=crop&w=1200&q=80",
  "Sức khỏe & wellness": "https://images.unsplash.com/photo-1518611012118-696072aa579a?auto=format&fit=crop&w=1200&q=80",
  "Giáo dục & kỹ năng": "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=1200&q=80",
  "Dịch vụ tại nhà": "https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=1200&q=80",
  "Chụp ảnh & sự kiện": "https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1200&q=80",
  "Dịch vụ doanh nghiệp": "https://images.unsplash.com/photo-1556740749-887f6717d7e4?auto=format&fit=crop&w=1200&q=80",
  "Dịch vụ tiện ích khác": "https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1200&q=80",
};

const CATEGORY_LOGOS = {
  "Làm đẹp": "/illustrations/salon.svg",
  "Sức khỏe & wellness": "/illustrations/wellness.svg",
  "Giáo dục & kỹ năng": "/illustrations/education.svg",
  "Dịch vụ tại nhà": "/illustrations/repair.svg",
  "Chụp ảnh & sự kiện": "/illustrations/studio.svg",
  "Dịch vụ doanh nghiệp": "/illustrations/business.svg",
  "Dịch vụ tiện ích khác": "/illustrations/cleaning.svg",
};

export function getCategoryMedia(category) {
  return CATEGORY_MEDIA[category] || "https://images.unsplash.com/photo-1520607162513-77705c0f0d4a?auto=format&fit=crop&w=1200&q=80";
}

export function getServiceMedia(service) {
  if (service?.cover_image_url) return service.cover_image_url;
  return getCategoryMedia(service?.category_name || service?.category);
}

export function getBusinessMedia(business) {
  if (business?.cover_image_url) return business.cover_image_url;
  return getCategoryMedia(business?.category_name || business?.category);
}

export function getBusinessLogoMedia(business) {
  if (business?.logo_url) return business.logo_url;
  return CATEGORY_LOGOS[business?.category_name || business?.category] || "/illustrations/marketplace.svg";
}

export function getBlogMedia(post) {
  return post?.cover_image_url || "https://images.unsplash.com/photo-1499750310107-5fef28a66643?auto=format&fit=crop&w=1200&q=80";
}

export function formatCurrencyRange(min, max) {
  const normalizedMin = Number(min || 0);
  const normalizedMax = Number(max || 0);
  const displayValue = normalizedMax || normalizedMin || 0;
  if (!normalizedMin || !normalizedMax || normalizedMin === normalizedMax) {
    return `${displayValue.toLocaleString("vi-VN")} đ`;
  }
  return `${normalizedMin.toLocaleString("vi-VN")} - ${normalizedMax.toLocaleString("vi-VN")} đ`;
}
