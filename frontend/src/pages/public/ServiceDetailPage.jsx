import { useEffect, useMemo, useState } from "react";
import { NavLink, useParams, useSearchParams } from "react-router-dom";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import EmptyState from "../../components/EmptyState";
import ServiceBookingModal from "../../components/public/ServiceBookingModal";
import {
  formatCurrencyRange,
  getBusinessLogoMedia,
  getBusinessMedia,
  getServiceMedia,
} from "../../utils/publicMedia";


const TABS = [
  { key: "service", label: "Dịch vụ" },
  { key: "staff", label: "Nhân sự" },
  { key: "slots", label: "Lịch trống" },
  { key: "reviews", label: "Đánh giá" },
  { key: "policy", label: "Chính sách" },
];

function getStars(rating) {
  return "★".repeat(Math.max(1, Number(rating || 0)));
}

function formatTime(value) {
  return String(value || "").slice(0, 5);
}

function formatDateLabel(value) {
  if (!value) return "Chưa chọn ngày";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("vi-VN", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  }).format(date);
}

function buildDetailHref(service, date) {
  const base = `/services/${service.slug || service.id}`;
  return date ? `${base}?date=${date}` : base;
}

function truncateText(value, maxLength = 180) {
  const text = String(value || '').trim();
  if (!text) return '';
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength).trim()}…`;
}

function getServiceMetaBlocks(service) {
  const entries = Object.entries(service?.service_meta?.fields || {});
  if (!entries.length) return [];
  return entries.map(([key, value]) => ({
    key,
    label: ({
      beauty_focus: "Chuyên môn nổi bật",
      service_style: "Phong cách / concept",
      prep_before_service: "Chuẩn bị trước khi đến",
      care_focus: "Mục tiêu chăm sóc",
      suitable_for: "Phù hợp với",
      aftercare_note: "Lưu ý sau dịch vụ",
      concept_options: "Concept / gói chụp",
      shoot_location: "Địa điểm phục vụ",
      deliverables: "Kết quả bàn giao",
      coverage_radius: "Phạm vi phục vụ",
      travel_time: "Thời gian có mặt",
      travel_fee_note: "Ghi chú phí di chuyển",
      class_format: "Hình thức học",
      skill_level: "Trình độ phù hợp",
      session_outline: "Cấu trúc buổi học",
      service_scope: "Phạm vi công việc",
      sla_commitment: "Cam kết thời gian xử lý",
      output_handover: "Hình thức bàn giao",
      service_highlight: "Điểm nổi bật",
      delivery_note: "Cách triển khai",
    }[key] || key),
    value,
  }));
}

export default function ServiceDetailPage() {
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const requestedDate = searchParams.get("date") || new Date().toISOString().split("T")[0];
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("service");
  const [bookingOpen, setBookingOpen] = useState(false);
  const [availabilityDate, setAvailabilityDate] = useState(requestedDate);
  const [availability, setAvailability] = useState([]);
  const [loadingSlots, setLoadingSlots] = useState(false);

  useEffect(() => {
    setAvailabilityDate(requestedDate);
  }, [requestedDate, slug]);

  useEffect(() => {
    setError("");
    setData(null);
    http
      .get(`/public/services/${slug}`, { params: { date: requestedDate } })
      .then((response) => {
        setData(response.data);
        setAvailability(response.data?.availability || []);
      })
      .catch(() => setError("Không thể tải thông tin chi tiết dịch vụ."));
  }, [slug, requestedDate]);

  useEffect(() => {
    if (!slug || !availabilityDate) return;
    setLoadingSlots(true);
    http
      .get(`/public/services/${slug}/availability`, { params: { date: availabilityDate } })
      .then((response) => setAvailability(response.data.items || []))
      .catch(() => setAvailability([]))
      .finally(() => setLoadingSlots(false));
  }, [slug, availabilityDate]);

  const service = data?.service;
  const staff = data?.staff || [];
  const resources = data?.resources || [];
  const reviews = data?.reviews || [];
  const relatedServices = data?.relatedServices || [];

  const reviewAverage = useMemo(() => {
    if (!reviews.length) return null;
    const total = reviews.reduce((sum, item) => sum + Number(item.rating || 0), 0);
    return (total / reviews.length).toFixed(1);
  }, [reviews]);

  const nextSlots = useMemo(() => availability.slice(0, 4), [availability]);
  const serviceMetaBlocks = useMemo(() => getServiceMetaBlocks(service), [service]);

  if (!data && !error) return <LoadingState />;
  if (error) return <EmptyState title="Không tải được dịch vụ" description={error} />;
  if (!service) return <EmptyState title="Không có dữ liệu dịch vụ" description="Dịch vụ này hiện chưa sẵn sàng để hiển thị." />;

  const serviceImage = getServiceMedia(service);
  const businessImage = service.business_cover_image_url || getBusinessMedia({ category: service.category_name });
  const businessLogo = service.business_logo_url || getBusinessLogoMedia({ category: service.category_name });
  const locationText = `${service.business_district ? `${service.business_district}, ` : ""}${service.business_city || "TP. Hồ Chí Minh"}`;

  return (
    <div className="pm-detail-page">
      <section className="container pm-detail-hero pm-detail-hero--refined">
        <div className="pm-detail-hero__media">
          <img src={serviceImage} alt={service.title} className="pm-detail-hero__main-image" />
          <div className="pm-detail-hero__thumbs">
            <div className="pm-detail-thumb-card">
              <img src={businessImage} alt={service.business_name} />
              <div>
                <strong>{service.business_name}</strong>
                <span>{locationText}</span>
              </div>
            </div>
            <div className="pm-detail-thumb-card pm-detail-thumb-card--logo">
              <img src={businessLogo} alt={service.business_name} />
              <div>
                <strong>Đơn vị cung cấp</strong>
                <span>{service.business_phone || "Liên hệ tại cửa hàng"}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="pm-detail-hero__summary pm-detail-hero__summary--wide">
          <span className="pm-kicker">{service.category_name || "Dịch vụ"} · TP. Hồ Chí Minh</span>
          <h1>{service.title}</h1>
          <p>{service.summary || service.description}</p>

          <div className="pm-detail-pills">
            <span>{reviewAverage ? `${reviewAverage}/5 từ ${reviews.length} đánh giá` : "Chưa có đánh giá"}</span>
            <span>{service.duration_minutes || 60} phút</span>
            <span>{service.service_area || "Phục vụ theo lịch mở của cửa hàng"}</span>
            <span>{staff.length} nhân sự</span>
          </div>

          <div className="pm-detail-meta-grid">
            <div>
              <span>Giá dịch vụ</span>
              <strong>{formatCurrencyRange(service.price_min, service.price_max)}</strong>
            </div>
            <div>
              <span>Khu vực</span>
              <strong>{locationText}</strong>
            </div>
            <div>
              <span>Cửa hàng</span>
              <strong>{service.business_name}</strong>
            </div>
            <div>
              <span>Phù hợp</span>
              <strong>{service.target_customers || "Khách cá nhân, gia đình và người đi làm"}</strong>
            </div>
          </div>

          <div className="pm-detail-quickbar">
            <div className="pm-detail-quickbar__summary">
              <strong>Khung giờ gần nhất</strong>
              <span>{nextSlots.length ? `${formatDateLabel(availabilityDate)} · ${formatTime(nextSlots[0].start_time)}` : `Chưa có lịch trống ${formatDateLabel(availabilityDate)}`}</span>
            </div>
            <div className="pm-detail-actions">
              <button type="button" className="button primary" onClick={() => setBookingOpen(true)}>
                Đặt lịch ngay
              </button>
              <NavLink to="/services" className="button secondary">
                Quay lại danh sách
              </NavLink>
            </div>
          </div>

          <div className="pm-detail-slot-strip">
            {nextSlots.map((slot) => (
              <button
                key={`${slot.start_time}-${slot.end_time}`}
                type="button"
                className="pm-detail-slot-pill"
                onClick={() => setBookingOpen(true)}
              >
                <strong>{formatTime(slot.start_time)}</strong>
                <span>{slot.staff_options?.length || 0} nhân sự</span>
              </button>
            ))}
            {!nextSlots.length ? <span className="pm-detail-slot-note">Chọn ngày khác ở phần lịch trống để xem thêm lựa chọn.</span> : null}
          </div>
        </div>
      </section>

      <section className="container pm-detail-body">
        <div className="pm-detail-main">
          <div className="pm-tab-row">
            {TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                className={`pm-tab-button ${activeTab === tab.key ? "active" : ""}`}
                onClick={() => setActiveTab(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === "service" ? (
            <section className="pm-detail-section pm-detail-section--service-upgrade">
              <div className="pm-section-head">
                <div>
                  <span className="pm-section-kicker">Mô tả dịch vụ</span>
                  <h2>Thông tin đủ rõ để khách quyết định nhanh hơn.</h2>
                </div>
              </div>
              <div className="pm-rich-card pm-rich-card--service-upgrade">
                <div className="pm-service-story">
                  <div className="pm-service-story__content">
                    <div className="pm-service-story__intro">
                      <span className="pm-service-story__badge">Mẫu dịch vụ đã chọn</span>
                      <h3>{service.title}</h3>
                      <p>{truncateText(service.summary || service.description, 220)}</p>
                    </div>

                    <div className="pm-service-story__facts">
                      <div className="pm-service-story__fact">
                        <span>Phù hợp với</span>
                        <strong>{service.target_customers || "Khách cá nhân, gia đình nhỏ hoặc nhóm khách cần đặt lịch trước."}</strong>
                      </div>
                      <div className="pm-service-story__fact">
                        <span>Khu vực phục vụ</span>
                        <strong>{service.service_area || locationText}</strong>
                      </div>
                      <div className="pm-service-story__fact">
                        <span>Thời lượng tham chiếu</span>
                        <strong>{service.duration_minutes || 60} phút / lịch</strong>
                      </div>
                    </div>
                  </div>

                  <div className="pm-service-story__visual">
                    <div className="pm-service-visual-card">
                      <img src={serviceImage} alt={service.title} className="pm-service-visual-card__image" />
                      <div className="pm-service-visual-card__overlay">
                        <span>{service.category_name || "Dịch vụ"}</span>
                        <strong>{formatCurrencyRange(service.price_min, service.price_max)}</strong>
                        <small>{service.business_name}</small>
                      </div>
                    </div>
                    <div className="pm-service-visual-card__foot">
                      <span>{reviewAverage ? `${reviewAverage}/5 đánh giá` : "Chưa có đánh giá"}</span>
                      <span>{staff.length} nhân sự</span>
                      <span>{resources.length} tài nguyên</span>
                    </div>
                  </div>
                </div>

                <div className="pm-service-copy-block">
                  <div className="pm-service-copy-block__head">
                    <strong>Mô tả chi tiết</strong>
                    <span>Dùng nội dung ngắn, rõ, dễ đọc để khách nhìn một lần là hiểu dịch vụ.</span>
                  </div>
                  <p>{service.description}</p>
                </div>

                <div className="pm-feature-grid pm-feature-grid--service-upgrade">
                  <div>
                    <strong>Quy trình gợi ý</strong>
                    <p>Chọn lịch hẹn phù hợp, xác nhận phương thức thanh toán, sau đó theo dõi trạng thái ngay trong tài khoản khách hàng.</p>
                  </div>
                  <div>
                    <strong>Đối tượng phù hợp</strong>
                    <p>{service.target_customers || "Khách cá nhân, khách gia đình hoặc người bận rộn cần đặt lịch trước."}</p>
                  </div>
                  <div>
                    <strong>Khu vực phục vụ</strong>
                    <p>{service.service_area || "Tại cửa hàng hoặc theo phạm vi vận hành của đơn vị cung cấp."}</p>
                  </div>
                  <div>
                    <strong>Thời lượng tham chiếu</strong>
                    <p>{service.duration_minutes || 60} phút cho một lịch hẹn cơ bản.</p>
                  </div>
                </div>

                {serviceMetaBlocks.length ? (
                  <div className="pm-service-meta">
                    <div className="pm-section-head pm-section-head--compact">
                      <div>
                        <span className="pm-section-kicker">Chi tiết phù hợp theo nhóm ngành</span>
                        <h3>Thông tin mà khách thường quan tâm trước khi đặt lịch.</h3>
                      </div>
                    </div>
                    <div className="pm-service-meta__grid pm-service-meta__grid--upgraded">
                      {serviceMetaBlocks.map((item) => (
                        <div key={item.key} className="pm-service-meta__card pm-service-meta__card--upgraded">
                          <strong>{item.label}</strong>
                          <p>{item.value}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            </section>
          ) : null}

          {activeTab === "staff" ? (
            <section className="pm-detail-section">
              <div className="pm-section-head">
                <div>
                  <span className="pm-section-kicker">Nhân sự đồng hành</span>
                  <h2>Đội ngũ có thể tham gia cho dịch vụ này.</h2>
                </div>
              </div>
              {!staff.length ? (
                <EmptyState title="Chưa có nhân sự hiển thị" description="Cửa hàng sẽ tự động sắp xếp khi khách đặt lịch." />
              ) : (
                <div className="pm-staff-grid">
                  {staff.map((member) => (
                    <article key={member.id} className="pm-staff-card">
                      <div className="pm-staff-card__avatar">{String(member.name || "N").charAt(0)}</div>
                      <h3>{member.name}</h3>
                      <p>{member.specialty || member.role || "Nhân sự dịch vụ"}</p>
                      <div className="pm-staff-card__meta">
                        <span>{member.phone || "Liên hệ qua cửa hàng"}</span>
                        <span>{member.status || "Đang hoạt động"}</span>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          ) : null}

          {activeTab === "slots" ? (
            <section className="pm-detail-section">
              <div className="pm-section-head pm-section-head--space">
                <div>
                  <span className="pm-section-kicker">Lịch trống</span>
                  <h2>Chọn ngày rồi xem ngay các khung giờ đang mở.</h2>
                </div>
                <label className="pm-date-field">
                  <span>Chọn ngày</span>
                  <input
                    type="date"
                    min={new Date().toISOString().split("T")[0]}
                    value={availabilityDate}
                    onChange={(event) => setAvailabilityDate(event.target.value)}
                  />
                </label>
              </div>

              <div className="pm-slot-board">
                {loadingSlots ? <p>Đang tải khung giờ khả dụng...</p> : null}
                {!loadingSlots && !availability.length ? <p>Hiện chưa có khung giờ trống trong ngày đã chọn.</p> : null}
                <div className="pm-slot-grid">
                  {availability.map((slot) => (
                    <button key={`${slot.start_time}-${slot.end_time}`} type="button" className="pm-slot-chip" onClick={() => setBookingOpen(true)}>
                      <strong>{formatTime(slot.start_time)}</strong>
                      <span>{slot.staff_options?.length || 0} nhân sự</span>
                      <span>{slot.available_resources?.length || 0} tài nguyên</span>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          ) : null}

          {activeTab === "reviews" ? (
            <section className="pm-detail-section">
              <div className="pm-section-head">
                <div>
                  <span className="pm-section-kicker">Đánh giá</span>
                  <h2>Phản hồi gần đây từ khách hàng.</h2>
                </div>
              </div>
              {!reviews.length ? (
                <EmptyState title="Chưa có đánh giá" description="Phần nhận xét sẽ hiển thị sau khi các lịch hẹn được hoàn tất." />
              ) : (
                <div className="pm-review-list">
                  {reviews.map((review, index) => (
                    <article key={index} className="pm-review-card">
                      <div className="pm-review-card__head">
                        <div>
                          <strong>{review.customer_name || "Khách hàng"}</strong>
                          <span>{reviewAverage ? `${reviewAverage}/5` : "Đánh giá"}</span>
                        </div>
                        <span>{getStars(review.rating)}</span>
                      </div>
                      <p>{review.content || "Khách hàng chưa để lại mô tả chi tiết."}</p>
                    </article>
                  ))}
                </div>
              )}
            </section>
          ) : null}

          {activeTab === "policy" ? (
            <section className="pm-detail-section">
              <div className="pm-section-head">
                <div>
                  <span className="pm-section-kicker">Chính sách</span>
                  <h2>Thông tin gọn để khách tự tin xác nhận lịch hẹn.</h2>
                </div>
              </div>
              <div className="pm-policy-grid">
                <div className="pm-policy-card">
                  <strong>Đổi / dời lịch</strong>
                  <p>Khách có thể dời lịch nếu còn khung giờ trống và tuân theo quy định của cửa hàng.</p>
                </div>
                <div className="pm-policy-card">
                  <strong>Giữ chỗ tạm</strong>
                  <p>Khi chọn đúng ngày giờ, hệ thống có thể giữ chỗ tạm để tránh trùng lịch.</p>
                </div>
                <div className="pm-policy-card">
                  <strong>Thanh toán</strong>
                  <p>Hỗ trợ VNPay, chuyển khoản hoặc thanh toán trực tiếp tuỳ cấu hình của đơn vị cung cấp.</p>
                </div>
                <div className="pm-policy-card">
                  <strong>Hỗ trợ khách hàng</strong>
                  <p>Liên hệ trực tiếp cửa hàng hoặc trung tâm hỗ trợ khi cần xác nhận thêm thông tin.</p>
                </div>
              </div>
            </section>
          ) : null}

          {relatedServices.length ? (
            <section className="pm-detail-section pm-detail-related-section">
              <div className="pm-section-head pm-section-head--space">
                <div>
                  <span className="pm-section-kicker">Gợi ý thêm từ cùng đối tác</span>
                  <h2>Nếu chưa đúng nhu cầu, bạn có thể xem thêm các dịch vụ liên quan.</h2>
                </div>
                <NavLink to="/services" className="button secondary button-compact">Xem thêm dịch vụ</NavLink>
              </div>

              <div className="pm-related-grid">
                {relatedServices.map((item) => (
                  <article key={item.id} className="pm-related-card">
                    <img src={getServiceMedia(item)} alt={item.title} className="pm-related-card__media" />
                    <div className="pm-related-card__body">
                      <span>{item.category_name || "Dịch vụ"}</span>
                      <h3>{item.title}</h3>
                      <p>{item.summary || item.description}</p>
                      <div className="pm-related-card__meta">
                        <strong>{formatCurrencyRange(item.price_min, item.price_max)}</strong>
                        <span>{item.duration_minutes || 60} phút</span>
                      </div>
                      <NavLink to={buildDetailHref(item, availabilityDate)} className="pm-text-link">
                        Xem chi tiết và đặt lịch
                      </NavLink>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ) : null}
        </div>

        <aside className="pm-detail-sidebar">
          <div className="pm-sticky-card pm-sticky-card--enhanced pm-sticky-card--service-upgrade">
            <div className="pm-sticky-card__media">
              <img src={serviceImage} alt={service.title} className="pm-sticky-card__media-image" />
              <span className="pm-sticky-card__media-badge">{service.category_name || "Dịch vụ"}</span>
            </div>
            <span className="pm-panel-tag">Đặt lịch nhanh</span>
            <h3>{service.title}</h3>
            <div className="pm-sticky-card__price">{formatCurrencyRange(service.price_min, service.price_max)}</div>
            <ul className="pm-sticky-card__list">
              <li>{service.duration_minutes || 60} phút / lịch</li>
              <li>{service.business_name}</li>
              <li>{locationText}</li>
              <li>{staff.length} nhân sự · {resources.length} tài nguyên</li>
            </ul>
            <div className="pm-sticky-card__schedule">
              <strong>Ngày đang xem</strong>
              <span>{formatDateLabel(availabilityDate)}</span>
              {nextSlots.length ? <small>{nextSlots.length} khung giờ khả dụng</small> : <small>Chưa có lịch trống</small>}
            </div>
            <div className="pm-sticky-card__mini-points">
              <span>Ảnh mẫu đang hiển thị theo dịch vụ đã chọn</span>
              <span>Phù hợp để khách xem nhanh trước khi mở popup đặt lịch</span>
            </div>
            <button type="button" className="button primary pm-full-button" onClick={() => setBookingOpen(true)}>
              Mở popup đặt lịch
            </button>
            <p className="pm-sticky-note">Luồng đặt lịch đã được rút gọn thành 3 bước để khách nhìn dễ hơn và thao tác nhanh hơn.</p>
          </div>
        </aside>
      </section>

      <ServiceBookingModal
        open={bookingOpen}
        onClose={() => setBookingOpen(false)}
        serviceData={data}
        initialBookingDate={availabilityDate}
      />
    </div>
  );
}
