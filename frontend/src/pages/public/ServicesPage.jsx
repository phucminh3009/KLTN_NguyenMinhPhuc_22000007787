import { Fragment, useEffect, useMemo, useState } from "react";
import { NavLink, useSearchParams } from "react-router-dom";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import EmptyState from "../../components/EmptyState";
import ServicePreviewModal from "../../components/public/ServicePreviewModal";
import { formatCurrencyRange, getServiceMedia } from "../../utils/publicMedia";

const BUDGET_OPTIONS = [
  { value: "", label: "Mọi mức giá" },
  { value: "under-300", label: "Dưới 300.000đ" },
  { value: "300-700", label: "300.000đ - 700.000đ" },
  { value: "700-plus", label: "Trên 700.000đ" },
];

const SORT_OPTIONS = [
  { value: "featured", label: "Nổi bật" },
  { value: "price-asc", label: "Giá thấp trước" },
  { value: "price-desc", label: "Giá cao trước" },
  { value: "duration-asc", label: "Thời lượng ngắn trước" },
  { value: "name-asc", label: "Tên A → Z" },
];

function averagePrice(service) {
  return (Number(service.price_min || 0) + Number(service.price_max || 0)) / 2;
}

function matchesBudget(service, budget) {
  const price = averagePrice(service);
  if (!budget) return true;
  if (budget === "under-300") return price < 300000;
  if (budget === "300-700") return price >= 300000 && price <= 700000;
  if (budget === "700-plus") return price > 700000;
  return true;
}



const CATEGORY_COPY = {
  "lam-dep": "Salon tóc, nails, spa, massage, makeup và các dịch vụ chăm sóc cá nhân.",
  "suc-khoe-wellness": "Phòng khám nhỏ, nha khoa, vật lý trị liệu, yoga, gym và wellness.",
  "giao-duc-ky-nang": "Gia sư, trung tâm ngoại ngữ, lớp kỹ năng, coaching và đào tạo 1:1.",
  "dich-vu-tai-nha": "Vệ sinh, sửa điện nước, lắp đặt, chăm sóc tại nhà và dịch vụ linh hoạt theo giờ.",
  "chup-anh-su-kien": "Studio, chụp ảnh gia đình, sản phẩm, trang trí tiệc và cưới mini.",
  "dich-vu-doanh-nghiep": "Thiết kế website, marketing, in ấn, branding, kế toán và dịch vụ cho cửa hàng nhỏ.",
  "dich-vu-tien-ich-khac": "Rửa xe, chăm sóc xe, sửa điện thoại, giặt ủi và dịch vụ tiện ích thường ngày.",
};

function normalizeCountMap(items = []) {
  return items.reduce((acc, item) => {
    const slug = item.category_slug || item.slug || "uncategorized";
    acc[slug] = (acc[slug] || 0) + 1;
    return acc;
  }, {});
}

function serviceRating(service) {
  const rating = service.featured ? 4.9 : 4.7;
  return `${rating.toFixed(1)} ★`;
}


function formatDateTag(value) {
  if (!value) return "";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit" }).format(date);
}

function sortServices(items, sortBy) {
  const next = [...items];
  if (sortBy === "price-asc") next.sort((a, b) => averagePrice(a) - averagePrice(b));
  else if (sortBy === "price-desc") next.sort((a, b) => averagePrice(b) - averagePrice(a));
  else if (sortBy === "duration-asc") next.sort((a, b) => Number(a.duration_minutes || 0) - Number(b.duration_minutes || 0));
  else if (sortBy === "name-asc") next.sort((a, b) => String(a.title || "").localeCompare(String(b.title || ""), "vi"));
  else next.sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
  return next;
}

export default function ServicesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [payload, setPayload] = useState({ services: [], categories: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const query = searchParams.get("q") || "";
  const category = searchParams.get("category") || "";
  const district = searchParams.get("district") || "";
  const bookingDate = searchParams.get("date") || "";
  const budget = searchParams.get("budget") || "";
  const sortBy = searchParams.get("sort") || "featured";
  const previewRef = searchParams.get("service") || "";

  useEffect(() => {
    setLoading(true);
    setError("");
    http
      .get("/public/services", {
        params: {
          q: query,
          category,
          city: "TP. Hồ Chí Minh",
        },
      })
      .then((response) => setPayload(response.data || { services: [], categories: [] }))
      .catch(() => setError("Không thể tải danh sách dịch vụ vào lúc này."))
      .finally(() => setLoading(false));
  }, [query, category]);

  const districts = useMemo(() => {
    return [...new Set((payload.services || []).map((item) => item.business_district).filter(Boolean))].sort((a, b) => a.localeCompare(b, "vi"));
  }, [payload.services]);

  const categoryCountMap = useMemo(() => normalizeCountMap(payload.services || []), [payload.services]);

  const categoriesWithCount = useMemo(() => {
    return (payload.categories || []).map((item) => ({
      ...item,
      count: categoryCountMap[item.slug] || 0,
      description: CATEGORY_COPY[item.slug] || "Nhóm dịch vụ được sắp xếp riêng để khách hàng tìm đúng nhu cầu nhanh hơn.",
    }));
  }, [payload.categories, categoryCountMap]);

  const filteredServices = useMemo(() => {
    const next = (payload.services || []).filter((item) => {
      const matchDistrict = !district || item.business_district === district;
      const matchBudget = matchesBudget(item, budget);
      return matchDistrict && matchBudget;
    });
    return sortServices(next, sortBy);
  }, [payload.services, district, budget, sortBy]);

  const featuredCount = useMemo(() => filteredServices.filter((item) => item.featured).length, [filteredServices]);

  const groupedServices = useMemo(() => {
    const groups = [];
    const map = new Map();
    filteredServices.forEach((service) => {
      const slug = service.category_slug || "uncategorized";
      if (!map.has(slug)) {
        const categoryMeta = categoriesWithCount.find((item) => item.slug === slug);
        map.set(slug, {
          slug,
          name: service.category_name || categoryMeta?.name || "Nhóm dịch vụ khác",
          description: categoryMeta?.description || "Các dịch vụ cùng nhóm được gom lại để khách hàng dễ so sánh.",
          items: [],
        });
      }
      map.get(slug).items.push(service);
    });
    categoriesWithCount.forEach((item) => {
      const group = map.get(item.slug);
      if (group && group.items.length) groups.push(group);
    });
    map.forEach((group, slug) => {
      if (!categoriesWithCount.some((item) => item.slug === slug) && group.items.length) groups.push(group);
    });
    return groups;
  }, [filteredServices, categoriesWithCount]);

  function updateParams(next = {}) {
    const params = new URLSearchParams(searchParams);
    Object.entries(next).forEach(([key, value]) => {
      if (value) params.set(key, value);
      else params.delete(key);
    });
    setSearchParams(params);
  }

  function buildDetailHref(service) {
    const base = `/services/${service.slug || service.id}`;
    return bookingDate ? `${base}?date=${bookingDate}` : base;
  }

  function clearFilters() {
    const next = new URLSearchParams();
    if (previewRef) next.set("service", previewRef);
    setSearchParams(next);
  }

const renderServiceCard = (service) => (
  <article key={service.id} className="pm-service-card">
    <div className="pm-service-card__media-wrap">
      <img src={getServiceMedia(service)} alt={service.title} className="pm-service-card__media" />
      <div className="pm-service-card__badges">
        <span>{service.category_name || "Dịch vụ"}</span>
        {service.featured ? <span className="is-highlight">Nổi bật</span> : null}
      </div>
    </div>

    <div className="pm-service-card__body">
      <div className="pm-service-card__topline">
        <span>{service.business_name}</span>
        <span>{serviceRating(service)}</span>
      </div>

      <div className="pm-service-card__classification">
        <strong>Thuộc nhóm:</strong>
        <span>{service.category_name || "Dịch vụ khác"}</span>
      </div>

      <h3>{service.title}</h3>
      <p>{service.summary || service.description}</p>

      <div className="pm-service-card__meta">
        <span>{service.business_district || "TP.HCM"}</span>
        <span>{service.duration_minutes || 60} phút</span>
        <span>{service.service_area || "Tại cửa hàng"}</span>
      </div>

      <div className="pm-service-card__footer">
        <div className="pm-price-block">
          <strong>{formatCurrencyRange(service.price_min, service.price_max)}</strong>
          <small>Giá hiển thị theo dịch vụ đã tạo</small>
        </div>
        <div className="pm-card-actions">
          <button
            type="button"
            className="button secondary button-compact"
            onClick={() => updateParams({ service: service.slug || service.id })}
          >
            Xem nhanh
          </button>
          <NavLink to={buildDetailHref(service)} className="button primary button-compact">
            Đặt lịch
          </NavLink>
        </div>
      </div>

      <NavLink to={buildDetailHref(service)} className="pm-text-link">
        Xem trang chi tiết dịch vụ
      </NavLink>
    </div>
  </article>
);

  if (loading) return <LoadingState />;

  return (
    <div className="pm-services-page">
      <section className="container pm-services-shell">
        <div className="pm-services-hero">
          <div className="pm-services-hero__content">
            <span className="pm-kicker">Danh sách dịch vụ · TP. Hồ Chí Minh</span>
            <h1>Khám phá dịch vụ đang hoạt động và đặt lịch trực tuyến dễ hơn.</h1>
            <p>
              Lọc theo nhu cầu, quận, mức giá và thời lượng rồi xem nhanh dịch vụ trước khi chuyển sang trang chi tiết hoặc bước đặt lịch.
            </p>
            <div className="pm-metric-row">
              <div className="pm-metric-card">
                <strong>{filteredServices.length}</strong>
                <span>Dịch vụ đang hiển thị</span>
              </div>
              <div className="pm-metric-card">
                <strong>{featuredCount}</strong>
                <span>Gói nổi bật</span>
              </div>
              <div className="pm-metric-card">
                <strong>{districts.length || 1}</strong>
                <span>Khu vực phủ dịch vụ</span>
              </div>
            </div>
          </div>
          <div className="pm-services-hero__aside">
            <div className="pm-glass-panel">
              <span className="pm-panel-tag">Gợi ý sử dụng</span>
              <h3>Tìm nhanh theo nhu cầu thực tế</h3>
              <ul>
                <li>Lọc theo nhu cầu, quận, giá và thời lượng.</li>
                <li>Xem nhanh trước khi mở chi tiết dịch vụ.</li>
                <li>So sánh nhiều dịch vụ trên cùng một trang.</li>
                <li>Đặt lịch từ trang chi tiết hoặc nút thao tác nhanh.</li>
              </ul>
            </div>
          </div>
        </div>

        <div className="pm-category-navigator">
          <div className="pm-category-navigator__head">
            <div>
              <span className="pm-kicker">Phân loại rõ theo nhóm dịch vụ</span>
              <h2>Tìm đúng nhóm trước, rồi mới lọc sâu theo quận, giá và thời lượng.</h2>
            </div>
            <p>
              Mỗi nhóm đều có số lượng dịch vụ rõ ràng để người dùng biết mình đang tìm đúng loại dịch vụ cần đặt.
            </p>
          </div>

          <div className="pm-category-pills">
            <button
              type="button"
              className={`pm-category-pill${!category ? " is-active" : ""}`}
              onClick={() => updateParams({ category: "" })}
            >
              <strong>Tất cả dịch vụ</strong>
              <span>{payload.services?.length || 0} mục</span>
            </button>
            {categoriesWithCount.map((item) => (
              <button
                key={item.slug}
                type="button"
                className={`pm-category-pill${category === item.slug ? " is-active" : ""}`}
                onClick={() => updateParams({ category: item.slug })}
              >
                <strong>{item.name}</strong>
                <span>{item.count} dịch vụ</span>
              </button>
            ))}
          </div>

          {!category ? (
            <div className="pm-category-preview-grid">
              {categoriesWithCount.filter((item) => item.count > 0).map((item) => (
                <button
                  key={item.slug}
                  type="button"
                  className="pm-category-preview-card"
                  onClick={() => updateParams({ category: item.slug })}
                >
                  <div className="pm-category-preview-card__topline">
                    <strong>{item.name}</strong>
                    <span>{item.count}</span>
                  </div>
                  <p>{item.description}</p>
                  <small>Bấm để chỉ xem nhóm này</small>
                </button>
              ))}
            </div>
          ) : (
            <div className="pm-category-active-note">
              <strong>{categoriesWithCount.find((item) => item.slug === category)?.name || "Nhóm đã chọn"}</strong>
              <p>{categoriesWithCount.find((item) => item.slug === category)?.description}</p>
            </div>
          )}
        </div>

        <div className="pm-services-filterbar">
          <div className="pm-filter-grid">
            <label className="pm-filter-field pm-filter-field--wide">
              <span>Tìm kiếm</span>
              <input
                value={query}
                onChange={(event) => updateParams({ q: event.target.value })}
                placeholder="Tên dịch vụ, tên cửa hàng hoặc nhu cầu bạn đang tìm"
              />
            </label>

            <label className="pm-filter-field">
              <span>Danh mục</span>
              <select value={category} onChange={(event) => updateParams({ category: event.target.value })}>
                <option value="">Tất cả danh mục</option>
                {(payload.categories || []).map((item) => (
                  <option key={item.id} value={item.slug}>{item.name}</option>
                ))}
              </select>
            </label>

            <label className="pm-filter-field">
              <span>Quận / khu vực</span>
              <select value={district} onChange={(event) => updateParams({ district: event.target.value })}>
                <option value="">Toàn TP.HCM</option>
                {districts.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            </label>

            <label className="pm-filter-field">
              <span>Ngày muốn đặt</span>
              <input
                type="date"
                min={new Date().toISOString().split("T")[0]}
                value={bookingDate}
                onChange={(event) => updateParams({ date: event.target.value })}
              />
            </label>

            <label className="pm-filter-field">
              <span>Mức giá</span>
              <select value={budget} onChange={(event) => updateParams({ budget: event.target.value })}>
                {BUDGET_OPTIONS.map((item) => (
                  <option key={item.value || "all"} value={item.value}>{item.label}</option>
                ))}
              </select>
            </label>

            <label className="pm-filter-field">
              <span>Sắp xếp</span>
              <select value={sortBy} onChange={(event) => updateParams({ sort: event.target.value })}>
                {SORT_OPTIONS.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="pm-filter-actions">
            <div className="pm-filter-chips">
              <span>{filteredServices.length} kết quả</span>
              <span>TP. Hồ Chí Minh</span>
              {bookingDate ? <span>Ngày ưu tiên {formatDateTag(bookingDate)}</span> : null}
              <span>Xem nhanh popup</span>
              <span>Đặt lịch 3 bước</span>
            </div>
            <button type="button" className="button secondary" onClick={clearFilters}>Xóa lọc</button>
          </div>
        </div>
      </section>

      <section className="container pm-services-results">
        {error ? <div className="inline-message error">{error}</div> : null}

        {!filteredServices.length ? (
          <div className="pm-empty-wrap">
            <EmptyState
              title="Chưa có dịch vụ phù hợp"
              description="Bạn thử đổi từ khóa, khu vực hoặc mức giá để xem thêm lựa chọn khác."
            />
          </div>
        ) : category ? (
          <div className="pm-service-grid">
            {filteredServices.map((service) => renderServiceCard(service))}
          </div>
        ) : (
          <div className="pm-service-group-list">
            {groupedServices.map((group) => (
              <Fragment key={group.slug}>
                <section className="pm-service-group-section">
                  <div className="pm-service-group-section__head">
                    <div>
                      <span className="pm-kicker">Nhóm dịch vụ</span>
                      <h2>{group.name}</h2>
                    </div>
                    <div className="pm-service-group-section__meta">
                      <span>{group.items.length} dịch vụ</span>
                      <button type="button" className="pm-inline-link" onClick={() => updateParams({ category: group.slug })}>
                        Chỉ xem nhóm này
                      </button>
                    </div>
                  </div>
                  <p className="pm-service-group-section__desc">{group.description}</p>
                  <div className="pm-service-grid">
                    {group.items.map((service) => renderServiceCard(service))}
                  </div>
                </section>
              </Fragment>
            ))}
          </div>
        )}
      </section>

      <ServicePreviewModal
        open={Boolean(previewRef)}
        onClose={() => updateParams({ service: "" })}
        serviceRef={previewRef}
        initialBookingDate={bookingDate}
      />
    </div>
  );
}
