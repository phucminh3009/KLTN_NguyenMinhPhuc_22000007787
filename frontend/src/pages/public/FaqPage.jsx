import { useEffect, useMemo, useState } from "react";
import { NavLink } from "react-router-dom";
import { http } from "../../api/http";
import SectionIntro from "../../components/SectionIntro";

const FALLBACK_FAQS = [
  {
    id: 1,
    question: "Tôi có thể đặt lịch trực tiếp trên website không?",
    answer:
      "Có. Bạn có thể chọn dịch vụ, xem khung giờ còn trống, điền thông tin và gửi booking trực tuyến ngay trên website.",
  },
  {
    id: 2,
    question: "Website phù hợp với những mô hình nào?",
    answer:
      "Phù hợp cho salon, spa, nail, clinic nhỏ, giáo dục, wellness, dịch vụ tại nhà, studio, doanh nghiệp nhỏ và nhiều mô hình dịch vụ khác tại TP.HCM.",
  },
  {
    id: 3,
    question: "Đối tác có quản lý được dịch vụ, nhân sự và lịch làm việc riêng không?",
    answer:
      "Có. Mỗi đối tác có portal riêng để quản lý dịch vụ, booking, nhân sự, tài nguyên, lịch làm việc, báo cáo và các cài đặt vận hành cần thiết.",
  },
  {
    id: 4,
    question: "Nếu cần hỗ trợ sau khi đặt lịch thì liên hệ ở đâu?",
    answer:
      "Khách hàng có thể gửi yêu cầu hỗ trợ ngay trong tài khoản, theo dõi trạng thái xử lý hoặc liên hệ trực tiếp qua trang Liên hệ để được phản hồi nhanh hơn.",
  },
  {
    id: 5,
    question: "Hệ thống có hỗ trợ đặt cọc hoặc theo dõi thanh toán không?",
    answer:
      "Có. Tùy cấu hình của từng đối tác, website có thể hiển thị đặt cọc, thanh toán online, trạng thái giao dịch và lịch sử thanh toán của khách hàng.",
  },
  {
    id: 6,
    question: "Đối tác muốn xuất hiện trên website thì cần làm gì?",
    answer:
      "Bạn chỉ cần gửi hồ sơ ở mục Trở thành đối tác. Đội ngũ vận hành sẽ xem xét mô hình, tư vấn gói phù hợp và hướng dẫn cấu hình ban đầu.",
  },
];

const GROUPS = ["Tất cả", "Đặt lịch", "Đối tác", "Thanh toán", "Hỗ trợ"];

function normalize(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function detectGroup(item) {
  const bag = normalize(`${item.question} ${item.answer}`);
  if (bag.includes("doi tac") || bag.includes("nhan su") || bag.includes("lich lam viec") || bag.includes("portal")) {
    return "Đối tác";
  }
  if (bag.includes("thanh toan") || bag.includes("dat coc") || bag.includes("giao dich")) {
    return "Thanh toán";
  }
  if (bag.includes("ho tro") || bag.includes("ticket") || bag.includes("lien he") || bag.includes("phan hoi")) {
    return "Hỗ trợ";
  }
  return "Đặt lịch";
}

export default function FaqPage() {
  const [items, setItems] = useState(FALLBACK_FAQS);
  const [keyword, setKeyword] = useState("");
  const [group, setGroup] = useState("Tất cả");
  const [openId, setOpenId] = useState(1);

  useEffect(() => {
    http
      .get("/public/faqs")
      .then((response) => {
        const incoming = response?.data?.items;
        if (Array.isArray(incoming) && incoming.length) {
          setItems(incoming);
          setOpenId(incoming[0]?.id ?? 1);
        }
      })
      .catch(() => {});
  }, []);

  const enriched = useMemo(() => items.map((item) => ({ ...item, group: detectGroup(item) })), [items]);

  const filtered = useMemo(() => {
    const q = normalize(keyword.trim());
    return enriched.filter((item) => {
      const matchGroup = group === "Tất cả" || item.group === group;
      const bag = normalize(`${item.question} ${item.answer} ${item.group}`);
      const matchKeyword = !q || bag.includes(q);
      return matchGroup && matchKeyword;
    });
  }, [enriched, group, keyword]);

  const counts = useMemo(() => {
    const map = Object.fromEntries(GROUPS.map((item) => [item, 0]));
    enriched.forEach((item) => {
      map[item.group] = (map[item.group] || 0) + 1;
      map["Tất cả"] += 1;
    });
    return map;
  }, [enriched]);

  const highlightedGroups = useMemo(() => {
    return GROUPS.filter((item) => item !== "Tất cả")
      .map((item) => ({ label: item, count: counts[item] || 0 }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);
  }, [counts]);

  const openItem = filtered.find((item) => item.id === openId) || filtered[0];

  useEffect(() => {
    if (filtered.length && !filtered.some((item) => item.id === openId)) {
      setOpenId(filtered[0].id);
    }
  }, [filtered, openId]);

  return (
    <div className="container page-space stack-list public-page-shell public-real-shell faq-premium-page">
      <section className="card faq-premium-hero reveal-up">
        <div className="faq-premium-hero__grid">
          <div className="faq-premium-hero__content">
            <SectionIntro
              eyebrow="Câu hỏi thường gặp"
              title="FAQ rõ ràng, gọn hơn và đủ thông tin để khách hàng lẫn đối tác bắt đầu nhanh hơn"
              description="Tra cứu nhanh các câu hỏi về đặt lịch, thanh toán, hỗ trợ và vận hành cửa hàng trong một giao diện dễ nhìn hơn."
            />

            <div className="faq-premium-hero__chips">
              <span className="chip">Tra cứu nhanh theo nhu cầu</span>
              <span className="chip">Lọc theo chủ đề</span>
              <span className="chip">Đi thẳng tới liên hệ</span>
            </div>

            <div className="faq-premium-hero__metrics">
              <article>
                <strong>{counts["Tất cả"] || 0}</strong>
                <span>Câu hỏi sẵn có</span>
              </article>
              <article>
                <strong>{GROUPS.length - 1}</strong>
                <span>Nhóm nội dung</span>
              </article>
              <article>
                <strong>TP.HCM</strong>
                <span>Phạm vi triển khai</span>
              </article>
            </div>
          </div>

          <aside className="faq-premium-hero__panel">
            <div className="faq-premium-hero__panel-badge">Tra cứu nhanh</div>
            <h3>Chọn đúng chủ đề để đi tới câu trả lời nhanh hơn.</h3>
            <p>
              Phù hợp cho khách đang tìm hiểu dịch vụ, đối tác muốn triển khai website và người vận hành cần kiểm tra luồng booking.
            </p>
            <div className="faq-premium-hero__topics">
              {highlightedGroups.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  className={`faq-topic-chip ${group === item.label ? "is-active" : ""}`}
                  onClick={() => setGroup(item.label)}
                >
                  <span>{item.label}</span>
                  <strong>{item.count}</strong>
                </button>
              ))}
            </div>
          </aside>
        </div>
      </section>

      <section className="card faq-premium-toolbar reveal-up">
        <div className="faq-premium-toolbar__row">
          <input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Tìm câu hỏi theo nội dung bạn đang quan tâm"
          />

          <select value={group} onChange={(e) => setGroup(e.target.value)}>
            {GROUPS.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <NavLink to="/contact" className="button secondary faq-premium-toolbar__cta">
            Liên hệ tư vấn
          </NavLink>
        </div>

        <div className="faq-premium-toolbar__summary">
          <span>{group === "Tất cả" ? "Tất cả chủ đề" : group}</span>
          <strong>{filtered.length} câu trả lời đang hiển thị</strong>
        </div>
      </section>

      <section className="faq-premium-layout reveal-up">
        <div className="faq-premium-accordion card">
          <div className="faq-premium-accordion__head">
            <h3>Câu hỏi phổ biến</h3>
            <p>Chọn từng mục để xem câu trả lời chi tiết.</p>
          </div>

          <div className="faq-premium-accordion__list">
            {filtered.map((item) => {
              const isOpen = openItem?.id === item.id;
              return (
                <article key={item.id} className={`faq-premium-item ${isOpen ? "is-open" : ""}`}>
                  <button type="button" className="faq-premium-item__trigger" onClick={() => setOpenId(item.id)}>
                    <span className="faq-premium-item__meta">{item.group}</span>
                    <span className="faq-premium-item__question">{item.question}</span>
                    <span className="faq-premium-item__icon">{isOpen ? "−" : "+"}</span>
                  </button>
                  {isOpen ? (
                    <div className="faq-premium-item__answer">
                      <p>{item.answer}</p>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        </div>

        <aside className="faq-premium-sidebar stack-list compact-gap">
          <article className="faq-premium-sidecard faq-premium-sidecard--highlight">
            <span className="faq-premium-sidecard__eyebrow">Mục đang chọn</span>
            <h3>{openItem?.question || "Chưa có câu hỏi phù hợp"}</h3>
            <p>{openItem?.answer || "Hãy đổi từ khóa hoặc chủ đề để xem thêm câu trả lời khác."}</p>
          </article>

          <article className="faq-premium-sidecard">
            <strong>Khách hàng</strong>
            <p>Tra cứu cách đặt lịch, theo dõi thanh toán, đổi lịch và nhận hỗ trợ sau khi sử dụng dịch vụ.</p>
          </article>

          <article className="faq-premium-sidecard">
            <strong>Đối tác</strong>
            <p>Hiểu cách lên website, quản lý dịch vụ, lịch hẹn, nhân sự, tài nguyên và portal vận hành riêng.</p>
          </article>

          <article className="faq-premium-sidecard">
            <strong>Cần tư vấn sâu hơn?</strong>
            <p>Đi tới trang liên hệ hoặc đăng ký hợp tác để đội ngũ hỗ trợ theo mô hình thực tế của bạn.</p>
            <div className="faq-premium-sidecard__actions">
              <NavLink to="/contact" className="button primary">
                Liên hệ
              </NavLink>
              <NavLink to="/partner-program" className="button secondary">
                Đăng ký đối tác
              </NavLink>
            </div>
          </article>
        </aside>
      </section>
    </div>
  );
}
