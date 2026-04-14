import { useEffect, useMemo, useState } from "react";
import { NavLink } from "react-router-dom";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import { formatDateTime, formatStatusLabel } from "../../utils/adminPresentation";

const DAY_NAMES = ["Th 2", "Th 3", "Th 4", "Th 5", "Th 6", "Th 7", "CN"];
const FULL_DAY_NAMES = [
  "Thứ Hai",
  "Thứ Ba",
  "Thứ Tư",
  "Thứ Năm",
  "Thứ Sáu",
  "Thứ Bảy",
  "Chủ Nhật",
];
const MONTH_NAMES = [
  "Tháng 1",
  "Tháng 2",
  "Tháng 3",
  "Tháng 4",
  "Tháng 5",
  "Tháng 6",
  "Tháng 7",
  "Tháng 8",
  "Tháng 9",
  "Tháng 10",
  "Tháng 11",
  "Tháng 12",
];
const STATUS_OPTIONS = [
  { value: "all", label: "Tất cả trạng thái" },
  { value: "pending", label: "Chờ xử lý" },
  { value: "confirmed", label: "Đã xác nhận" },
  { value: "completed", label: "Hoàn tất" },
  { value: "cancelled", label: "Đã hủy" },
];
const VIEW_OPTIONS = [
  { value: "month", label: "Tháng" },
  { value: "week", label: "Tuần" },
  { value: "day", label: "Ngày" },
];
const LEGEND_ITEMS = [
  { key: "pending", label: "Chờ xử lý" },
  { key: "confirmed", label: "Đã xác nhận" },
  { key: "completed", label: "Hoàn tất" },
  { key: "cancelled", label: "Đã hủy" },
];

function pad(number) {
  return String(number).padStart(2, "0");
}

function toDateKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parseBookingDateTime(item) {
  const raw = `${item.booking_date || ""}T${item.start_time || "00:00"}:00`;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    return new Date(`${item.booking_date || "1970-01-01"}T00:00:00`);
  }
  return parsed;
}

function getStatusTone(status) {
  const value = String(status || "").toLowerCase();
  if (value === "completed") return "success";
  if (value === "confirmed") return "info";
  if (value === "pending") return "warning";
  if (value === "cancelled") return "danger";
  return "default";
}

function getWeekStart(date) {
  const next = new Date(date);
  const day = next.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  next.setDate(next.getDate() + diff);
  next.setHours(0, 0, 0, 0);
  return next;
}

function addDays(date, amount) {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}

function sameDay(dateA, dateB) {
  return toDateKey(dateA) === toDateKey(dateB);
}

function formatDateHeading(date) {
  const dayIndex = (date.getDay() + 6) % 7;
  return `${FULL_DAY_NAMES[dayIndex]}, ${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
}

function formatMonthLabel(date) {
  return `${MONTH_NAMES[date.getMonth()]} ${date.getFullYear()}`;
}

function getMonthGrid(date) {
  const monthStart = new Date(date.getFullYear(), date.getMonth(), 1);
  const gridStart = getWeekStart(monthStart);
  return Array.from({ length: 42 }).map((_, index) => addDays(gridStart, index));
}

function normalizeBooking(item) {
  const start = parseBookingDateTime(item);
  return {
    ...item,
    startsAt: start,
    dateKey: item.booking_date,
    businessName: item.business_name || "Chưa rõ cửa hàng",
    serviceTitle: item.service_title || "Chưa rõ dịch vụ",
    customerName: item.customer_name || "Chưa rõ khách hàng",
    staffName: item.staff_name || "Chưa gán nhân sự",
    resourceName: item.resource_name || "Chưa gán tài nguyên",
  };
}

function MetricCard({ label, value, hint, tone = "default" }) {
  return (
    <article className={`admin-calendar-command-metric admin-calendar-command-metric--${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      <p>{hint}</p>
    </article>
  );
}

function MiniEvent({ item }) {
  return (
    <div className={`admin-calendar-command-mini admin-calendar-command-mini--${getStatusTone(item.status)}`}>
      <span>{item.start_time}</span>
      <strong>{item.serviceTitle}</strong>
    </div>
  );
}

function BookingCard({ item, compact = false }) {
  return (
    <article className={`admin-calendar-command-booking ${compact ? "is-compact" : ""} tone-${getStatusTone(item.status)}`}>
      <div className="admin-calendar-command-booking__top">
        <div>
          <h4>{item.serviceTitle}</h4>
          <p>{item.customerName}</p>
        </div>
        <span className={`status-badge ${getStatusTone(item.status)}`}>{formatStatusLabel(item.status)}</span>
      </div>

      <div className="admin-calendar-command-booking__meta">
        <span>{formatDateTime(item.booking_date, item.start_time)}</span>
        <span>{item.businessName}</span>
        <span>{item.staffName}</span>
        <span>{item.resourceName}</span>
      </div>
    </article>
  );
}

function EmptyBox({ text }) {
  return <div className="admin-calendar-command-empty">{text}</div>;
}

export default function AdminCalendarPage() {
  const [items, setItems] = useState(null);
  const [viewMode, setViewMode] = useState("month");
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDateKey, setSelectedDateKey] = useState(toDateKey(new Date()));
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterBusiness, setFilterBusiness] = useState("all");
  const [keyword, setKeyword] = useState("");

  useEffect(() => {
    let mounted = true;
    http.get("/admin/bookings").then((response) => {
      if (!mounted) return;
      setItems((response.data.items || []).map(normalizeBooking));
    });
    return () => {
      mounted = false;
    };
  }, []);

  const businesses = useMemo(() => {
    return [
      "all",
      ...Array.from(new Set((items || []).map((item) => item.businessName).filter(Boolean))),
    ];
  }, [items]);

  const filteredItems = useMemo(() => {
    return (items || []).filter((item) => {
      const matchStatus = filterStatus === "all" || item.status === filterStatus;
      const matchBusiness = filterBusiness === "all" || item.businessName === filterBusiness;
      const haystack = `${item.serviceTitle} ${item.customerName} ${item.businessName} ${item.staffName} ${item.resourceName}`.toLowerCase();
      const matchKeyword = !keyword.trim() || haystack.includes(keyword.trim().toLowerCase());
      return matchStatus && matchBusiness && matchKeyword;
    });
  }, [items, filterStatus, filterBusiness, keyword]);

  const stats = useMemo(() => {
    const todayKey = toDateKey(new Date());
    const selectedCount = filteredItems.filter((item) => item.dateKey === selectedDateKey).length;
    return {
      total: filteredItems.length,
      today: filteredItems.filter((item) => item.dateKey === todayKey).length,
      pending: filteredItems.filter((item) => item.status === "pending").length,
      completed: filteredItems.filter((item) => item.status === "completed").length,
      unassigned: filteredItems.filter((item) => !item.staff_name || !item.resource_name).length,
      businesses: new Set(filteredItems.map((item) => item.businessName)).size,
      selected: selectedCount,
    };
  }, [filteredItems, selectedDateKey]);

  const selectedDate = useMemo(() => {
    const parsed = new Date(`${selectedDateKey}T00:00:00`);
    return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  }, [selectedDateKey]);

  const itemsByDate = useMemo(() => {
    return filteredItems.reduce((acc, item) => {
      if (!acc[item.dateKey]) acc[item.dateKey] = [];
      acc[item.dateKey].push(item);
      acc[item.dateKey].sort((a, b) => a.start_time.localeCompare(b.start_time));
      return acc;
    }, {});
  }, [filteredItems]);

  const monthCells = useMemo(() => getMonthGrid(currentDate), [currentDate]);

  const selectedDayItems = useMemo(() => {
    return [...(itemsByDate[selectedDateKey] || [])].sort((a, b) => a.start_time.localeCompare(b.start_time));
  }, [itemsByDate, selectedDateKey]);

  const weekDays = useMemo(() => {
    const weekStart = getWeekStart(currentDate);
    return Array.from({ length: 7 }).map((_, index) => addDays(weekStart, index));
  }, [currentDate]);

  const weekColumns = useMemo(() => {
    return weekDays.map((date) => ({
      date,
      dateKey: toDateKey(date),
      items: itemsByDate[toDateKey(date)] || [],
    }));
  }, [weekDays, itemsByDate]);

  const spotlightItems = useMemo(() => {
    return filteredItems
      .filter((item) => item.dateKey >= toDateKey(new Date()))
      .sort((a, b) => a.startsAt - b.startsAt)
      .slice(0, 6);
  }, [filteredItems]);

  const queueItems = useMemo(() => {
    return filteredItems
      .filter((item) => item.status === "pending" || !item.staff_name || !item.resource_name)
      .sort((a, b) => a.startsAt - b.startsAt)
      .slice(0, 6);
  }, [filteredItems]);

  const upcomingSummary = useMemo(() => {
    return spotlightItems.slice(0, 3).map((item) => `${item.start_time} · ${item.serviceTitle}`);
  }, [spotlightItems]);

  function handleNavigate(direction) {
    const next = new Date(currentDate);
    if (viewMode === "month") next.setMonth(next.getMonth() + direction);
    if (viewMode === "week") next.setDate(next.getDate() + direction * 7);
    if (viewMode === "day") next.setDate(next.getDate() + direction);
    setCurrentDate(next);
    setSelectedDateKey(toDateKey(next));
  }

  function handleJumpToday() {
    const today = new Date();
    setCurrentDate(today);
    setSelectedDateKey(toDateKey(today));
  }

  if (!items) return <LoadingState />;

  return (
    <div className="stack-list admin-calendar-command-page">
      <section className="card admin-calendar-command-hero">
        <div className="admin-calendar-command-hero__main">
          <span className="eyebrow">Lịch điều phối trung tâm</span>
          <h2>Nhìn theo tuần, tháng và ngày để xử lý booking như một hệ thống vận hành thật</h2>
          <p>
            Trang này được làm lại để admin thấy rõ điểm nghẽn điều phối: booking nào cần xác nhận,
            lịch nào thiếu nhân sự, ngày nào dồn nhiều yêu cầu và cửa hàng nào đang quá tải.
          </p>

          <div className="admin-calendar-command-hero__actions">
            <button className="button" type="button" onClick={handleJumpToday}>Về hôm nay</button>
            <NavLink to="/admin/bookings" className="button secondary">Mở danh sách booking</NavLink>
          </div>

          <div className="admin-calendar-command-hero__summary">
            <div>
              <small>Ngày đang xem</small>
              <strong>{formatDateHeading(selectedDate)}</strong>
            </div>
            <div>
              <small>Booking trong ngày</small>
              <strong>{stats.selected}</strong>
            </div>
            <div>
              <small>Cửa hàng đang có lịch</small>
              <strong>{stats.businesses}</strong>
            </div>
          </div>
        </div>

        <aside className="admin-calendar-command-hero__aside">
          <div className="admin-calendar-command-focusbox">
            <span className="eyebrow">Điểm cần theo dõi</span>
            <h3>3 việc nên rà đầu tiên mỗi khi mở lịch điều phối</h3>
            <ul>
              <li>Kiểm tra booking chờ xử lý hoặc chưa đủ nhân sự, tài nguyên.</li>
              <li>Nhìn nhanh ngày đang xem có dồn quá nhiều booking hay không.</li>
              <li>Đối chiếu lịch sắp diễn ra để không sót xác nhận, nhắc lịch và phân công.</li>
            </ul>
            <div className="admin-calendar-command-pulse">
              {upcomingSummary.length ? (
                upcomingSummary.map((item) => <span key={item}>{item}</span>)
              ) : (
                <span>Chưa có lịch nổi bật trong vùng nhìn hiện tại.</span>
              )}
            </div>
          </div>
        </aside>
      </section>

      <section className="admin-calendar-command-metrics">
        <MetricCard label="Tổng booking" value={stats.total} hint="Theo toàn bộ bộ lọc hiện tại" tone="brand" />
        <MetricCard label="Trong hôm nay" value={stats.today} hint="Booking diễn ra trong ngày hiện tại" tone="warning" />
        <MetricCard label="Chờ xử lý" value={stats.pending} hint="Cần xác nhận hoặc rà soát lại điều phối" tone="warning" />
        <MetricCard label="Hoàn tất" value={stats.completed} hint="Đã phục vụ xong và đóng chu trình" tone="success" />
        <MetricCard label="Thiếu phân công" value={stats.unassigned} hint="Chưa đủ staff hoặc tài nguyên" tone="danger" />
        <MetricCard label="Ngày đang xem" value={stats.selected} hint="Số booking đúng ngày đang chọn" tone="default" />
      </section>

      <section className="card admin-calendar-command-toolbar">
        <div className="admin-calendar-command-toolbar__top">
          <div className="admin-calendar-command-segments" role="tablist" aria-label="Chế độ xem lịch">
            {VIEW_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={viewMode === option.value ? "active" : ""}
                onClick={() => setViewMode(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="admin-calendar-command-nav">
            <button type="button" className="button secondary" onClick={() => handleNavigate(-1)}>←</button>
            <div className="admin-calendar-command-nav__label">
              {viewMode === "month" ? formatMonthLabel(currentDate) : formatDateHeading(currentDate)}
            </div>
            <button type="button" className="button secondary" onClick={() => handleNavigate(1)}>→</button>
          </div>
        </div>

        <div className="admin-calendar-command-toolbar__filters">
          <label>
            Tìm booking
            <input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="Dịch vụ, khách hàng, cửa hàng, nhân sự, tài nguyên..."
            />
          </label>

          <label>
            Trạng thái
            <select value={filterStatus} onChange={(event) => setFilterStatus(event.target.value)}>
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>

          <label>
            Cửa hàng
            <select value={filterBusiness} onChange={(event) => setFilterBusiness(event.target.value)}>
              {businesses.map((name) => (
                <option key={name} value={name}>{name === "all" ? "Tất cả cửa hàng" : name}</option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <div className="admin-calendar-command-layout">
        <section className="card admin-calendar-command-board">
          {viewMode === "month" ? (
            <>
              <div className="admin-calendar-command-weekdays">
                {DAY_NAMES.map((day) => <span key={day}>{day}</span>)}
              </div>

              <div className="admin-calendar-command-monthgrid">
                {monthCells.map((date) => {
                  const dateKey = toDateKey(date);
                  const dayItems = itemsByDate[dateKey] || [];
                  const isCurrentMonth = date.getMonth() === currentDate.getMonth();
                  const isToday = sameDay(date, new Date());
                  const isSelected = dateKey === selectedDateKey;
                  return (
                    <button
                      key={dateKey}
                      type="button"
                      className={`admin-calendar-command-daycell ${isCurrentMonth ? "" : "is-muted"} ${isToday ? "is-today" : ""} ${isSelected ? "is-selected" : ""}`}
                      onClick={() => setSelectedDateKey(dateKey)}
                    >
                      <div className="admin-calendar-command-daycell__head">
                        <span>{date.getDate()}</span>
                        {dayItems.length ? <strong>{dayItems.length}</strong> : null}
                      </div>

                      <div className="admin-calendar-command-daycell__events">
                        {dayItems.slice(0, 3).map((item) => <MiniEvent key={item.id} item={item} />)}
                        {dayItems.length > 3 ? <div className="admin-calendar-command-more">+{dayItems.length - 3} booking khác</div> : null}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          ) : null}

          {viewMode === "week" ? (
            <div className="admin-calendar-command-weekboard">
              {weekColumns.map((column) => (
                <div key={column.dateKey} className={`admin-calendar-command-weekcol ${column.dateKey === selectedDateKey ? "is-selected" : ""}`}>
                  <button type="button" className="admin-calendar-command-weekcol__head" onClick={() => setSelectedDateKey(column.dateKey)}>
                    <span>{DAY_NAMES[(column.date.getDay() + 6) % 7]}</span>
                    <strong>{pad(column.date.getDate())}/{pad(column.date.getMonth() + 1)}</strong>
                    <small>{column.items.length} booking</small>
                  </button>

                  <div className="admin-calendar-command-weekcol__list">
                    {column.items.length ? column.items.map((item) => <BookingCard key={item.id} item={item} compact />) : <EmptyBox text="Chưa có booking" />}
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {viewMode === "day" ? (
            <div className="admin-calendar-command-dayview">
              <div className="admin-calendar-command-dayview__head">
                <div>
                  <span className="eyebrow">Ngày đang xem</span>
                  <h3>{formatDateHeading(selectedDate)}</h3>
                </div>
                <span className="table-count-pill">{selectedDayItems.length} booking</span>
              </div>

              <div className="admin-calendar-command-dayview__list">
                {selectedDayItems.length ? selectedDayItems.map((item) => <BookingCard key={item.id} item={item} />) : <EmptyBox text="Không có booking trong ngày đang chọn." />}
              </div>
            </div>
          ) : null}
        </section>

        <aside className="admin-calendar-command-side">
          <section className="card admin-calendar-command-sidecard">
            <div className="admin-calendar-command-sidecard__head">
              <div>
                <span className="eyebrow">Ngày đang xem</span>
                <h3>{formatDateHeading(selectedDate)}</h3>
              </div>
              <span className="table-count-pill">{selectedDayItems.length} booking</span>
            </div>

            <div className="admin-calendar-command-legend">
              {LEGEND_ITEMS.map((item) => (
                <span key={item.key} className={`status-badge ${getStatusTone(item.key)}`}>{item.label}</span>
              ))}
            </div>

            <div className="admin-calendar-command-sidecard__list">
              {selectedDayItems.length ? selectedDayItems.map((item) => <BookingCard key={item.id} item={item} compact />) : <EmptyBox text="Ngày này hiện chưa có booking theo bộ lọc." />}
            </div>
          </section>

          <section className="card admin-calendar-command-sidecard">
            <div className="admin-calendar-command-sidecard__head">
              <div>
                <span className="eyebrow">Ưu tiên xử lý</span>
                <h3>Hàng đợi điều phối</h3>
              </div>
            </div>

            <div className="admin-calendar-command-sidecard__list">
              {queueItems.length ? queueItems.map((item) => <BookingCard key={item.id} item={item} compact />) : <EmptyBox text="Không có booking nào đang chờ xử lý đặc biệt." />}
            </div>
          </section>

          <section className="card admin-calendar-command-sidecard">
            <div className="admin-calendar-command-sidecard__head">
              <div>
                <span className="eyebrow">Sắp diễn ra</span>
                <h3>Lịch gần nhất</h3>
              </div>
            </div>

            <div className="admin-calendar-command-sidecard__list">
              {spotlightItems.length ? spotlightItems.map((item) => <BookingCard key={item.id} item={item} compact />) : <EmptyBox text="Chưa có lịch sắp tới." />}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
