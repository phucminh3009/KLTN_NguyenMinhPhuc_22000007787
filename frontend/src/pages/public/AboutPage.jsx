import { useEffect, useMemo, useState } from "react";
import { NavLink } from "react-router-dom";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import SectionIntro from "../../components/SectionIntro";

const fallback = {
  title: "Giải pháp đặt lịch dịch vụ trực tuyến rõ ràng hơn cho cửa hàng và khách hàng tại TP. Hồ Chí Minh",
  sections: [
    {
      heading: "Vấn đề thường gặp",
      content:
        "Nhiều cửa hàng nhỏ vẫn nhận lịch qua tin nhắn, điện thoại hoặc ghi chép thủ công nên dễ trùng lịch, khó theo dõi trạng thái và thiếu một kênh đặt lịch chuyên nghiệp.",
    },
    {
      heading: "Giải pháp",
      content:
        "Lịch Hẹn Số giúp cửa hàng giới thiệu dịch vụ rõ ràng, nhận booking trực tuyến, quản lý lịch hẹn và phối hợp nội bộ trên cùng một hệ thống.",
    },
    {
      heading: "Mục tiêu",
      content:
        "Mang lại trải nghiệm đặt lịch dễ dùng cho khách hàng và một quy trình vận hành gọn, thực tế cho các mô hình dịch vụ nhỏ và vừa.",
    },
  ],
};

const highlights = [
  {
    label: "Dễ khám phá dịch vụ",
    desc: "Khách hàng có thể xem danh mục, giá tham khảo, thời lượng, hình ảnh và thông tin cửa hàng trên một giao diện gọn gàng hơn.",
  },
  {
    label: "Dễ đặt lịch trực tuyến",
    desc: "Luồng đặt lịch được rút gọn để người dùng đi từ tìm dịch vụ đến xác nhận lịch hẹn mà không phải qua quá nhiều màn hình phụ.",
  },
  {
    label: "Dễ quản lý sau khi đặt",
    desc: "Sau khi booking được tạo, cửa hàng có thể theo dõi trạng thái, phân công nhân sự, xử lý thanh toán và trao đổi đúng người liên quan.",
  },
];

const benefits = [
  {
    audience: "Khách hàng",
    title: "Đặt lịch nhanh và rõ thông tin",
    points: [
      "Xem dịch vụ, giá, thời lượng và khung giờ trước khi đặt",
      "Theo dõi lịch hẹn, thanh toán và thông báo trong cùng một tài khoản",
      "Trao đổi trực tiếp với cửa hàng hoặc nhân sự liên quan khi booking còn hiệu lực",
    ],
  },
  {
    audience: "Cửa hàng đối tác",
    title: "Quản lý dịch vụ và lịch hẹn mạch lạc hơn",
    points: [
      "Cập nhật dịch vụ, hình ảnh, giá và thời lượng phục vụ",
      "Xử lý booking theo trạng thái, phân công nhân sự và tài nguyên",
      "Theo dõi khách hàng, tin nhắn, thông báo và hoạt động mỗi ngày",
    ],
  },
  {
    audience: "Quản trị hệ thống",
    title: "Giữ toàn nền tảng vận hành ổn định",
    points: [
      "Duyệt đối tác, theo dõi nội dung công khai và kiểm soát chất lượng dữ liệu",
      "Giám sát booking, người dùng, thông báo và các chỉ số quan trọng",
      "Hỗ trợ các mô hình dịch vụ mở rộng thêm cửa hàng hoặc ngành nghề mới",
    ],
  },
];

const workflow = [
  {
    step: "01",
    title: "Tìm dịch vụ phù hợp",
    desc: "Khách hàng vào website, lọc theo danh mục, quận và nhu cầu để tìm lựa chọn phù hợp.",
  },
  {
    step: "02",
    title: "Xem chi tiết trước khi đặt",
    desc: "Trang chi tiết cho thấy mô tả, hình ảnh, giá tham khảo, thời lượng, lịch trống và chính sách liên quan.",
  },
  {
    step: "03",
    title: "Gửi lịch hẹn trực tuyến",
    desc: "Người dùng chọn khung giờ, điền thông tin cần thiết và xác nhận booking ngay trên website.",
  },
  {
    step: "04",
    title: "Theo dõi và xử lý sau đặt",
    desc: "Cửa hàng tiếp nhận lịch hẹn, cập nhật trạng thái và khách hàng có thể xem lại trong tài khoản của mình.",
  },
];

const operatingPoints = [
  {
    title: "Website công khai rõ ràng",
    desc: "Phần public giúp cửa hàng hiển thị dịch vụ, hình ảnh và thông tin đặt lịch theo cách chuyên nghiệp hơn.",
  },
  {
    title: "Dữ liệu tập trung hơn",
    desc: "Booking, khách hàng, nhân sự, tài nguyên và thông báo được gom về cùng một hệ thống để dễ theo dõi.",
  },
  {
    title: "Phù hợp nhiều nhóm dịch vụ",
    desc: "Hệ thống hỗ trợ nhiều ngành như làm đẹp, sức khỏe, giáo dục, studio, dịch vụ tại nhà và doanh nghiệp nhỏ.",
  },
];

const industryGroups = [
  "Làm đẹp",
  "Sức khỏe & wellness",
  "Giáo dục & kỹ năng",
  "Dịch vụ tại nhà",
  "Chụp ảnh & sự kiện",
  "Dịch vụ doanh nghiệp",
  "Dịch vụ tiện ích khác",
];

export default function AboutPage() {
  const [data, setData] = useState(fallback);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    http
      .get("/public/about")
      .then((response) => setData(response.data))
      .catch(() => setData(fallback))
      .finally(() => setLoading(false));
  }, []);

  const sections = useMemo(() => data.sections || fallback.sections, [data.sections]);

  if (loading) return <LoadingState />;

  return (
    <div className="container page-space about-premium-page">
      <section className="about-premium-hero reveal-up">
        <div className="about-premium-hero__content">
          <span className="about-premium-badge">Về Lịch Hẹn Số</span>
          <h1>{data.title || fallback.title}</h1>
          <p>
            Lịch Hẹn Số là website đặt lịch dịch vụ trực tuyến giúp khách hàng tìm dịch vụ dễ hơn và giúp cửa hàng xử lý
            booking rõ ràng hơn trong vận hành hằng ngày.
          </p>

          <div className="about-premium-tags">
            <span>Đặt lịch trực tuyến</span>
            <span>Nhiều nhóm dịch vụ</span>
            <span>Hỗ trợ cửa hàng nhỏ và vừa</span>
            <span>Phù hợp TP. Hồ Chí Minh</span>
          </div>

          <div className="about-premium-actions">
            <NavLink to="/services" className="button primary">
              Xem dịch vụ
            </NavLink>
            <NavLink to="/partner-program" className="button secondary">
              Trở thành đối tác
            </NavLink>
          </div>
        </div>

        <aside className="about-premium-hero__panel">
          <div className="about-premium-panel-card about-premium-panel-card--dark">
            <span className="about-premium-panel-label">Điểm nổi bật</span>
            <h3>Giúp khách đặt lịch thuận tiện hơn và giúp cửa hàng làm việc có quy trình hơn.</h3>
            <ul>
              <li>Tìm dịch vụ và xem thông tin rõ ràng ngay trên website</li>
              <li>Gửi booking trực tuyến thay cho cách nhận lịch rời rạc</li>
              <li>Theo dõi lịch hẹn, nhân sự và thông báo trên cùng hệ thống</li>
            </ul>
          </div>

          <div className="about-premium-stats">
            <article>
              <strong>7</strong>
              <span>nhóm dịch vụ đang hỗ trợ</span>
            </article>
            <article>
              <strong>24/7</strong>
              <span>khách có thể gửi yêu cầu đặt lịch</span>
            </article>
            <article>
              <strong>1</strong>
              <span>hệ thống quản lý tập trung</span>
            </article>
          </div>
        </aside>
      </section>

      <section className="about-premium-brief reveal-up delay-1">
        {sections.map((item) => (
          <article key={item.heading} className="about-premium-brief__card">
            <span className="about-premium-brief__kicker">{item.heading}</span>
            <p>{item.content}</p>
          </article>
        ))}
      </section>

      <section className="about-premium-section reveal-up">
        <SectionIntro
          eyebrow="Giá trị chính"
          title="Website giải quyết được nhu cầu thật của cả khách hàng và cửa hàng"
          description="Từ lúc khám phá dịch vụ đến khi xử lý lịch hẹn, mọi phần đều hướng tới việc sử dụng hằng ngày thay vì chỉ trình bày cho đẹp."
        />

        <div className="about-premium-highlight-grid">
          {highlights.map((item, index) => (
            <article key={item.label} className={`about-premium-highlight-card about-premium-highlight-card--${index + 1}`}>
              <strong>{item.label}</strong>
              <p>{item.desc}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="about-premium-split reveal-up">
        <div className="about-premium-surface">
          <SectionIntro
            eyebrow="Lợi ích theo nhóm"
            title="Mỗi nhóm người dùng đều có lý do rõ ràng để sử dụng hệ thống"
            description="Khách hàng, cửa hàng đối tác và quản trị hệ thống đều có những thao tác thực tế được hỗ trợ ngay trên website."
          />

          <div className="about-premium-benefit-grid">
            {benefits.map((item) => (
              <article key={item.audience} className="about-premium-benefit-card">
                <span>{item.audience}</span>
                <h3>{item.title}</h3>
                <ul>
                  {item.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="about-premium-section reveal-up">
        <SectionIntro
          eyebrow="Cách hoạt động"
          title="Luồng sử dụng từ lúc tìm dịch vụ đến khi hoàn tất lịch hẹn"
          description="Quy trình được chia thành các bước ngắn để người dùng mới vẫn có thể hiểu nhanh và thao tác dễ dàng."
        />

        <div className="about-premium-workflow">
          {workflow.map((item) => (
            <article key={item.step} className="about-premium-workflow__card">
              <span>{item.step}</span>
              <h3>{item.title}</h3>
              <p>{item.desc}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="about-premium-grid reveal-up">
        <article className="about-premium-surface">
          <SectionIntro
            eyebrow="Vận hành hằng ngày"
            title="Hệ thống được tổ chức để cửa hàng dễ dùng hơn trong công việc thực tế"
            description="Mỗi phần đều hướng tới việc giảm rối trong khâu nhận lịch, xử lý khách hàng và phối hợp nội bộ."
          />

          <div className="about-premium-role-grid">
            {operatingPoints.map((item) => (
              <article key={item.title} className="about-premium-role-card">
                <strong>{item.title}</strong>
                <p>{item.desc}</p>
              </article>
            ))}
          </div>
        </article>

        <article className="about-premium-surface about-premium-surface--accent">
          <SectionIntro
            eyebrow="Nhóm dịch vụ"
            title="Linh hoạt cho nhiều mô hình đang kinh doanh tại TP. Hồ Chí Minh"
            description="Danh mục được tổ chức theo hướng mở để website có thể phục vụ nhiều ngành dịch vụ thay vì bó hẹp trong một mô hình duy nhất."
          />

          <div className="about-premium-industry-list">
            {industryGroups.map((item) => (
              <div key={item} className="about-premium-industry-item">
                {item}
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className="about-premium-cta reveal-up">
        <div>
          <span className="about-premium-badge about-premium-badge--light">Bắt đầu ngay</span>
          <h2>Sẵn sàng khám phá dịch vụ hoặc đưa cửa hàng của bạn lên hệ thống?</h2>
          <p>
            Bạn có thể xem danh sách dịch vụ đang hoạt động, gửi yêu cầu tư vấn hoặc đăng ký trở thành đối tác ngay trên website.
          </p>
        </div>
        <div className="about-premium-actions">
          <NavLink to="/services" className="button secondary">
            Xem dịch vụ
          </NavLink>
          <NavLink to="/contact" className="button primary">
            Liên hệ tư vấn
          </NavLink>
        </div>
      </section>
    </div>
  );
}
