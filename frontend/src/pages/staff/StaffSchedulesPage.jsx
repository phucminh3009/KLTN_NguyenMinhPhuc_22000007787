import { useEffect, useMemo, useState } from "react";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";

const DAY_LABELS = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];

const FALLBACK_PAYLOAD = {
  staff: {
    name: "Trịnh Gia Hân",
    business_name: "An Nhiên Wellness Hub",
    portal_role: "Lễ tân",
  },
  shifts: [
    { id: 1, day_of_week: 1, start_time: "08:00", end_time: "12:00", location: "Quầy tiếp nhận", note: "Đón khách và check-in booking", status: "active" },
    { id: 2, day_of_week: 1, start_time: "13:30", end_time: "17:30", location: "Quầy tiếp nhận", note: "Theo dõi booking chiều", status: "active" },
    { id: 3, day_of_week: 2, start_time: "08:00", end_time: "17:00", location: "Khu tiếp đón", note: "Ca nguyên ngày", status: "active" },
    { id: 4, day_of_week: 3, start_time: "09:00", end_time: "12:00", location: "Phòng điều phối", note: "Xác nhận lịch và hỗ trợ khách", status: "active" },
    { id: 5, day_of_week: 4, start_time: "13:00", end_time: "18:00", location: "Khu lễ tân", note: "Theo dõi khách đến muộn", status: "active" },
    { id: 6, day_of_week: 5, start_time: "08:30", end_time: "16:30", location: "Quầy chính", note: "Ca cuối tuần sớm", status: "active" },
    { id: 7, day_of_week: 6, start_time: "09:00", end_time: "12:00", location: "Quầy chính", note: "Kiểm tra lịch tuần mới", status: "active" },
  ],
};

function asText(value, fallback = "Chưa cập nhật") {
  return String(value ?? "").trim() || fallback;
}

function toHours(start, end) {
  if (!start || !end) return 0;
  const [sh, sm] = String(start).split(":").map(Number);
  const [eh, em] = String(end).split(":").map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return 0;
  const startMin = sh * 60 + sm;
  const endMin = eh * 60 + em;
  return Math.max(0, (endMin - startMin) / 60);
}

function formatHours(hours) {
  if (!Number.isFinite(hours)) return "0h";
  return `${hours.toFixed(hours % 1 ? 1 : 0)}h`;
}

function getNowMinutes() {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

function getShiftRangeMinutes(shift) {
  const [sh, sm] = String(shift.start_time || "").split(":").map(Number);
  const [eh, em] = String(shift.end_time || "").split(":").map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return { start: 0, end: 0 };
  return { start: sh * 60 + sm, end: eh * 60 + em };
}

function compareShifts(a, b) {
  const dayDiff = Number(a.day_of_week || 0) - Number(b.day_of_week || 0);
  if (dayDiff !== 0) return dayDiff;
  return (getShiftRangeMinutes(a).start || 0) - (getShiftRangeMinutes(b).start || 0);
}

function getNextShift(shifts) {
  if (!shifts.length) return null;
  const today = new Date().getDay();
  const nowMin = getNowMinutes();
  const ordered = [...shifts].sort(compareShifts);

  for (let offset = 0; offset < 7; offset += 1) {
    const day = (today + offset) % 7;
    const list = ordered.filter((item) => Number(item.day_of_week) === day);
    if (!list.length) continue;
    if (offset === 0) {
      const nextToday = list.find((item) => getShiftRangeMinutes(item).end >= nowMin);
      if (nextToday) return nextToday;
    } else {
      return list[0];
    }
  }

  return ordered[0];
}

function getShiftTone(shift) {
  if (!shift) return "neutral";
  const todayIndex = new Date().getDay();
  const now = getNowMinutes();
  const { start, end } = getShiftRangeMinutes(shift);
  const day = Number(shift.day_of_week);
  if (day === todayIndex && now >= start && now <= end) return "live";
  if (day === todayIndex && now < start) return "today";
  if (day === todayIndex && now > end) return "done";
  return "plan";
}

function getShiftToneLabel(tone) {
  switch (tone) {
    case "live":
      return "Đang trong ca";
    case "today":
      return "Còn lại hôm nay";
    case "done":
      return "Đã qua hôm nay";
    case "plan":
      return "Ca sắp tới";
    default:
      return "Đã lên lịch";
  }
}

export default function StaffSchedulesPage() {
  const [payload, setPayload] = useState(null);
  const [sourceMode, setSourceMode] = useState("api");
  const [dayFilter, setDayFilter] = useState("all");
  const [selectedShiftId, setSelectedShiftId] = useState(null);

  useEffect(() => {
    let alive = true;

    async function load() {
      try {
        const response = await Promise.race([
          http.get("/staff/schedules"),
          new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 3000)),
        ]);
        if (!alive) return;
        const incoming = response?.data || {};
        const normalised = {
          staff: incoming.staff || FALLBACK_PAYLOAD.staff,
          shifts: incoming.shifts || incoming.items || incoming.schedules || FALLBACK_PAYLOAD.shifts,
        };
        setPayload(normalised);
        setSourceMode("api");
      } catch (error) {
        if (!alive) return;
        setPayload(FALLBACK_PAYLOAD);
        setSourceMode("fallback");
      }
    }

    load();
    return () => {
      alive = false;
    };
  }, []);

  const shifts = payload?.shifts || [];

  const groupedDays = useMemo(() => {
    return DAY_LABELS.map((label, index) => {
      const items = shifts
        .filter((item) => Number(item.day_of_week) === index)
        .sort((a, b) => getShiftRangeMinutes(a).start - getShiftRangeMinutes(b).start);
      const totalHours = items.reduce((sum, item) => sum + toHours(item.start_time, item.end_time), 0);
      return { index, label, items, totalHours };
    });
  }, [shifts]);

  const filteredDays = useMemo(() => {
    if (dayFilter === "all") return groupedDays;
    return groupedDays.filter((day) => String(day.index) === String(dayFilter));
  }, [groupedDays, dayFilter]);

  const stats = useMemo(() => {
    const totalShifts = shifts.length;
    const activeDays = groupedDays.filter((day) => day.items.length > 0).length;
    const totalHours = shifts.reduce((sum, item) => sum + toHours(item.start_time, item.end_time), 0);
    const longestDay = groupedDays.reduce(
      (best, day) => (day.totalHours > best.hours ? { label: day.label, hours: day.totalHours } : best),
      { label: "—", hours: 0 }
    );

    return {
      totalShifts,
      activeDays,
      totalHours,
      longestDay,
    };
  }, [groupedDays, shifts]);

  const nextShift = useMemo(() => getNextShift(shifts), [shifts]);

  useEffect(() => {
    if (!selectedShiftId && nextShift?.id) {
      setSelectedShiftId(nextShift.id);
      return;
    }
    if (selectedShiftId && !shifts.some((item) => item.id === selectedShiftId)) {
      setSelectedShiftId(shifts[0]?.id || null);
    }
  }, [nextShift, selectedShiftId, shifts]);

  const selectedShift = useMemo(() => {
    return shifts.find((item) => item.id === selectedShiftId) || nextShift || shifts[0] || null;
  }, [nextShift, selectedShiftId, shifts]);

  const selectedTone = getShiftTone(selectedShift);
  const todayIndex = new Date().getDay();
  const todayBucket = groupedDays.find((day) => day.index === todayIndex) || { items: [], totalHours: 0 };
  const remainingToday = todayBucket.items.filter((item) => getShiftRangeMinutes(item).end >= getNowMinutes());

  if (!payload) return <LoadingState label="Đang tải lịch làm việc..." />;

  return (
    <div className="staff-schedule-v2 stack-list">
      <section className="card staff-schedule-v2__hero">
        <div className="staff-schedule-v2__hero-copy">
          <span className="eyebrow">Lịch làm việc</span>
          <h2>Lịch làm việc được rút gọn theo tuần để xem nhanh, gọn và đỡ rối hơn.</h2>
          <p>
            Mỗi ca được gom theo ngày, nhìn rõ giờ làm, vị trí và nội dung chính. Staff chỉ cần lướt một màn hình là biết
            hôm nay còn gì, ca tiếp theo là gì và tuần này đang phân bổ ra sao.
          </p>

          <div className="staff-schedule-v2__hero-tags">
            <span>{stats.totalShifts} ca trong tuần</span>
            <span>{stats.activeDays} ngày có lịch</span>
            <span>{formatHours(stats.totalHours)} đã phân</span>
            {sourceMode === "fallback" ? <span>Dữ liệu dự phòng</span> : null}
          </div>
        </div>

        <aside className="staff-schedule-v2__hero-focus">
          <div className="staff-schedule-v2__focus-top">
            <span className={`staff-schedule-v2__tone is-${selectedTone}`}>{getShiftToneLabel(selectedTone)}</span>
            <strong>{selectedShift ? DAY_LABELS[Number(selectedShift.day_of_week)] : "Chưa có ca"}</strong>
          </div>

          {selectedShift ? (
            <>
              <h3>{asText(selectedShift.note, "Ca làm nội bộ")}</h3>
              <div className="staff-schedule-v2__focus-grid">
                <div>
                  <span>Khung giờ</span>
                  <strong>{selectedShift.start_time} – {selectedShift.end_time}</strong>
                </div>
                <div>
                  <span>Vị trí</span>
                  <strong>{asText(selectedShift.location, payload.staff?.business_name)}</strong>
                </div>
                <div>
                  <span>Thời lượng</span>
                  <strong>{formatHours(toHours(selectedShift.start_time, selectedShift.end_time))}</strong>
                </div>
                <div>
                  <span>Vai trò</span>
                  <strong>{asText(payload.staff?.portal_role, "STAFF")}</strong>
                </div>
              </div>
            </>
          ) : (
            <p>Hiện chưa có ca nào để hiển thị.</p>
          )}
        </aside>
      </section>

      <section className="staff-schedule-v2__summary-grid">
        <article className="card staff-schedule-v2__summary-card tone-blue">
          <span>Hôm nay</span>
          <strong>{todayBucket.items.length} ca</strong>
          <small>{remainingToday.length} ca còn lại trong ngày</small>
        </article>
        <article className="card staff-schedule-v2__summary-card tone-green">
          <span>Ngày dày nhất</span>
          <strong>{stats.longestDay.label}</strong>
          <small>{formatHours(stats.longestDay.hours)} được mở</small>
        </article>
        <article className="card staff-schedule-v2__summary-card tone-amber">
          <span>Ca sắp tới</span>
          <strong>{nextShift ? `${nextShift.start_time}` : "—"}</strong>
          <small>{nextShift ? DAY_LABELS[Number(nextShift.day_of_week)] : "Chưa có lịch"}</small>
        </article>
        <article className="card staff-schedule-v2__summary-card tone-slate">
          <span>Nơi làm chính</span>
          <strong>{asText(payload.staff?.business_name, "Chưa cập nhật")}</strong>
          <small>Lịch đang đồng bộ theo doanh nghiệp</small>
        </article>
      </section>

      <section className="card staff-schedule-v2__filter-card">
        <div className="staff-schedule-v2__filter-copy">
          <span className="eyebrow">Bộ lọc tuần</span>
          <h3>Chọn nhanh ngày cần xem</h3>
        </div>

        <div className="staff-schedule-v2__pill-row">
          <button
            type="button"
            className={`staff-schedule-v2__pill ${dayFilter === "all" ? "is-active" : ""}`}
            onClick={() => setDayFilter("all")}
          >
            Toàn bộ tuần
          </button>
          {groupedDays.map((day) => (
            <button
              type="button"
              key={day.index}
              className={`staff-schedule-v2__pill ${String(dayFilter) === String(day.index) ? "is-active" : ""}`}
              onClick={() => setDayFilter(String(day.index))}
            >
              {day.label}
              <span>{day.items.length}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="staff-schedule-v2__layout">
        <div className="staff-schedule-v2__main-stack">
          {filteredDays.map((day) => (
            <article key={day.index} className="card staff-schedule-v2__day-card">
              <div className="staff-schedule-v2__day-head">
                <div>
                  <strong>{day.label}</strong>
                  <span>{day.items.length ? `${day.items.length} ca • ${formatHours(day.totalHours)}` : "Không có ca làm"}</span>
                </div>
                <div className="staff-schedule-v2__day-meta">
                  {day.index === todayIndex ? <span className="staff-schedule-v2__mini-badge">Hôm nay</span> : null}
                  {day.items.length ? <span className="staff-schedule-v2__mini-soft">{day.items.length} mục</span> : null}
                </div>
              </div>

              {day.items.length ? (
                <div className="staff-schedule-v2__timeline">
                  {day.items.map((shift) => {
                    const active = selectedShift?.id === shift.id;
                    const tone = getShiftTone(shift);
                    return (
                      <button
                        type="button"
                        key={shift.id}
                        className={`staff-schedule-v2__shift-row ${active ? "is-active" : ""}`}
                        onClick={() => setSelectedShiftId(shift.id)}
                      >
                        <div className="staff-schedule-v2__time-box">
                          <strong>{shift.start_time}</strong>
                          <span>{shift.end_time}</span>
                        </div>
                        <div className="staff-schedule-v2__shift-copy">
                          <div className="staff-schedule-v2__shift-title-row">
                            <strong>{asText(shift.note, "Ca làm nội bộ")}</strong>
                            <span className={`staff-schedule-v2__status-dot is-${tone}`}>{getShiftToneLabel(tone)}</span>
                          </div>
                          <div className="staff-schedule-v2__shift-meta">
                            <span>{asText(shift.location, payload.staff?.business_name)}</span>
                            <span>{formatHours(toHours(shift.start_time, shift.end_time))}</span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="staff-schedule-v2__empty-box">Ngày này chưa có ca nào được mở.</div>
              )}
            </article>
          ))}
        </div>

        <aside className="staff-schedule-v2__side-stack">
          <article className="card staff-schedule-v2__detail-card">
            <div className="staff-schedule-v2__detail-head">
              <span className="eyebrow">Ca đang chọn</span>
              <h3>{selectedShift ? DAY_LABELS[Number(selectedShift.day_of_week)] : "Chưa có ca"}</h3>
            </div>

            {selectedShift ? (
              <>
                <div className="staff-schedule-v2__detail-grid">
                  <div>
                    <span>Giờ bắt đầu</span>
                    <strong>{selectedShift.start_time}</strong>
                  </div>
                  <div>
                    <span>Giờ kết thúc</span>
                    <strong>{selectedShift.end_time}</strong>
                  </div>
                  <div>
                    <span>Địa điểm</span>
                    <strong>{asText(selectedShift.location, payload.staff?.business_name)}</strong>
                  </div>
                  <div>
                    <span>Thời lượng</span>
                    <strong>{formatHours(toHours(selectedShift.start_time, selectedShift.end_time))}</strong>
                  </div>
                </div>

                <div className="staff-schedule-v2__detail-note">
                  <span>Nội dung ca</span>
                  <p>{asText(selectedShift.note, "Ca làm nội bộ")}</p>
                </div>

                <div className="staff-schedule-v2__advice-list">
                  <div>
                    <span>Gợi ý trước ca</span>
                    <strong>Kiểm tra chấm công và chuẩn bị khu vực làm việc trước 10–15 phút.</strong>
                  </div>
                  <div>
                    <span>Lưu ý vận hành</span>
                    <strong>Theo dõi lại portal nếu có đổi ca hoặc cập nhật từ quản lý.</strong>
                  </div>
                </div>
              </>
            ) : (
              <div className="staff-schedule-v2__empty-box">Chưa có dữ liệu chi tiết cho ca này.</div>
            )}
          </article>

          <article className="card staff-schedule-v2__week-glance">
            <div className="staff-schedule-v2__detail-head compact">
              <span className="eyebrow">Nhịp tuần</span>
              <h3>Phân bổ giờ làm</h3>
            </div>

            <div className="staff-schedule-v2__load-list">
              {groupedDays.map((day) => {
                const ratio = stats.longestDay.hours > 0 ? (day.totalHours / stats.longestDay.hours) * 100 : 0;
                return (
                  <div key={day.index} className="staff-schedule-v2__load-row">
                    <div className="staff-schedule-v2__load-copy">
                      <strong>{day.label}</strong>
                      <span>{day.items.length ? `${day.items.length} ca` : "Trống"}</span>
                    </div>
                    <div className="staff-schedule-v2__load-bar">
                      <i style={{ width: `${Math.max(10, ratio)}%` }} />
                    </div>
                    <strong className="staff-schedule-v2__load-value">{day.items.length ? formatHours(day.totalHours) : "—"}</strong>
                  </div>
                );
              })}
            </div>
          </article>
        </aside>
      </section>
    </div>
  );
}
