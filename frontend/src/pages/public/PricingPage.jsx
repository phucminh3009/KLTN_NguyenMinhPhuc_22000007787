import { NavLink } from "react-router-dom";
import SectionIntro from "../../components/SectionIntro";

const packageCards = [
  {
    name: "Gói khởi động",
    badge: "Dành cho cửa hàng mới lên online",
    price: "1.500.000 đ / tháng",
    highlight: "Có website công khai và form đặt lịch rõ ràng",
    summary:
      "Phù hợp cho mô hình đang cần một website chỉn chu để giới thiệu dịch vụ, tiếp nhận lịch online và bắt đầu chuẩn hóa cách vận hành.",
    items: [
      "Website công khai theo đúng nhóm dịch vụ và khu vực hoạt động",
      "Tối đa 5 dịch vụ mở lịch với form booking và CTA rõ ràng",
      "Thiết lập hồ sơ đối tác, hotline, FAQ và chính sách cơ bản",
      "Hỗ trợ onboarding ban đầu để cửa hàng có thể tự cập nhật nội dung",
    ],
    tone: "starter",
    cta: "Bắt đầu với gói này",
  },
  {
    name: "Gói tiêu chuẩn",
    badge: "Phù hợp nhất cho đa dịch vụ",
    price: "3.000.000 đ / tháng",
    highlight: "Có public site + booking flow + partner portal",
    summary:
      "Dành cho mô hình đã có nhiều dịch vụ, nhiều người xử lý lịch và cần dashboard thực tế hơn để theo dõi booking mỗi ngày.",
    items: [
      "Không giới hạn số dịch vụ công khai theo danh mục",
      "Quản lý nhiều nhân sự, tài nguyên và trạng thái lịch hẹn",
      "Partner portal để xử lý booking, cập nhật lịch, theo dõi khách hàng",
      "Thiết lập chính sách đổi lịch, thông báo cơ bản và onboarding vận hành",
    ],
    tone: "featured",
    cta: "Trao đổi nhu cầu",
  },
  {
    name: "Gói mở rộng",
    badge: "Theo quy mô và mô hình riêng",
    price: "Liên hệ tư vấn",
    highlight: "Mở rộng cho nhiều chi nhánh hoặc quy trình riêng",
    summary:
      "Phù hợp khi doanh nghiệp cần nhiều role, nhiều điểm phục vụ, nhiều quy tắc nội bộ hoặc muốn triển khai sâu theo ngành đặc thù.",
    items: [
      "Thiết kế flow theo ngành: beauty, wellness, education, home service, business service",
      "Mở rộng báo cáo, phân quyền và cấu hình theo chi nhánh hoặc mô hình hoạt động",
      "Tùy biến nội dung công khai và booking flow theo cách vận hành thực tế",
      "Đồng hành sau triển khai để tối ưu tỷ lệ đặt lịch và trải nghiệm sử dụng",
    ],
    tone: "expand",
    cta: "Nhận báo giá",
  },
];

const stages = [
  {
    step: "01",
    title: "Khảo sát mô hình",
    text: "Làm rõ nhóm dịch vụ, khu vực hoạt động tại TP.HCM, vai trò xử lý booking và mức độ cần số hóa trước khi triển khai.",
  },
  {
    step: "02",
    title: "Lên public site",
    text: "Chuẩn hóa danh mục, nội dung, ảnh, giá, FAQ và cách hiển thị để khách hàng nhìn vào là hiểu ngay dịch vụ.",
  },
  {
    step: "03",
    title: "Cấu hình đặt lịch",
    text: "Thiết lập form booking, khung giờ, nhân sự, tài nguyên, chính sách hủy đổi và luồng xác nhận phù hợp mô hình.",
  },
  {
    step: "04",
    title: "Vận hành & mở rộng",
    text: "Bàn giao dashboard, hướng dẫn sử dụng cho đội ngũ và tiếp tục tinh chỉnh khi số lượng booking tăng lên.",
  },
];

const useCases = [
  {
    title: "Salon / nails / spa",
    tag: "Nhóm làm đẹp",
    text: "Phù hợp với mô hình có nhiều dịch vụ ngắn - dài, cần sắp lịch theo nhân sự và hiển thị giá, thời lượng rõ ràng.",
  },
  {
    title: "Clinic nhỏ / wellness",
    tag: "Theo lịch hẹn chuyên môn",
    text: "Cần nhấn mạnh khung giờ, thông tin trước khi đặt và trải nghiệm xác nhận lịch rõ ràng để giảm sai sót.",
  },
  {
    title: "Dịch vụ tại nhà",
    tag: "Theo khu vực phục vụ",
    text: "Phù hợp khi cần lọc theo quận, loại nhu cầu và khả năng điều phối người đi hiện trường hoặc nhóm kỹ thuật.",
  },
  {
    title: "Studio / giáo dục / coaching",
    tag: "Theo lịch cá nhân hóa",
    text: "Hợp với các mô hình muốn hiển thị chuyên viên, gói dịch vụ, lịch trống và giữ trải nghiệm đặt lịch thật gọn.",
  },
];

const included = [
  "Thiết kế website công khai rõ ràng, dễ xem dịch vụ và dễ chốt đặt lịch.",
  "Cấu hình danh mục, ảnh, giá, thời lượng, khu vực phục vụ và nội dung chi tiết.",
  "Flow đặt lịch online rõ ràng, sạch, dễ dùng cho khách hàng mới.",
  "Partner portal để cửa hàng xử lý booking, cập nhật trạng thái và xem dữ liệu cơ bản.",
  "Onboarding triển khai để đội ngũ biết cách cập nhật nội dung và vận hành mỗi ngày.",
  "Gợi ý hướng mở rộng khi cần thêm chi nhánh, nhiều vai trò hoặc báo cáo sâu hơn.",
];

const compareRows = [
  ["Website công khai rõ ràng", true, true, true],
  ["Form đặt lịch trực tuyến", true, true, true],
  ["Nhiều nhân sự / tài nguyên", false, true, true],
  ["Partner portal xử lý booking", false, true, true],
  ["Cấu hình nhiều chi nhánh", false, false, true],
  ["Tùy biến theo ngành", false, false, true],
];

const faqs = [
  {
    q: "Mô hình này có phải chỉ dành cho salon và spa không?",
    a: "Không. Bộ khung này phù hợp cho beauty, wellness, giáo dục, dịch vụ tại nhà, studio, doanh nghiệp nhỏ và nhiều mô hình cần đặt lịch theo khung giờ.",
  },
  {
    q: "Có thể bắt đầu nhỏ rồi nâng cấp dần không?",
    a: "Có. Đây là hướng triển khai được ưu tiên: lên public site gọn trước, sau đó mới mở rộng flow booking, portal và cấu hình sâu hơn khi mô hình đã ổn định.",
  },
  {
    q: "Nếu cửa hàng có nhiều quận hoặc nhiều chi nhánh thì sao?",
    a: "Khi bắt đầu có nhiều điểm phục vụ hoặc nhiều loại quy trình nội bộ, gói mở rộng sẽ phù hợp hơn để cấu hình theo thực tế vận hành.",
  },
  {
    q: "Trang công khai và dashboard có đi cùng một style không?",
    a: "Có. Giao diện công khai và các cổng quản lý được thiết kế đồng bộ để người dùng dễ sử dụng và cửa hàng dễ vận hành hằng ngày.",
  },
];

export default function PricingPage() {
  return (
    <div className="container page-space stack-list public-page-shell pps-pricing-page">
      <section className="pps-hero">
        <div className="pps-hero-copy card editorial-surface">
          <div className="pps-kicker">Mô hình hợp tác</div>
          <h1>Xây website đặt lịch theo từng giai đoạn để cửa hàng đi từ giới thiệu dịch vụ đến vận hành ổn định hơn.</h1>
          <p>
            Đây là mô hình triển khai giúp cửa hàng có website công khai rõ ràng, luồng đặt lịch dễ dùng và hệ thống quản lý đủ gọn để dùng hằng ngày.
          </p>

          <div className="pps-chip-row">
            <span className="pps-chip">Website công khai</span>
            <span className="pps-chip">Đặt lịch trực tuyến</span>
            <span className="pps-chip">Portal đối tác</span>
            <span className="pps-chip">Onboarding triển khai</span>
          </div>

          <div className="pps-hero-actions">
            <NavLink to="/contact" className="button primary">Nhận tư vấn triển khai</NavLink>
            <NavLink to="/services" className="button secondary">Xem dịch vụ</NavLink>
          </div>

          <div className="pps-hero-metrics">
            <article>
              <strong>3 gói</strong>
              <span>từ khởi động đến mở rộng</span>
            </article>
            <article>
              <strong>4 bước</strong>
              <span>triển khai rõ ràng, dễ hiểu</span>
            </article>
            <article>
              <strong>TP.HCM</strong>
              <span>một phạm vi vận hành tập trung</span>
            </article>
          </div>
        </div>

        <aside className="pps-hero-side card">
          <div className="pps-side-badge">Lộ trình nên chọn</div>
          <h3>Bắt đầu gọn, nhưng vẫn đủ nền để mở rộng khi lượng booking tăng.</h3>
          <p>
            Với phần lớn cửa hàng dịch vụ, cách làm hiệu quả là lên website công khai trước, tối ưu luồng đặt lịch và sau đó mở rộng dần phần quản lý nội bộ.
          </p>

          <div className="pps-side-list">
            <div>
              <span>01</span>
              <div>
                <strong>Khởi động</strong>
                <p>Ra website nhanh, có thông tin rõ và nhận lịch được ngay.</p>
              </div>
            </div>
            <div>
              <span>02</span>
              <div>
                <strong>Vận hành tiêu chuẩn</strong>
                <p>Có thêm dashboard, nhiều dịch vụ, nhiều nhân sự và lịch hẹn rõ ràng hơn.</p>
              </div>
            </div>
            <div>
              <span>03</span>
              <div>
                <strong>Mở rộng theo mô hình</strong>
                <p>Tùy biến sâu khi cửa hàng có nhiều chi nhánh hoặc nhiều quy trình riêng.</p>
              </div>
            </div>
          </div>
        </aside>
      </section>

      <section className="stack-list compact-gap">
        <SectionIntro
          eyebrow="Gói triển khai"
          title="Ba lựa chọn rõ ràng để chọn đúng mức đầu tư cho từng giai đoạn phát triển"
          description="Không làm bảng giá dày và rối. Mỗi gói tập trung vào một nhu cầu thực tế mà cửa hàng thường gặp khi chuyển sang đặt lịch online."
        />

        <div className="pps-package-grid">
          {packageCards.map((item) => (
            <article key={item.name} className={`pps-package-card ${item.tone}`}>
              <div className="pps-package-head">
                <span className="pps-plan-badge">{item.badge}</span>
                <h3>{item.name}</h3>
                <strong>{item.price}</strong>
                <em>{item.highlight}</em>
                <p>{item.summary}</p>
              </div>

              <ul className="pps-feature-list">
                {item.items.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>

              <NavLink to="/contact" className={`button ${item.tone === "featured" ? "primary" : "secondary"} wide`}>
                {item.cta}
              </NavLink>
            </article>
          ))}
        </div>
      </section>

      <section className="pps-section-grid">
        <article className="card pps-included-card">
          <SectionIntro
            eyebrow="Bao gồm trong triển khai"
            title="Không chỉ có giao diện, mà còn hoàn thiện cách khách đặt lịch và cửa hàng vận hành"
            description="Đây là những phần cốt lõi giúp website đi từ đẹp sang thực sự dùng được."
          />
          <div className="pps-included-list">
            {included.map((line) => (
              <div key={line} className="pps-included-item">{line}</div>
            ))}
          </div>
        </article>

        <article className="card pps-compare-card">
          <div className="pps-table-head">
            <span className="eyebrow">So sánh nhanh</span>
            <h3>Nhìn một lần là biết gói nào hợp hơn</h3>
          </div>
          <div className="pps-table-wrap">
            <table className="pps-compare-table">
              <thead>
                <tr>
                  <th>Hạng mục</th>
                  <th>Khởi động</th>
                  <th>Tiêu chuẩn</th>
                  <th>Mở rộng</th>
                </tr>
              </thead>
              <tbody>
                {compareRows.map(([name, a, b, c]) => (
                  <tr key={name}>
                    <td>{name}</td>
                    <td>{a ? "Có" : "—"}</td>
                    <td>{b ? "Có" : "—"}</td>
                    <td>{c ? "Có" : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      </section>

      <section className="stack-list compact-gap">
        <SectionIntro
          eyebrow="Quy trình triển khai"
          title="Mô hình hợp tác được chia thành 4 bước rõ ràng để dễ bắt đầu và dễ theo dõi"
          description="Website được triển khai theo thứ tự rõ ràng để dễ bắt đầu và hạn chế phát sinh rối khi đưa vào sử dụng."
          center
        />

        <div className="pps-timeline-grid">
          {stages.map((stage) => (
            <article key={stage.step} className="pps-stage-card">
              <span>{stage.step}</span>
              <h3>{stage.title}</h3>
              <p>{stage.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="stack-list compact-gap">
        <SectionIntro
          eyebrow="Chọn theo mô hình"
          title="Mỗi ngành có một kiểu booking khác nhau, nên cách triển khai cũng cần khác"
          description="Phần này giúp đối tác nhìn ra website hỗ trợ gì cho đúng loại hình dịch vụ của họ."
        />
        <div className="pps-usecase-grid">
          {useCases.map((item) => (
            <article key={item.title} className="pps-usecase-card">
              <span>{item.tag}</span>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="pps-faq-cta-grid">
        <article className="card pps-faq-card">
          <SectionIntro
            eyebrow="Câu hỏi thường gặp"
            title="Những điều đối tác hay hỏi trước khi bắt đầu"
            description="Trình bày gọn để khách đọc nhanh mà vẫn đủ thông tin cần thiết."
          />
          <div className="pps-faq-list">
            {faqs.map((faq) => (
              <details key={faq.q} className="pps-faq-item">
                <summary>{faq.q}</summary>
                <p>{faq.a}</p>
              </details>
            ))}
          </div>
        </article>

        <aside className="pps-cta-card">
          <span className="pps-kicker">Sẵn sàng bắt đầu?</span>
          <h3>Chọn cách triển khai phù hợp với quy mô hiện tại, rồi mở rộng dần khi mô hình đã vào guồng.</h3>
          <p>
            Đây là hướng đi thực tế cho một website dịch vụ: phần công khai rõ ràng, luồng đặt lịch dễ dùng và phần quản lý đủ gọn để cửa hàng vận hành hằng ngày.
          </p>
          <div className="pps-cta-actions">
            <NavLink to="/contact" className="button primary wide">Nhận tư vấn 1:1</NavLink>
            <NavLink to="/partner-program" className="button secondary wide">Xem trang đối tác</NavLink>
          </div>
        </aside>
      </section>
    </div>
  );
}
