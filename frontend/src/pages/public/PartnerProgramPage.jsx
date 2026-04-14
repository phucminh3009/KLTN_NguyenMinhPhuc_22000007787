import { useMemo, useState } from "react";
import { http } from "../../api/http";

const initialForm = {
  business_name: "",
  owner_name: "",
  email: "",
  phone: "",
  category: "Làm đẹp",
  district: "",
  address: "",
  website_reference: "",
  description: "",
};

const categories = [
  "Làm đẹp",
  "Sức khỏe & wellness",
  "Giáo dục & kỹ năng",
  "Dịch vụ tại nhà",
  "Chụp ảnh & sự kiện",
  "Dịch vụ doanh nghiệp",
  "Dịch vụ tiện ích khác",
];

const highlights = [
  {
    value: "7 nhóm ngành",
    label: "Có thể lên website và nhận lịch trực tuyến tại TP.HCM",
  },
  {
    value: "4 portal",
    label: "Customer, provider, staff và admin cho vận hành rõ ràng",
  },
  {
    value: "24/7",
    label: "Khách vẫn gửi yêu cầu và đặt lịch ngay cả ngoài giờ làm việc",
  },
];

const plans = [
  {
    tag: "Khởi động",
    price: "Từ 1.500.000 đ / tháng",
    title: "Lên website gọn, nhận booking ngay",
    summary:
      "Phù hợp cho cửa hàng mới muốn lên online nhanh, giới thiệu dịch vụ rõ ràng và có form nhận lịch sạch sẽ.",
    points: ["Website công khai đẹp", "Danh mục dịch vụ chuẩn", "Form đặt lịch trực tuyến", "Trang liên hệ và FAQ"],
  },
  {
    tag: "Tiêu chuẩn",
    price: "Từ 3.000.000 đ / tháng",
    title: "Chuẩn hóa lịch hẹn và vận hành cửa hàng",
    summary:
      "Dành cho mô hình đã có nhiều dịch vụ, nhiều nhân sự hoặc cần quản lý trạng thái booking rõ hơn mỗi ngày.",
    points: ["Provider portal", "Nhân sự và lịch làm", "Thông báo và báo cáo", "Quản lý khách hàng"],
    featured: true,
  },
  {
    tag: "Mở rộng",
    price: "Liên hệ tư vấn",
    title: "Nhiều cửa hàng, nhiều vai trò, nhiều quy tắc",
    summary:
      "Phù hợp cho đơn vị muốn mở rộng nhiều chi nhánh, thêm quy trình nội bộ hoặc cá nhân hóa theo ngành dịch vụ.",
    points: ["Phân quyền sâu", "Quản lý nhiều điểm bán", "Luồng xử lý riêng", "Hỗ trợ triển khai theo giai đoạn"],
  },
];

const reasons = [
  {
    title: "Khách nhìn rõ dịch vụ hơn",
    text: "Danh mục rõ, giá gọn, hình ảnh sạch và CTA đặt lịch nổi bật giúp khách ra quyết định nhanh hơn.",
  },
  {
    title: "Cửa hàng nhận lịch mạch lạc hơn",
    text: "Booking được gom theo trạng thái, có lịch xử lý, có lịch nhân sự và có quy trình cập nhật rõ hơn từng bước.",
  },
  {
    title: "Dễ phát triển thành vận hành thật",
    text: "Bắt đầu từ public site rồi nâng dần sang portal, staff, báo cáo và quy trình chuyên nghiệp hơn khi lượng booking tăng.",
  },
];

const onboarding = [
  {
    step: "01",
    title: "Tư vấn mô hình",
    text: "Xác định nhóm ngành, dịch vụ chính, cách nhận lịch và mức độ cần quản trị nội bộ.",
  },
  {
    step: "02",
    title: "Dựng website công khai",
    text: "Thiết kế trang chủ, dịch vụ, đối tác, FAQ, liên hệ và form đặt lịch theo đúng mô hình cửa hàng.",
  },
  {
    step: "03",
    title: "Thiết lập portal vận hành",
    text: "Bổ sung provider portal, staff, tài nguyên, lịch làm việc và quy trình xử lý booking theo trạng thái.",
  },
  {
    step: "04",
    title: "Tối ưu để mở rộng",
    text: "Theo dõi phản hồi, tối ưu trải nghiệm đặt lịch và chuẩn bị mở rộng thêm dịch vụ hoặc điểm bán mới.",
  },
];

export default function PartnerProgramPage() {
  const [form, setForm] = useState(initialForm);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");

  const canSubmit = useMemo(
    () => form.business_name.trim() && form.owner_name.trim() && form.email.trim() && form.phone.trim() && form.district.trim(),
    [form]
  );

  async function handleSubmit(event) {
    event.preventDefault();
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    setMessage("");
    try {
      const response = await http.post("/public/partner-applications", form);
      setMessage(response.data?.message || "Đã ghi nhận thông tin đăng ký của bạn.");
      setForm(initialForm);
    } catch (error) {
      setMessage(error.response?.data?.message || "Không thể gửi đăng ký ở thời điểm hiện tại.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="container page-space stack-list public-page-shell public-real-shell partner-premium-page">
      <section className="partner-premium-hero reveal-up">
        <div className="partner-premium-hero__content">
          <div className="partner-premium-kicker">Trở thành đối tác</div>
          <h1 className="partner-premium-title">
            Đưa cửa hàng của bạn lên hệ thống để giới thiệu dịch vụ và nhận lịch trực tuyến rõ ràng hơn.
          </h1>
          <p className="partner-premium-lead">
            Phù hợp cho các mô hình dịch vụ muốn có một website công khai rõ ràng, nhận booking trực tuyến và quản lý lịch hẹn gọn hơn mỗi ngày.
          </p>

          <div className="partner-premium-pillrow">
            <span>Làm đẹp</span>
            <span>Sức khỏe & wellness</span>
            <span>Giáo dục & kỹ năng</span>
            <span>Dịch vụ tại nhà</span>
            <span>Chụp ảnh & sự kiện</span>
            <span>Doanh nghiệp</span>
            <span>Tiện ích khác</span>
          </div>

          <div className="partner-premium-hero__actions">
            <a href="#partner-register" className="button primary">Nhận tư vấn triển khai</a>
            <a href="#partner-plans" className="button secondary">Xem gói hợp tác</a>
          </div>
        </div>

        <aside className="partner-premium-hero__panel">
          <div className="partner-premium-panel__badge">Đối tác triển khai</div>
          <h2>Phù hợp với cửa hàng muốn giới thiệu dịch vụ chuyên nghiệp và nhận lịch trực tuyến ổn định hơn.</h2>
          <div className="partner-premium-stats">
            {highlights.map((item) => (
              <div key={item.value} className="partner-premium-stat">
                <strong>{item.value}</strong>
                <span>{item.label}</span>
              </div>
            ))}
          </div>
        </aside>
      </section>

      <section className="partner-premium-reasons reveal-up delay-1">
        <div className="partner-premium-sectionhead">
          <span className="partner-premium-kicker soft">Vì sao nên lên đối tác</span>
          <h2>Những lợi ích thực tế khi đưa cửa hàng của bạn lên hệ thống.</h2>
        </div>
        <div className="partner-premium-reason-grid">
          {reasons.map((item) => (
            <article key={item.title} className="partner-premium-reason-card">
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="partner-plans" className="partner-premium-plans reveal-up delay-2">
        <div className="partner-premium-sectionhead compact">
          <span className="partner-premium-kicker soft">Gói hợp tác tham khảo</span>
          <h2>Chọn gói phù hợp với quy mô hiện tại của cửa hàng.</h2>
        </div>
        <div className="partner-premium-plan-grid">
          {plans.map((item) => (
            <article key={item.title} className={`partner-premium-plan-card${item.featured ? " is-featured" : ""}`}>
              <div className="partner-premium-plan-topline">
                <span className="partner-premium-plan-tag">{item.tag}</span>
                <strong className="partner-premium-plan-price">{item.price}</strong>
              </div>
              <h3>{item.title}</h3>
              <p>{item.summary}</p>
              <ul>
                {item.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      <section className="partner-premium-layout reveal-up delay-3">
        <article className="partner-premium-surface">
          <div className="partner-premium-sectionhead compact left">
            <span className="partner-premium-kicker soft">Lộ trình onboarding</span>
            <h2>Triển khai theo 4 bước để dễ bắt đầu và vận hành ổn định hơn.</h2>
          </div>
          <div className="partner-premium-timeline">
            {onboarding.map((item) => (
              <div key={item.step} className="partner-premium-timeline-item">
                <div className="partner-premium-timeline-step">{item.step}</div>
                <div>
                  <h3>{item.title}</h3>
                  <p>{item.text}</p>
                </div>
              </div>
            ))}
          </div>
        </article>

        <article className="partner-premium-surface partner-premium-fit">
          <div className="partner-premium-sectionhead compact left">
            <span className="partner-premium-kicker soft">Mô hình phù hợp</span>
            <h2>Rất hợp với các mô hình dịch vụ tại TP.HCM đang muốn số hóa từng phần.</h2>
          </div>
          <div className="partner-premium-fit-grid">
            {categories.map((item) => (
              <div key={item} className="partner-premium-fit-card">{item}</div>
            ))}
          </div>
        </article>
      </section>

      <section id="partner-register" className="partner-premium-register reveal-up delay-4">
        <div className="partner-premium-register__intro">
          <span className="partner-premium-kicker">Đăng ký thông tin</span>
          <h2>Bắt đầu bằng một form gọn, sau đó mình có thể tư vấn đúng mô hình cho cửa hàng của bạn.</h2>
          <p>
            Bạn chỉ cần để lại thông tin cơ bản, nhóm ngành và mô tả ngắn về nhu cầu hiện tại. Hệ thống sẽ ghi nhận yêu
            cầu đăng ký đối tác để tiếp tục xử lý.
          </p>
          <div className="partner-premium-register__notes">
            <div>
              <strong>Website công khai rõ</strong>
              <span>Danh mục, dịch vụ, FAQ, liên hệ và trang chi tiết đẹp hơn.</span>
            </div>
            <div>
              <strong>Vận hành mạch lạc</strong>
              <span>Booking, staff, tài nguyên và trạng thái xử lý đồng bộ hơn.</span>
            </div>
          </div>
        </div>

        <form className="partner-premium-form" onSubmit={handleSubmit}>
          <div className="partner-premium-form-grid">
            <label>
              <span>Tên cửa hàng / doanh nghiệp</span>
              <input
                value={form.business_name}
                onChange={(e) => setForm((prev) => ({ ...prev, business_name: e.target.value }))}
                placeholder="Ví dụ: Lumiere Studio Saigon"
              />
            </label>
            <label>
              <span>Người phụ trách</span>
              <input
                value={form.owner_name}
                onChange={(e) => setForm((prev) => ({ ...prev, owner_name: e.target.value }))}
                placeholder="Họ và tên"
              />
            </label>
            <label>
              <span>Email</span>
              <input
                value={form.email}
                onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                placeholder="email@cuahang.vn"
              />
            </label>
            <label>
              <span>Số điện thoại</span>
              <input
                value={form.phone}
                onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                placeholder="0901 xxx xxx"
              />
            </label>
            <label>
              <span>Nhóm ngành</span>
              <select value={form.category} onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}>
                {categories.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>
            <label>
              <span>Quận / Huyện hoạt động</span>
              <input
                value={form.district}
                onChange={(e) => setForm((prev) => ({ ...prev, district: e.target.value }))}
                placeholder="Chỉ nhập tên quận, ví dụ: Gò Vấp"
              />
            </label>
            <label>
              <span>Thành phố</span>
              <input value="TP. Hồ Chí Minh" readOnly />
            </label>
            <label className="is-full">
              <span>Địa chỉ chi tiết (tùy chọn)</span>
              <input
                value={form.address}
                onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))}
                placeholder="Số nhà, đường, phường/xã"
              />
            </label>
            <label className="is-full">
              <span>Website hoặc kênh tham chiếu (tùy chọn)</span>
              <input
                value={form.website_reference}
                onChange={(e) => setForm((prev) => ({ ...prev, website_reference: e.target.value }))}
                placeholder="Website, Facebook, TikTok, Instagram hoặc link tham khảo"
              />
            </label>
            <label className="is-full">
              <span>Mô tả ngắn về mô hình hoặc nhu cầu triển khai</span>
              <textarea
                value={form.description}
                onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                rows="5"
                placeholder="Ví dụ: Cửa hàng có 6 dịch vụ chính, 4 nhân sự, muốn nhận lịch online và quản lý trạng thái booking rõ hơn."
              />
            </label>
          </div>

          <div className="partner-premium-form-actions">
            <button type="submit" className="button primary" disabled={!canSubmit || submitting}>
              {submitting ? "Đang gửi..." : "Gửi đăng ký đối tác"}
            </button>
            <span>Điền đủ tên cửa hàng, người phụ trách, email, số điện thoại và quận/huyện để gửi form.</span>
          </div>

          {message ? <div className="inline-message success">{message}</div> : null}
        </form>
      </section>
    </div>
  );
}
