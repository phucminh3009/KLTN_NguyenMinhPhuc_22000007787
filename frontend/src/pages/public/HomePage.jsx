import { useEffect, useMemo, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import { formatCurrencyRange, getBusinessMedia, getCategoryMedia, getServiceMedia } from "../../utils/publicMedia";

const FALLBACK = {
  categories: [],
  featuredServices: [],
  latestServices: [],
  featuredBusinesses: [],
  latestBusinesses: [],
  latestPosts: [],
  faqs: [],
  stats: { serviceCount: 0, businessCount: 0, bookingCount: 0, resourceCount: 0 },
};

const categoryIcons = {
  "Làm đẹp": "✦",
  "Sức khỏe & wellness": "✚",
  "Giáo dục & kỹ năng": "✎",
  "Dịch vụ tại nhà": "⌂",
  "Chụp ảnh & sự kiện": "◉",
  "Dịch vụ doanh nghiệp": "▣",
  "Dịch vụ tiện ích khác": "⚙",
};

const featurePoints = [
  "Tìm dịch vụ theo nhu cầu, quận và ngày muốn đặt",
  "So sánh nhanh giữa các cửa hàng đang hoạt động",
  "Xem giá, thời lượng và lịch trống ngay trên website",
  "Đặt lịch trực tuyến và theo dõi lại trong tài khoản của bạn",
];

const bookingFlow = [
  {
    step: "01",
    title: "Tìm đúng dịch vụ",
    text: "Bắt đầu từ nhóm ngành, nhập nhu cầu cần tìm rồi lọc thêm theo quận hoặc ngày muốn đặt.",
  },
  {
    step: "02",
    title: "Xem chi tiết trước khi chốt",
    text: "Từ card dịch vụ bạn có thể xem nhanh giá, thời lượng, hình ảnh và chuyển sang trang chi tiết khi cần thêm thông tin.",
  },
  {
    step: "03",
    title: "Gửi lịch hẹn ngay",
    text: "Chọn khung giờ phù hợp, điền thông tin cần thiết và gửi yêu cầu đặt lịch trực tuyến chỉ trong vài bước ngắn.",
  },
];

const valueProps = [
  {
    title: "Thông tin dễ xem",
    text: "Giá tham khảo, thời lượng, cửa hàng và khu vực phục vụ được đặt ở vị trí dễ nhìn để khách quyết định nhanh hơn.",
  },
  {
    title: "Đặt lịch gọn",
    text: "Luồng đặt lịch được rút ngắn để người dùng tập trung vào dịch vụ, khung giờ và xác nhận cuối cùng.",
  },
  {
    title: "Theo dõi lại thuận tiện",
    text: "Sau khi đặt, khách có thể xem lại lịch hẹn, thanh toán và trạng thái xử lý ngay trong tài khoản của mình.",
  },
];

function formatDistrict(value) {
  return value || "Trung tâm TP.HCM";
}

function formatCity(value) {
  return value || "TP. Hồ Chí Minh";
}

export default function HomePage() {
  const navigate = useNavigate();
  const [data, setData] = useState(FALLBACK);
  const [serviceDirectory, setServiceDirectory] = useState({ services: [], categories: [] });
  const [loading, setLoading] = useState(true);
  const [serviceQuery, setServiceQuery] = useState("");
  const [district, setDistrict] = useState("");
  const [bookingDate, setBookingDate] = useState("");

  useEffect(() => {
    Promise.all([
      http.get("/public/home").catch(() => ({ data: FALLBACK })),
      http.get("/public/services", { params: { city: "TP. Hồ Chí Minh" } }).catch(() => ({ data: { services: [], categories: [] } })),
    ])
      .then(([homeResponse, serviceResponse]) => {
        setData(homeResponse.data || FALLBACK);
        setServiceDirectory(serviceResponse.data || { services: [], categories: [] });
      })
      .finally(() => setLoading(false));
  }, []);

  const categories = useMemo(() => (data.categories || []).slice(0, 7), [data.categories]);
  const featuredServices = useMemo(() => {
    const featured = data.featuredServices || [];
    const latest = data.latestServices || [];
    const merged = [...featured];
    latest.forEach((item) => {
      if (!merged.some((entry) => entry.id === item.id)) merged.push(item);
    });
    return merged.slice(0, 6);
  }, [data.featuredServices, data.latestServices]);
  const featuredBusinesses = useMemo(() => {
    const featured = data.featuredBusinesses || [];
    const latest = data.latestBusinesses || [];
    const merged = [...featured];
    latest.forEach((item) => {
      if (!merged.some((entry) => entry.id === item.id)) merged.push(item);
    });
    return merged.slice(0, 4);
  }, [data.featuredBusinesses, data.latestBusinesses]);
  const latestPosts = useMemo(() => (data.latestPosts || []).slice(0, 3), [data.latestPosts]);
  const faqs = useMemo(() => (data.faqs || []).slice(0, 3), [data.faqs]);

  const districts = useMemo(() => {
    const items = serviceDirectory.services || [];
    return [...new Set(items.map((item) => item.business_district).filter(Boolean))].sort((a, b) => a.localeCompare(b, "vi"));
  }, [serviceDirectory.services]);

  const categoryHighlights = useMemo(
    () => categories.map((item, index) => ({ ...item, stat: `${Math.max((featuredServices[index]?.duration_minutes || 45), 30)} phút+` })),
    [categories, featuredServices],
  );

  const quickActions = useMemo(
    () => featuredServices.slice(0, 3).map((item) => ({
      ...item,
      label: item.business_name || formatDistrict(item.business_district),
    })),
    [featuredServices],
  );

  function handleHeroSubmit(event) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (serviceQuery.trim()) params.set("q", serviceQuery.trim());
    if (district) params.set("district", district);
    if (bookingDate) params.set("date", bookingDate);
    navigate(`/services${params.toString() ? `?${params.toString()}` : ""}`);
  }

  if (loading) return <LoadingState />;

  return (
    <div className="market-page pm-home-v2">
      <section className="container pm-home-hero">
        <div className="pm-home-hero__backdrop" />
        <div className="pm-home-hero__content">
          <div className="pm-home-hero__main">
            <div className="pm-home-badge">Dịch vụ trực tuyến tại TP. Hồ Chí Minh</div>
            <h1>
              Tìm dịch vụ phù hợp
              <span> và đặt lịch trực tuyến nhanh hơn</span>
            </h1>
            <p>
              Khám phá dịch vụ theo nhu cầu, lọc theo quận, xem nhanh giá và thời lượng rồi gửi lịch hẹn trực tuyến
              ngay trên website.
            </p>

            <form className="pm-home-search" onSubmit={handleHeroSubmit}>
              <div className="pm-home-search__field pm-home-search__field--wide">
                <span>Dịch vụ cần tìm</span>
                <input
                  value={serviceQuery}
                  onChange={(event) => setServiceQuery(event.target.value)}
                  placeholder="Ví dụ: salon tóc, gia sư, sửa điện nước, thiết kế website..."
                />
              </div>
              <div className="pm-home-search__field">
                <span>Quận / khu vực</span>
                <select value={district} onChange={(event) => setDistrict(event.target.value)}>
                  <option value="">Tất cả quận / khu vực</option>
                  {districts.map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </div>
              <div className="pm-home-search__field">
                <span>Ngày muốn đặt</span>
                <input
                  type="date"
                  value={bookingDate}
                  min={new Date().toISOString().split("T")[0]}
                  onChange={(event) => setBookingDate(event.target.value)}
                />
              </div>
              <button type="submit" className="button primary">Tìm dịch vụ</button>
            </form>

            <div className="pm-home-trustbar">
              <div>
                <strong>{data.stats.serviceCount || 0}+</strong>
                <span>Dịch vụ đang mở lịch</span>
              </div>
              <div>
                <strong>{data.stats.businessCount || 0}</strong>
                <span>Đối tác đang hoạt động</span>
              </div>
              <div>
                <strong>{data.stats.bookingCount || 0}</strong>
                <span>Lượt booking đã ghi nhận</span>
              </div>
              <div>
                <strong>7</strong>
                <span>Nhóm dịch vụ chính</span>
              </div>
            </div>
          </div>

          <aside className="pm-home-hero__side">
            <div className="pm-home-sidecard pm-home-sidecard--spotlight">
              <div className="pm-home-sidecard__top">
                <span className="pm-home-sidecard__eyebrow">Lý do khách chọn</span>
                <strong>Một nơi để tìm, so sánh và đặt nhiều loại dịch vụ tại TP.HCM</strong>
              </div>
              <div className="pm-home-tagcloud">
                {categories.map((item) => (
                  <span key={item.id}>{item.name}</span>
                ))}
              </div>
              <ul className="pm-home-sidecard__list">
                {featurePoints.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>

            {featuredBusinesses[0] ? (
              <div className="pm-home-sidecard pm-home-sidecard--partner">
                <img src={getBusinessMedia(featuredBusinesses[0])} alt={featuredBusinesses[0].name} />
                <div>
                  <span className="pm-home-sidecard__eyebrow">Đối tác tiêu biểu</span>
                  <strong>{featuredBusinesses[0].name}</strong>
                  <p>
                    {featuredBusinesses[0].category} · {formatDistrict(featuredBusinesses[0].district)} · {formatCity(featuredBusinesses[0].city)}
                  </p>
                </div>
              </div>
            ) : null}
          </aside>
        </div>
      </section>

      <section className="container pm-home-section">
        <div className="pm-home-sectionhead">
          <div>
            <span className="pm-home-sectionhead__eyebrow">Danh mục dịch vụ</span>
            <h2>Bắt đầu từ nhóm dịch vụ bạn đang cần</h2>
            <p>Chọn đúng nhóm trước để xem các cửa hàng đang mở lịch và đi tiếp nhanh hơn đến bước đặt hẹn.</p>
          </div>
          <NavLink to="/services" className="button secondary button-compact">Xem toàn bộ dịch vụ</NavLink>
        </div>

        <div className="pm-home-category-grid">
          {categoryHighlights.map((item) => (
            <NavLink key={item.id} to={`/services?category=${item.slug}`} className="pm-home-category-card">
              <div className="pm-home-category-card__media" style={{ backgroundImage: `url(${getCategoryMedia(item.name)})` }} />
              <div className="pm-home-category-card__overlay" />
              <div className="pm-home-category-card__content">
                <div className="pm-home-category-card__icon">{categoryIcons[item.name] || "•"}</div>
                <strong>{item.name}</strong>
                <p>{item.description || "Khám phá các dịch vụ nổi bật trong nhóm này tại TP. Hồ Chí Minh."}</p>
                <span>{item.stat}</span>
              </div>
            </NavLink>
          ))}
        </div>
      </section>


      <section className="container pm-home-section">
        <div className="pm-home-sectionhead">
          <div>
            <span className="pm-home-sectionhead__eyebrow">Quy trình đặt lịch</span>
            <h2>Đi từ tìm dịch vụ đến gửi lịch hẹn chỉ trong 3 bước</h2>
            <p>Mỗi bước đều ngắn gọn để người dùng mới vẫn có thể đặt lịch mà không bị rối.</p>
          </div>
        </div>

        <div className="pm-home-process-grid">
          {bookingFlow.map((item) => (
            <article key={item.step} className="pm-home-process-card">
              <span>{item.step}</span>
              <strong>{item.title}</strong>
              <p>{item.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="container pm-home-section">
        <div className="pm-home-splitband">
          {valueProps.map((item) => (
            <article key={item.title} className="pm-home-splitband__card">
              <strong>{item.title}</strong>
              <p>{item.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="container pm-home-section">
        <div className="pm-home-sectionhead">
          <div>
            <span className="pm-home-sectionhead__eyebrow">Dịch vụ nổi bật</span>
            <h2>Dễ xem nhanh, dễ so sánh và dễ đặt lịch</h2>
            <p>Các dịch vụ đang hoạt động được hiển thị rõ giá tham khảo, thời lượng và cửa hàng cung cấp.</p>
          </div>
        </div>

        <div className="pm-home-service-grid">
          {featuredServices.map((service) => (
            <article key={service.id} className="pm-home-service-card">
              <div className="pm-home-service-card__media-wrap">
                <img src={getServiceMedia(service)} alt={service.title} className="pm-home-service-card__media" />
                <span className="pm-home-service-card__badge">{service.category_name}</span>
              </div>
              <div className="pm-home-service-card__body">
                <div className="pm-home-service-card__topline">
                  <span>{service.business_name || "Đối tác dịch vụ"}</span>
                  <span>{formatDistrict(service.business_district)}</span>
                </div>
                <h3>{service.title}</h3>
                <p>{service.summary || service.description}</p>
                <div className="pm-home-service-card__meta">
                  <strong>{formatCurrencyRange(service.price_min, service.price_max)}</strong>
                  <span>{service.duration_minutes || 60} phút</span>
                </div>
                <div className="pm-home-card-actions">
                  <NavLink to={`/services?service=${service.slug || service.id}`} className="button secondary button-compact">Xem nhanh</NavLink>
                  <NavLink to={`/services/${service.slug || service.id}`} className="button primary button-compact">Đặt lịch</NavLink>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="container pm-home-section">
        <div className="pm-home-dualgrid">
          <div className="pm-home-panel">
            <div className="pm-home-sectionhead pm-home-sectionhead--tight">
              <div>
                <span className="pm-home-sectionhead__eyebrow">Cửa hàng đang hoạt động</span>
                <h2>Khám phá các đối tác đang mở lịch trên hệ thống</h2>
              </div>
            </div>
            <div className="pm-home-business-stack">
              {featuredBusinesses.map((business) => (
                <article key={business.id} className="pm-home-business-card">
                  <img src={getBusinessMedia(business)} alt={business.name} />
                  <div>
                    <span className="pm-home-business-card__tag">{business.category}</span>
                    <h3>{business.name}</h3>
                    <p>{business.short_description || "Đối tác đang hoạt động trên nền tảng và có thể nhận lịch trực tuyến."}</p>
                    <div className="pm-home-business-card__meta">
                      <span>{formatDistrict(business.district)}</span>
                      <span>{business.service_count || 0} dịch vụ</span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>

          <div className="pm-home-panel pm-home-panel--accent">
            <div className="pm-home-sectionhead pm-home-sectionhead--tight pm-home-sectionhead--light">
              <div>
                <span className="pm-home-sectionhead__eyebrow">Đặt lịch nhanh</span>
                <h2>Một vài gợi ý đang được quan tâm</h2>
              </div>
            </div>
            <div className="pm-home-quicklist">
              {quickActions.map((item) => (
                <article key={item.id} className="pm-home-quicklist__item">
                  <div>
                    <strong>{item.title}</strong>
                    <p>{item.label} · {formatDistrict(item.business_district)}</p>
                  </div>
                  <NavLink to={`/services/${item.slug || item.id}`} className="button secondary button-compact">Đặt ngay</NavLink>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      {(latestPosts.length > 0 || faqs.length > 0) ? (
        <section className="container pm-home-section">
          <div className="pm-home-dualgrid">
            <div className="pm-home-panel">
              <div className="pm-home-sectionhead pm-home-sectionhead--tight">
                <div>
                  <span className="pm-home-sectionhead__eyebrow">Cẩm nang & nội dung mới</span>
                  <h2>Bài viết mới dành cho khách hàng và cửa hàng dịch vụ</h2>
                </div>
              </div>
              <div className="pm-home-article-list">
                {latestPosts.map((post) => (
                  <article key={post.id} className="pm-home-article-item">
                    <strong>{post.title}</strong>
                    <p>{post.summary || "Cập nhật mới dành cho khách hàng và đối tác trên nền tảng."}</p>
                  </article>
                ))}
              </div>
            </div>

            <div className="pm-home-panel">
              <div className="pm-home-sectionhead pm-home-sectionhead--tight">
                <div>
                  <span className="pm-home-sectionhead__eyebrow">FAQ nhanh</span>
                  <h2>Thông tin ngắn để giảm phân vân trước khi đặt lịch</h2>
                </div>
              </div>
              <div className="pm-home-faq-list">
                {faqs.map((item) => (
                  <article key={item.id} className="pm-home-faq-item">
                    <strong>{item.question}</strong>
                    <p>{item.answer}</p>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      <section className="container pm-home-section">
        <div className="pm-home-cta">
          <div>
            <span className="pm-home-cta__eyebrow">Bắt đầu ngay</span>
            <h2>Sẵn sàng tìm dịch vụ phù hợp và đặt lịch trực tuyến?</h2>
            <p>
              Xem danh sách dịch vụ đang hoạt động hoặc gửi thông tin để cửa hàng đưa mô hình của bạn lên hệ thống.
            </p>
          </div>
          <div className="pm-home-card-actions pm-home-card-actions--stack-mobile">
            <NavLink to="/services" className="button primary">Khám phá dịch vụ</NavLink>
            <NavLink to="/partner-program" className="button secondary">Trở thành đối tác</NavLink>
          </div>
        </div>
      </section>
    </div>
  );
}
