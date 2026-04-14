import { useMemo, useState } from "react";
import { NavLink } from "react-router-dom";
import { http } from "../../api/http";

const CONTACT_CHANNELS = [
  {
    label: "Hotline triển khai",
    value: "1900 2468",
    note: "Ưu tiên tư vấn đưa cửa hàng lên website, cấu hình đặt lịch và xử lý nhu cầu triển khai nhanh tại TP.HCM.",
  },
  {
    label: "Email hỗ trợ",
    value: "cskh@lichhenso.vn",
    note: "Phù hợp khi bạn cần gửi mô tả mô hình kinh doanh, nhu cầu nhiều chi nhánh hoặc yêu cầu hỗ trợ chi tiết hơn.",
  },
  {
    label: "Thời gian phản hồi",
    value: "Trong 1 ngày làm việc",
    note: "Đội ngũ phản hồi theo mức ưu tiên cho các nhu cầu onboarding đối tác, website công khai và vận hành booking.",
  },
];

const SUBJECT_OPTIONS = [
  "Tư vấn triển khai website",
  "Đăng ký trở thành đối tác",
  "Tư vấn mô hình nhiều cửa hàng",
  "Hỗ trợ vận hành và lịch hẹn",
  "Hợp tác nội dung / truyền thông",
];

const SUPPORT_AREAS = [
  {
    title: "Khu vực triển khai hiện tại",
    value: "TP. Hồ Chí Minh",
    note: "Hỗ trợ mô hình salon, spa, clinic nhỏ, giáo dục, dịch vụ tại nhà, sự kiện và tiện ích.",
  },
  {
    title: "Kênh làm việc",
    value: "Call · Email · Zalo",
    note: "Tư vấn ban đầu, gửi đề xuất triển khai và chốt luồng hỗ trợ phù hợp cho từng cửa hàng.",
  },
  {
    title: "Mức độ hỗ trợ",
    value: "Triển khai + vận hành",
    note: "Không chỉ nhận thông tin liên hệ, đội ngũ còn hỗ trợ định hướng gói và cách đưa dịch vụ lên online rõ ràng hơn.",
  },
];

const NEXT_STEPS = [
  {
    step: "01",
    title: "Tiếp nhận nhu cầu",
    description: "Đọc nhanh thông tin bạn gửi để hiểu loại hình dịch vụ, khu vực hoạt động và mục tiêu triển khai.",
  },
  {
    step: "02",
    title: "Liên hệ xác nhận",
    description: "Đội ngũ gọi lại hoặc phản hồi email để làm rõ mô hình, số dịch vụ, số nhân sự và nhu cầu booking.",
  },
  {
    step: "03",
    title: "Đề xuất hướng phù hợp",
    description: "Gợi ý cách lên public site, trang dịch vụ, form đặt lịch và portal quản trị theo đúng quy mô cửa hàng.",
  },
  {
    step: "04",
    title: "Bắt đầu triển khai",
    description: "Khi phù hợp, hệ thống được cấu hình theo gói và lộ trình onboarding rõ ràng để cửa hàng đi vào vận hành.",
  },
];

const initialForm = {
  full_name: "",
  email: "",
  phone: "",
  subject: SUBJECT_OPTIONS[0],
  message: "",
};

export default function ContactPage() {
  const [form, setForm] = useState(initialForm);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");

  const canSubmit = useMemo(
    () => form.full_name.trim() && form.email.trim() && form.phone.trim() && form.message.trim(),
    [form]
  );

  async function handleSubmit(event) {
    event.preventDefault();
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    setMessage("");

    try {
      const response = await http.post("/public/contact", form);
      setMessage(response.data?.message || "Yêu cầu của bạn đã được gửi thành công.");
      setForm(initialForm);
    } catch (error) {
      setMessage(error.response?.data?.message || "Không thể gửi yêu cầu ở thời điểm hiện tại.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="container page-space stack-list public-page-shell public-real-shell lhs-contact-premium-page">
      <section className="card lhs-contact-hero reveal-up">
        <div className="lhs-contact-hero__main">
          <div className="lhs-contact-kicker">Liên hệ</div>
          <h1 className="lhs-contact-title">Liên hệ để được hỗ trợ, tư vấn và giải đáp nhanh hơn.</h1>
          <p className="lhs-contact-copy">
            Dành cho khách hàng cần hỗ trợ sử dụng dịch vụ, cửa hàng muốn đăng ký hợp tác hoặc đơn vị đang cần tư vấn để đưa dịch vụ lên hệ thống.
          </p>

          <div className="lhs-contact-actions">
            <a href="#contact-request" className="button primary">Gửi yêu cầu ngay</a>
            <NavLink to="/partner-program" className="button secondary">Đăng ký đối tác</NavLink>
          </div>

          <div className="lhs-contact-stats">
            <article>
              <strong>TP.HCM</strong>
              <span>Khu vực hỗ trợ chính</span>
            </article>
            <article>
              <strong>1 ngày</strong>
              <span>Thời gian phản hồi mục tiêu</span>
            </article>
            <article>
              <strong>4 bước</strong>
              <span>Từ tiếp nhận đến đề xuất</span>
            </article>
          </div>
        </div>

        <aside className="lhs-contact-hero__panel">
          <div className="lhs-contact-panel__kicker">Tiếp nhận nhanh</div>
          <h2>Chọn đúng kênh để chúng tôi tiếp nhận và phản hồi nhu cầu của bạn nhanh hơn.</h2>
          <p>
            Bạn có thể liên hệ để hỏi thông tin dịch vụ, đăng ký trở thành đối tác hoặc nhận hỗ trợ trong quá trình sử dụng hệ thống.
          </p>

          <div className="lhs-contact-panel__list">
            {SUPPORT_AREAS.map((item) => (
              <article key={item.title} className="lhs-contact-panel__item">
                <span>{item.title}</span>
                <strong>{item.value}</strong>
                <p>{item.note}</p>
              </article>
            ))}
          </div>
        </aside>
      </section>

      <section className="lhs-contact-grid lhs-contact-grid--channels reveal-up delay-1">
        <article className="card lhs-contact-section-card lhs-contact-section-card--span">
          <div className="lhs-contact-section-head">
            <div>
              <span className="lhs-contact-section-kicker">Kênh liên hệ chính</span>
              <h2>Chọn hotline, email hoặc gửi form để đội ngũ tiếp nhận đúng nhu cầu.</h2>
            </div>
            <p>
              Chọn hotline, email hoặc form liên hệ tùy theo nhu cầu để đội ngũ xử lý đúng đầu việc và phản hồi thuận tiện hơn.
            </p>
          </div>

          <div className="lhs-contact-channel-grid">
            {CONTACT_CHANNELS.map((item) => (
              <article key={item.label} className="lhs-contact-channel-card">
                <span>{item.label}</span>
                <strong>{item.value}</strong>
                <p>{item.note}</p>
              </article>
            ))}
          </div>
        </article>
      </section>

      <section className="lhs-contact-grid reveal-up delay-2">
        <article id="contact-request" className="card lhs-contact-section-card lhs-contact-form-card">
          <div className="lhs-contact-section-head lhs-contact-section-head--compact">
            <div>
              <span className="lhs-contact-section-kicker">Gửi yêu cầu</span>
              <h2>Điền nhanh thông tin để đội ngũ liên hệ lại và tư vấn hướng phù hợp.</h2>
            </div>
            <p>
              Mô tả ngắn loại hình dịch vụ, số lượng chi nhánh hoặc vấn đề bạn đang muốn xử lý để nhận tư vấn sát hơn.
            </p>
          </div>

          <form className="lhs-contact-form" onSubmit={handleSubmit}>
            <div className="lhs-contact-form__grid">
              <label>
                <span>Họ và tên</span>
                <input
                  value={form.full_name}
                  onChange={(e) => setForm((prev) => ({ ...prev, full_name: e.target.value }))}
                  placeholder="Ví dụ: Nguyễn Minh Phúc"
                />
              </label>
              <label>
                <span>Email</span>
                <input
                  value={form.email}
                  onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                  placeholder="ban@cuahang.vn"
                />
              </label>
              <label>
                <span>Số điện thoại</span>
                <input
                  value={form.phone}
                  onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))}
                  placeholder="090x xxx xxx"
                />
              </label>
              <label>
                <span>Chủ đề</span>
                <select value={form.subject} onChange={(e) => setForm((prev) => ({ ...prev, subject: e.target.value }))}>
                  {SUBJECT_OPTIONS.map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </label>
            </div>

            <label className="lhs-contact-form__full">
              <span>Nội dung cần trao đổi</span>
              <textarea
                value={form.message}
                onChange={(e) => setForm((prev) => ({ ...prev, message: e.target.value }))}
                rows="7"
                placeholder="Mô tả ngắn mô hình kinh doanh, loại dịch vụ, số lượng nhân sự hoặc vấn đề bạn đang muốn xử lý."
              />
            </label>

            <div className="lhs-contact-form__footer">
              <div className="lhs-contact-form__hint">
                Chúng tôi ưu tiên phản hồi cho nhu cầu triển khai website đặt lịch, onboarding đối tác và hỗ trợ vận hành tại TP.HCM.
              </div>
              <div className="lhs-contact-form__actions">
                <button type="submit" className="button primary" disabled={!canSubmit || submitting}>
                  {submitting ? "Đang gửi..." : "Gửi yêu cầu"}
                </button>
                <a className="button secondary" href="tel:19002468">Gọi hotline</a>
              </div>
            </div>

            {message ? <div className="inline-message success">{message}</div> : null}
          </form>
        </article>

        <aside className="card lhs-contact-section-card lhs-contact-process-card">
          <div className="lhs-contact-section-head lhs-contact-section-head--compact">
            <div>
              <span className="lhs-contact-section-kicker">Quy trình tiếp nhận</span>
              <h2>Sau khi gửi thông tin, điều gì sẽ diễn ra tiếp theo?</h2>
            </div>
          </div>

          <div className="lhs-contact-steps">
            {NEXT_STEPS.map((item) => (
              <article key={item.step} className="lhs-contact-step">
                <div className="lhs-contact-step__number">{item.step}</div>
                <div>
                  <strong>{item.title}</strong>
                  <p>{item.description}</p>
                </div>
              </article>
            ))}
          </div>

          <div className="lhs-contact-support-box">
            <strong>Cần bắt đầu nhanh hơn?</strong>
            <p>Bạn có thể xem trước mô hình hợp tác, gói triển khai hoặc trang FAQ để làm rõ nhu cầu trước khi gửi form.</p>
            <div className="lhs-contact-support-box__actions">
              <NavLink to="/partner-program" className="button secondary">Xem đối tác</NavLink>
              <NavLink to="/faq" className="button ghost">Xem FAQ</NavLink>
            </div>
          </div>
        </aside>
      </section>
    </div>
  );
}
