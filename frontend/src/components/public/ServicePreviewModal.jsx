import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { http } from "../../api/http";
import LoadingState from "../LoadingState";
import EmptyState from "../EmptyState";
import WorkspaceModal from "../WorkspaceModal";
import ServiceBookingModal from "./ServiceBookingModal";
import {
  formatCurrencyRange,
  getBusinessLogoMedia,
  getBusinessMedia,
  getServiceMedia,
} from "../../utils/publicMedia";

function getStars(rating) {
  return "★".repeat(Number(rating || 0));
}

export default function ServicePreviewModal({ open, onClose, serviceRef, initialBookingDate = "" }) {
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [bookingOpen, setBookingOpen] = useState(false);

  useEffect(() => {
    if (!open || !serviceRef) return;
    setLoading(true);
    setError("");
    setPayload(null);
    http
      .get(`/public/services/${serviceRef}`)
      .then((response) => setPayload(response.data))
      .catch(() => setError("Không thể tải xem nhanh dịch vụ này."))
      .finally(() => setLoading(false));
  }, [open, serviceRef]);

  const service = payload?.service;
  const staffList = payload?.staff || [];
  const resourceList = payload?.resources || [];
  const reviews = payload?.reviews || [];

  const reviewAverage = useMemo(() => {
    if (!reviews.length) return null;
    const total = reviews.reduce((sum, item) => sum + Number(item.rating || 0), 0);
    return (total / reviews.length).toFixed(1);
  }, [reviews]);

  const serviceImage = service ? getServiceMedia(service) : "";
  const businessImage = service ? service.business_cover_image_url || getBusinessMedia({ category: service.category_name }) : "";
  const businessLogo = service ? service.business_logo_url || getBusinessLogoMedia({ category: service.category_name }) : "";

  return (
    <>
      <WorkspaceModal
        open={open}
        onClose={onClose}
        size="xl"
        title={service ? service.title : "Xem nhanh dịch vụ"}
        subtitle="Xem thông tin chi tiết ngay trong popup trước khi mở trang riêng hoặc đặt lịch"
      >
        {loading ? <LoadingState label="Đang tải chi tiết dịch vụ..." /> : null}
        {!loading && error ? <div className="inline-message error">{error}</div> : null}
        {!loading && !error && !service ? (
          <EmptyState title="Chưa có dữ liệu dịch vụ" description="Vui lòng thử lại với dịch vụ khác." />
        ) : null}

        {service ? (
          <div className="workspace-modal-stack">
            <section className="service-detail-v2-hero" style={{ margin: 0 }}>
              <div className="service-detail-v2-media">
                <div className="service-detail-v2-main-image-wrap">
                  <img src={serviceImage} alt={service.title} className="service-detail-v2-main-image" />
                  <div className="service-detail-v2-float-badge">{service.category_name || "Dịch vụ"}</div>
                </div>

                <div className="service-detail-v2-subgrid">
                  <div className="service-detail-v2-subcard service-detail-v2-subcard--brand">
                    <img src={businessLogo} alt={service.business_name} className="service-detail-v2-logo" />
                    <div>
                      <strong>{service.business_name}</strong>
                      <p>{service.business_district ? `${service.business_district}, ` : ""}{service.business_city}</p>
                    </div>
                  </div>

                  <div className="service-detail-v2-subcard service-detail-v2-subcard--cover">
                    <img src={businessImage} alt={service.business_name} className="service-detail-v2-cover-thumb" />
                    <div>
                      <strong>Không gian & thương hiệu</strong>
                      <p>{service.business_address}</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="service-detail-v2-summary">
                <div className="service-detail-v2-title-row">
                  <div>
                    <span className="service-detail-v2-eyebrow">Xem nhanh dịch vụ</span>
                    <h1>{service.title}</h1>
                    <p>{service.summary || service.description}</p>
                  </div>
                  <div className="service-detail-v2-pricebox">
                    <strong>{formatCurrencyRange(service.price_min, service.price_max)}</strong>
                    <span>{service.duration_minutes} phút</span>
                  </div>
                </div>

                <div className="service-detail-v2-meta-grid">
                  <div className="service-detail-v2-meta-card">
                    <span>Đơn vị cung cấp</span>
                    <strong>{service.business_name}</strong>
                  </div>
                  <div className="service-detail-v2-meta-card">
                    <span>Khu vực</span>
                    <strong>{service.business_district ? `${service.business_district}, ` : ""}{service.business_city}</strong>
                  </div>
                  <div className="service-detail-v2-meta-card">
                    <span>Đánh giá</span>
                    <strong>{reviewAverage ? `${reviewAverage}/5` : "Chưa có"}</strong>
                  </div>
                  <div className="service-detail-v2-meta-card">
                    <span>Liên hệ</span>
                    <strong>{service.business_phone || "Cập nhật tại cửa hàng"}</strong>
                  </div>
                </div>

                <div className="service-detail-v2-pill-row">
                  <span>{service.target_customers || "Khách cá nhân / gia đình / người đi làm"}</span>
                  <span>{service.service_area || "Phục vụ theo lịch mở của cửa hàng"}</span>
                  <span>{staffList.length || 0} nhân sự tham gia</span>
                  <span>{resourceList.length || 0} tài nguyên liên quan</span>
                </div>

                <div className="real-home-actions">
                  <button type="button" className="button primary" onClick={() => setBookingOpen(true)}>
                    Đặt lịch popup
                  </button>
                  <Link to={initialBookingDate ? `/services/${service.slug || service.id}?date=${initialBookingDate}` : `/services/${service.slug || service.id}`} className="button secondary" onClick={onClose}>
                    Mở trang chi tiết
                  </Link>
                </div>
              </div>
            </section>

            <div className="workspace-modal-grid-two">
              <section className="service-detail-v2-section-card">
                <div className="service-detail-v2-section-head">
                  <h2>Mô tả dịch vụ</h2>
                  <span>Thông tin chi tiết</span>
                </div>
                <p>{service.description}</p>
              </section>

              <section className="service-detail-v2-section-card">
                <div className="service-detail-v2-section-head">
                  <h2>Đánh giá gần đây</h2>
                  <span>{reviews.length} lượt</span>
                </div>
                {reviews.length ? (
                  <div className="service-detail-v2-review-list">
                    {reviews.slice(0, 3).map((review, index) => (
                      <div key={index} className="service-detail-v2-review-card">
                        <div className="service-detail-v2-review-head">
                          <strong>{review.customer_name}</strong>
                          <span>{getStars(review.rating)}</span>
                        </div>
                        <p>{review.content || "Khách hàng chưa để lại nhận xét chi tiết."}</p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState title="Chưa có đánh giá" description="Phản hồi từ khách hàng sẽ xuất hiện tại đây sau khi dịch vụ được hoàn tất." />
                )}
              </section>
            </div>
          </div>
        ) : null}
      </WorkspaceModal>

      <ServiceBookingModal open={bookingOpen} onClose={() => setBookingOpen(false)} serviceData={payload} initialBookingDate={initialBookingDate} />
    </>
  );
}
