import { useEffect, useMemo, useState } from "react";
import { NavLink } from "react-router-dom";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";

function formatCount(value) {
  return new Intl.NumberFormat("vi-VN").format(Number(value || 0));
}

function formatCurrency(value) {
  return `${new Intl.NumberFormat("vi-VN").format(Number(value || 0))} đ`;
}

function formatDate(value) {
  if (!value) return "Chưa có lần hẹn gần đây";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function getCustomerTone(item) {
  if (Number(item.lifetime_value || 0) >= 1000000) return "vip";
  if (Number(item.total_bookings || 0) >= 3) return "repeat";
  if (Number(item.average_rating || 0) > 0 && Number(item.average_rating || 0) < 4) return "care";
  return "default";
}

function getCustomerLabel(item) {
  const tone = getCustomerTone(item);
  if (tone === "vip") return "Khách giá trị cao";
  if (tone === "repeat") return "Khách quay lại";
  if (tone === "care") return "Cần chăm sóc lại";
  return "Khách mới";
}

const FALLBACK_PAYLOAD = {
  business: {
    name: "Lumiere Studio Saigon",
    city: "TP. Hồ Chí Minh",
    district: "Quận 3",
    category: "Chụp ảnh & sự kiện",
  },
  summary: {
    total_customers: 28,
    repeat_customers: 11,
    vip_customers: 7,
    avg_rating: 4.8,
  },
  items: [
    {
      id: 101,
      name: "Nguyễn Gia Hân",
      phone: "0901 226 888",
      email: "giahannn@gmail.com",
      total_bookings: 4,
      last_booking_date: "2026-04-05",
      lifetime_value: 5400000,
      average_rating: 5,
    },
    {
      id: 102,
      name: "Trần Minh Phúc",
      phone: "0905 112 345",
      email: "minhphuc88@gmail.com",
      total_bookings: 2,
      last_booking_date: "2026-04-03",
      lifetime_value: 1650000,
      average_rating: 4.5,
    },
    {
      id: 103,
      name: "Lê Khánh Linh",
      phone: "0932 555 120",
      email: "khanhlinh.photo@gmail.com",
      total_bookings: 1,
      last_booking_date: "2026-03-28",
      lifetime_value: 890000,
      average_rating: 5,
    },
    {
      id: 104,
      name: "Phạm Tuấn Duy",
      phone: "0978 003 421",
      email: "duypham.work@gmail.com",
      total_bookings: 3,
      last_booking_date: "2026-04-02",
      lifetime_value: 2480000,
      average_rating: 4,
    },
    {
      id: 105,
      name: "Ngô Yến Nhi",
      phone: "0983 222 890",
      email: "yennhi.contact@gmail.com",
      total_bookings: 1,
      last_booking_date: "2026-03-21",
      lifetime_value: 780000,
      average_rating: 3.5,
    },
  ],
};

function SummaryCard({ label, value, hint, tone = "default" }) {
  return (
    <article className={`provider-customers-card provider-customers-summary ${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{hint}</small>
    </article>
  );
}

export default function ProviderCustomersPage() {
  const [data, setData] = useState(null);
  const [sourceMode, setSourceMode] = useState("api");
  const [search, setSearch] = useState("");
  const [segment, setSegment] = useState("all");
  const [sortBy, setSortBy] = useState("bookings");
  const [selectedId, setSelectedId] = useState(null);

  useEffect(() => {
    async function load() {
      try {
        const response = await Promise.race([
          http.get("/provider/customers"),
          new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 2500)),
        ]);
        const payload = response.data || FALLBACK_PAYLOAD;
        setData(payload);
        setSelectedId(payload?.items?.[0]?.id || null);
        setSourceMode("api");
      } catch (error) {
        setData(FALLBACK_PAYLOAD);
        setSelectedId(FALLBACK_PAYLOAD.items[0]?.id || null);
        setSourceMode("fallback");
      }
    }

    load();
  }, []);

  const business = data?.business || {};
  const items = data?.items || [];
  const summary = data?.summary || {};

  const summaryCards = useMemo(() => {
    const repeatRate = summary.total_customers
      ? `${Math.round((Number(summary.repeat_customers || 0) / Number(summary.total_customers || 1)) * 100)}% quay lại`
      : "Chưa có dữ liệu khách hàng";

    return [
      {
        label: "Tổng khách hàng",
        value: formatCount(summary.total_customers),
        hint: "Khách đã từng phát sinh lịch hẹn",
      },
      {
        label: "Khách quay lại",
        value: formatCount(summary.repeat_customers),
        hint: repeatRate,
        tone: "success",
      },
      {
        label: "Khách giá trị cao",
        value: formatCount(summary.vip_customers),
        hint: "LTV từ 1.000.000 đ",
        tone: "brand",
      },
      {
        label: "Điểm đánh giá",
        value: Number(summary.avg_rating || 0).toFixed(1),
        hint: "Mức hài lòng trung bình",
        tone: "warning",
      },
    ];
  }, [summary]);

  const filteredCustomers = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    let next = [...items];

    if (keyword) {
      next = next.filter((item) =>
        [item.name, item.phone, item.email]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(keyword)
      );
    }

    if (segment === "repeat") {
      next = next.filter((item) => Number(item.total_bookings || 0) >= 2);
    } else if (segment === "vip") {
      next = next.filter((item) => Number(item.lifetime_value || 0) >= 1000000);
    } else if (segment === "care") {
      next = next.filter((item) => Number(item.average_rating || 0) > 0 && Number(item.average_rating || 0) < 4);
    } else if (segment === "new") {
      next = next.filter((item) => Number(item.total_bookings || 0) <= 1);
    }

    next.sort((a, b) => {
      if (sortBy === "value") return Number(b.lifetime_value || 0) - Number(a.lifetime_value || 0);
      if (sortBy === "recent") return String(b.last_booking_date || "").localeCompare(String(a.last_booking_date || ""));
      if (sortBy === "rating") return Number(b.average_rating || 0) - Number(a.average_rating || 0);
      return Number(b.total_bookings || 0) - Number(a.total_bookings || 0);
    });

    return next;
  }, [items, search, segment, sortBy]);

  useEffect(() => {
    if (!filteredCustomers.length) {
      setSelectedId(null);
      return;
    }
    if (!filteredCustomers.some((item) => item.id === selectedId)) {
      setSelectedId(filteredCustomers[0].id);
    }
  }, [filteredCustomers, selectedId]);

  const selectedCustomer = useMemo(
    () => filteredCustomers.find((item) => item.id === selectedId) || filteredCustomers[0] || null,
    [filteredCustomers, selectedId]
  );

  const focusItems = useMemo(() => {
    const needCare = items.filter((item) => Number(item.average_rating || 0) > 0 && Number(item.average_rating || 0) < 4).length;
    const oneTime = items.filter((item) => Number(item.total_bookings || 0) <= 1).length;
    return [
      {
        label: "Cần gọi lại",
        value: formatCount(needCare),
        hint: "Khách đánh giá thấp hoặc cần xem lại trải nghiệm",
      },
      {
        label: "Khách một lần",
        value: formatCount(oneTime),
        hint: "Có thể tạo ưu đãi để kéo quay lại",
      },
      {
        label: "Nhóm trọng tâm",
        value: selectedCustomer ? getCustomerLabel(selectedCustomer) : "Chưa chọn",
        hint: selectedCustomer ? `${selectedCustomer.name} đang được mở chi tiết` : "Chọn khách để xem kỹ hơn",
      },
    ];
  }, [items, selectedCustomer]);

  if (!data) return <LoadingState />;

  return (
    <div className="stack-list provider-customers-page">
      <section className="provider-customers-card provider-customers-hero">
        <div className="provider-customers-hero-copy">
          <span className="provider-customers-eyebrow">CRM gọn cho đối tác</span>
          <h2>Khách hàng được gom gọn để nhìn đúng người cần giữ chân, chăm lại và tăng giá trị lâu dài.</h2>
          <p>
            Màn hình này ưu tiên những gì đối tác cần nhất: biết khách nào quay lại, khách nào có giá trị cao,
            khách nào cần chăm sóc thêm và xem lại lần hẹn gần nhất mà không bị dàn trải quá nhiều khối lớn.
          </p>
          <div className="provider-customers-chip-row">
            <span className="provider-customers-chip">{business.city || "TP. Hồ Chí Minh"}</span>
            <span className="provider-customers-chip">{business.category || "Marketplace dịch vụ"}</span>
            <span className="provider-customers-chip">{formatCount(items.length)} hồ sơ khách</span>
            {sourceMode === "fallback" ? <span className="provider-customers-chip soft">Đang hiển thị dữ liệu mẫu</span> : null}
          </div>
          <div className="provider-customers-actions">
            <NavLink to="/provider/bookings" className="button small primary">
              Xem lịch hẹn
            </NavLink>
            <NavLink to="/provider/promotions" className="button small secondary">
              Tạo ưu đãi kéo quay lại
            </NavLink>
          </div>
        </div>

        <aside className="provider-customers-command">
          <span className="provider-customers-eyebrow soft">Tóm tắt cửa hàng</span>
          <div className="provider-customers-command-head">
            <strong>{business.name || "Cửa hàng của bạn"}</strong>
            <small>{business.district ? `${business.district}, ` : ""}{business.city || "TP. Hồ Chí Minh"}</small>
          </div>
          <div className="provider-customers-command-grid">
            <div>
              <span>Khách quay lại</span>
              <strong>{formatCount(summary.repeat_customers)}</strong>
            </div>
            <div>
              <span>Khách VIP</span>
              <strong>{formatCount(summary.vip_customers)}</strong>
            </div>
            <div>
              <span>Đánh giá TB</span>
              <strong>{Number(summary.avg_rating || 0).toFixed(1)}</strong>
            </div>
            <div>
              <span>Cần chăm lại</span>
              <strong>{formatCount(items.filter((item) => Number(item.average_rating || 0) > 0 && Number(item.average_rating || 0) < 4).length)}</strong>
            </div>
          </div>
          <div className="provider-customers-command-note">
            CRM của đối tác nên nhẹ, rõ và tập trung vào quyết định vận hành: giữ chân ai, ưu đãi cho ai, và cần gọi lại ai trước.
          </div>
        </aside>
      </section>

      <section className="provider-customers-summary-grid">
        {summaryCards.map((item) => (
          <SummaryCard key={item.label} {...item} />
        ))}
      </section>

      <section className="provider-customers-focus-grid">
        {focusItems.map((item) => (
          <article key={item.label} className="provider-customers-card provider-customers-focus-card">
            <span>{item.label}</span>
            <strong>{item.value}</strong>
            <small>{item.hint}</small>
          </article>
        ))}
      </section>

      <section className="provider-customers-main-grid">
        <div className="provider-customers-card provider-customers-list-card">
          <div className="provider-customers-section-head">
            <div>
              <span className="provider-customers-eyebrow soft">Danh sách khách</span>
              <h3>Bảng khách hàng gọn, dễ quét và đủ thông tin để chăm sóc tiếp</h3>
            </div>
          </div>

          <div className="provider-customers-toolbar">
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Tìm theo tên, số điện thoại hoặc email"
            />
            <select value={segment} onChange={(event) => setSegment(event.target.value)}>
              <option value="all">Tất cả nhóm</option>
              <option value="repeat">Khách quay lại</option>
              <option value="vip">Khách giá trị cao</option>
              <option value="care">Cần chăm sóc lại</option>
              <option value="new">Khách mới</option>
            </select>
            <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
              <option value="bookings">Sắp theo booking</option>
              <option value="value">Sắp theo LTV</option>
              <option value="recent">Sắp theo lần gần nhất</option>
              <option value="rating">Sắp theo đánh giá</option>
            </select>
          </div>

          <div className="provider-customers-list-meta">
            <span>{formatCount(filteredCustomers.length)} khách phù hợp</span>
            <span>Chọn một hồ sơ để xem chi tiết ở panel bên phải</span>
          </div>

          <div className="provider-customers-list">
            {filteredCustomers.length ? (
              filteredCustomers.map((item) => {
                const tone = getCustomerTone(item);
                const isActive = item.id === selectedCustomer?.id;
                return (
                  <button
                    type="button"
                    key={item.id}
                    className={`provider-customers-row ${isActive ? "active" : ""}`}
                    onClick={() => setSelectedId(item.id)}
                  >
                    <div className="provider-customers-row-main">
                      <div>
                        <strong>{item.name || "Khách chưa đặt tên"}</strong>
                        <p>{item.phone || "Chưa có số điện thoại"} · {item.email || "Chưa có email"}</p>
                      </div>
                      <span className={`provider-customers-badge ${tone}`}>{getCustomerLabel(item)}</span>
                    </div>
                    <div className="provider-customers-row-stats">
                      <span>{formatCount(item.total_bookings)} booking</span>
                      <span>{formatCurrency(item.lifetime_value)}</span>
                      <span>{Number(item.average_rating || 0).toFixed(1)} ★</span>
                      <span>{formatDate(item.last_booking_date)}</span>
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="provider-customers-empty">
                <strong>Chưa có khách phù hợp với bộ lọc hiện tại</strong>
                <p>Thử đổi từ khóa, nhóm khách hoặc cách sắp xếp để xem thêm dữ liệu.</p>
              </div>
            )}
          </div>
        </div>

        <aside className="provider-customers-card provider-customers-detail-card">
          <div className="provider-customers-section-head">
            <div>
              <span className="provider-customers-eyebrow soft">Chi tiết khách</span>
              <h3>{selectedCustomer?.name || "Chưa chọn khách hàng"}</h3>
            </div>
          </div>

          {selectedCustomer ? (
            <>
              <div className="provider-customers-detail-top">
                <span className={`provider-customers-badge ${getCustomerTone(selectedCustomer)}`}>{getCustomerLabel(selectedCustomer)}</span>
                <small>Lần gần nhất: {formatDate(selectedCustomer.last_booking_date)}</small>
              </div>

              <div className="provider-customers-detail-grid">
                <div>
                  <span>Điện thoại</span>
                  <strong>{selectedCustomer.phone || "Chưa cập nhật"}</strong>
                </div>
                <div>
                  <span>Email</span>
                  <strong>{selectedCustomer.email || "Chưa cập nhật"}</strong>
                </div>
                <div>
                  <span>Số booking</span>
                  <strong>{formatCount(selectedCustomer.total_bookings)}</strong>
                </div>
                <div>
                  <span>Giá trị vòng đời</span>
                  <strong>{formatCurrency(selectedCustomer.lifetime_value)}</strong>
                </div>
                <div>
                  <span>Đánh giá TB</span>
                  <strong>{Number(selectedCustomer.average_rating || 0).toFixed(1)} / 5</strong>
                </div>
                <div>
                  <span>Trạng thái gợi ý</span>
                  <strong>{getCustomerLabel(selectedCustomer)}</strong>
                </div>
              </div>

              <div className="provider-customers-insight-box">
                <strong>Gợi ý chăm sóc</strong>
                <ul>
                  {Number(selectedCustomer.total_bookings || 0) <= 1 ? <li>Nên gửi ưu đãi quay lại hoặc lịch nhắc chăm sóc sau dịch vụ.</li> : null}
                  {Number(selectedCustomer.lifetime_value || 0) >= 1000000 ? <li>Có thể ưu tiên quyền lợi thành viên, khung giờ đẹp hoặc quà nhỏ để giữ chân.</li> : null}
                  {Number(selectedCustomer.average_rating || 0) > 0 && Number(selectedCustomer.average_rating || 0) < 4 ? <li>Nên gọi lại xác nhận trải nghiệm và ghi nhận góp ý trước lần đặt tiếp theo.</li> : null}
                  {Number(selectedCustomer.total_bookings || 0) >= 2 && Number(selectedCustomer.average_rating || 0) >= 4 ? <li>Đây là nhóm khách có khả năng quay lại tốt, nên gắn với gói combo hoặc nhắc lịch định kỳ.</li> : null}
                  {!Number(selectedCustomer.total_bookings || 0) ? <li>Chưa đủ dữ liệu hành vi. Hãy theo dõi thêm sau lần hẹn đầu tiên.</li> : null}
                </ul>
              </div>

              <div className="provider-customers-detail-actions">
                <NavLink to="/provider/bookings" className="button small primary">
                  Mở lịch hẹn
                </NavLink>
                <NavLink to="/provider/promotions" className="button small secondary">
                  Tạo ưu đãi
                </NavLink>
              </div>
            </>
          ) : (
            <div className="provider-customers-empty slim">
              <strong>Chọn một khách hàng để xem hồ sơ</strong>
              <p>Panel này sẽ hiện thông tin liên hệ, vòng đời và gợi ý chăm sóc tiếp theo.</p>
            </div>
          )}
        </aside>
      </section>
    </div>
  );
}
