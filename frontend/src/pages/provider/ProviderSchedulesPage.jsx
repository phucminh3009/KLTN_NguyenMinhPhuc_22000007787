import { useEffect, useMemo, useState } from "react";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import WorkspaceModal from "../../components/WorkspaceModal";
import ConfirmModal from "../../components/ConfirmModal";

const DAYS = [
  { value: 1, label: "Thứ 2", short: "T2" },
  { value: 2, label: "Thứ 3", short: "T3" },
  { value: 3, label: "Thứ 4", short: "T4" },
  { value: 4, label: "Thứ 5", short: "T5" },
  { value: 5, label: "Thứ 6", short: "T6" },
  { value: 6, label: "Thứ 7", short: "T7" },
  { value: 0, label: "Chủ nhật", short: "CN" },
];

const EMPTY_FORM = {
  staff_id: "",
  day_of_week: 1,
  start_time: "08:00",
  end_time: "17:00",
  is_active: 1,
};

const FALLBACK_PAYLOAD = {
  staff: [
    { id: 1, name: "Ngô Quỳnh Trang", specialty: "Chăm sóc da chuyên sâu" },
    { id: 2, name: "Lê Quốc Duy", specialty: "Massage body & vận hành" },
    { id: 3, name: "Nguyễn Gia Hân", specialty: "Lễ tân / điều phối" },
  ],
  items: [
    {
      id: 21,
      staff_id: 1,
      staff_name: "Ngô Quỳnh Trang",
      specialty: "Chăm sóc da chuyên sâu",
      day_of_week: 1,
      start_time: "08:00",
      end_time: "17:00",
      is_active: 1,
    },
    {
      id: 22,
      staff_id: 1,
      staff_name: "Ngô Quỳnh Trang",
      specialty: "Chăm sóc da chuyên sâu",
      day_of_week: 3,
      start_time: "09:00",
      end_time: "18:00",
      is_active: 1,
    },
    {
      id: 23,
      staff_id: 2,
      staff_name: "Lê Quốc Duy",
      specialty: "Massage body & vận hành",
      day_of_week: 5,
      start_time: "10:00",
      end_time: "19:00",
      is_active: 1,
    },
    {
      id: 24,
      staff_id: 3,
      staff_name: "Nguyễn Gia Hân",
      specialty: "Lễ tân / điều phối",
      day_of_week: 2,
      start_time: "08:00",
      end_time: "16:00",
      is_active: 1,
    },
    {
      id: 25,
      staff_id: 2,
      staff_name: "Lê Quốc Duy",
      specialty: "Massage body & vận hành",
      day_of_week: 6,
      start_time: "12:00",
      end_time: "20:00",
      is_active: 0,
    },
  ],
};

function toMinutes(time) {
  if (!time) return 0;
  const [hours, minutes] = String(time).split(":").map(Number);
  return (Number.isFinite(hours) ? hours : 0) * 60 + (Number.isFinite(minutes) ? minutes : 0);
}

function getHoursBetween(start, end) {
  const diff = Math.max(0, toMinutes(end) - toMinutes(start));
  return Math.round((diff / 60) * 10) / 10;
}

function getDayMeta(day) {
  return DAYS.find((item) => Number(item.value) === Number(day)) || { label: "Chưa rõ", short: "--" };
}

function getStatusMeta(item) {
  if (Number(item?.is_active) === 1) {
    return { label: "Đang áp dụng", className: "is-active" };
  }
  return { label: "Tạm ẩn", className: "is-paused" };
}

function sortSchedules(items) {
  return [...(items || [])].sort((a, b) => {
    const byDay = Number(a.day_of_week) - Number(b.day_of_week);
    if (byDay !== 0) return byDay;
    const byStart = toMinutes(a.start_time) - toMinutes(b.start_time);
    if (byStart !== 0) return byStart;
    return String(a.staff_name || "").localeCompare(String(b.staff_name || ""), "vi");
  });
}

function buildSearchBag(item) {
  return [item?.staff_name, item?.specialty, getDayMeta(item?.day_of_week)?.label, item?.start_time, item?.end_time]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

export default function ProviderSchedulesPage() {
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sourceMode, setSourceMode] = useState("api");
  const [message, setMessage] = useState("");
  const [keyword, setKeyword] = useState("");
  const [filterDay, setFilterDay] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterStaff, setFilterStaff] = useState("all");
  const [activeId, setActiveId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  async function load(preferredId = activeId) {
    setLoading(true);
    try {
      const response = await Promise.race([
        http.get("/provider/staff-schedules"),
        new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 2500)),
      ]);

      const nextPayload = {
        items: response.data?.items || [],
        staff: response.data?.staff || [],
      };

      setPayload(nextPayload);
      setSourceMode("api");
      setForm((prev) => ({
        ...prev,
        staff_id: prev.staff_id || String(nextPayload.staff?.[0]?.id || ""),
      }));
      const nextActiveId =
        preferredId && nextPayload.items.some((item) => item.id === preferredId)
          ? preferredId
          : nextPayload.items[0]?.id || null;
      setActiveId(nextActiveId);
    } catch (error) {
      setPayload(FALLBACK_PAYLOAD);
      setSourceMode("fallback");
      setForm((prev) => ({
        ...prev,
        staff_id: prev.staff_id || String(FALLBACK_PAYLOAD.staff?.[0]?.id || ""),
      }));
      const nextActiveId =
        preferredId && FALLBACK_PAYLOAD.items.some((item) => item.id === preferredId)
          ? preferredId
          : FALLBACK_PAYLOAD.items[0]?.id || null;
      setActiveId(nextActiveId);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function openCreateModal() {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      staff_id: String(payload?.staff?.[0]?.id || ""),
    });
    setModalOpen(true);
  }

  function openEditModal(item) {
    setEditingId(item.id);
    setForm({
      staff_id: String(item.staff_id),
      day_of_week: Number(item.day_of_week),
      start_time: item.start_time,
      end_time: item.end_time,
      is_active: Number(item.is_active),
    });
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setEditingId(null);
    setForm((prev) => ({ ...prev, staff_id: prev.staff_id || String(payload?.staff?.[0]?.id || "") }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage("");
    try {
      const body = {
        staff_id: Number(form.staff_id),
        day_of_week: Number(form.day_of_week),
        start_time: form.start_time,
        end_time: form.end_time,
        is_active: Number(form.is_active),
      };

      const response = editingId
        ? await http.put(`/provider/staff-schedules/${editingId}`, body)
        : await http.post("/provider/staff-schedules", body);

      setMessage(response.data?.message || (editingId ? "Đã cập nhật lịch làm việc." : "Đã thêm lịch làm việc."));
      closeModal();
      await load(response.data?.item?.id || editingId || activeId);
    } catch (error) {
      setMessage(error.response?.data?.message || "Không thể lưu lịch làm việc.");
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setMessage("");
    try {
      const response = await http.delete(`/provider/staff-schedules/${deleteTarget.id}`);
      setMessage(response.data?.message || "Đã xóa lịch làm việc.");
      setDeleteTarget(null);
      await load(deleteTarget.id === activeId ? null : activeId);
    } catch (error) {
      setMessage(error.response?.data?.message || "Không thể xóa lịch làm việc.");
    }
  }

  const visibleItems = useMemo(() => {
    const source = payload?.items || [];
    const normalizedKeyword = keyword.trim().toLowerCase();
    return sortSchedules(source).filter((item) => {
      const keywordOk = !normalizedKeyword || buildSearchBag(item).includes(normalizedKeyword);
      const dayOk = filterDay === "all" || Number(item.day_of_week) === Number(filterDay);
      const statusOk = filterStatus === "all" || String(item.is_active) === String(filterStatus);
      const staffOk = filterStaff === "all" || Number(item.staff_id) === Number(filterStaff);
      return keywordOk && dayOk && statusOk && staffOk;
    });
  }, [payload, keyword, filterDay, filterStatus, filterStaff]);

  useEffect(() => {
    if (!visibleItems.length) return;
    if (!activeId || !visibleItems.some((item) => item.id === activeId)) {
      setActiveId(visibleItems[0].id);
    }
  }, [visibleItems, activeId]);

  const activeItem = useMemo(() => {
    return (
      visibleItems.find((item) => item.id === activeId) ||
      payload?.items?.find((item) => item.id === activeId) ||
      visibleItems[0] ||
      payload?.items?.[0] ||
      null
    );
  }, [visibleItems, payload, activeId]);

  const stats = useMemo(() => {
    const source = payload?.items || [];
    const active = source.filter((item) => Number(item.is_active) === 1);
    const staffed = new Set(active.map((item) => item.staff_id)).size;
    const coveredDays = new Set(active.map((item) => Number(item.day_of_week))).size;
    const totalHours = Math.round(active.reduce((sum, item) => sum + getHoursBetween(item.start_time, item.end_time), 0) * 10) / 10;
    return {
      total: source.length,
      active: active.length,
      staffed,
      coveredDays,
      totalHours,
    };
  }, [payload]);

  const coverage = useMemo(() => {
    const source = payload?.items || [];
    return DAYS.map((day) => {
      const dayItems = source.filter((item) => Number(item.day_of_week) === Number(day.value));
      const activeCount = dayItems.filter((item) => Number(item.is_active) === 1).length;
      const hourCount = Math.round(
        dayItems
          .filter((item) => Number(item.is_active) === 1)
          .reduce((sum, item) => sum + getHoursBetween(item.start_time, item.end_time), 0) * 10,
      ) / 10;
      return {
        ...day,
        total: dayItems.length,
        activeCount,
        hourCount,
      };
    });
  }, [payload]);

  const staffOptions = payload?.staff || [];
  const activeCoverage = activeItem ? getDayMeta(activeItem.day_of_week) : null;
  const busiestDay = useMemo(() => {
    return [...coverage].sort((a, b) => b.activeCount - a.activeCount || b.total - a.total)[0] || null;
  }, [coverage]);

  if (loading && !payload) {
    return <LoadingState label="Đang tải lịch làm việc..." />;
  }

  return (
    <div className="psched-page">
      <section className="psched-hero">
        <div className="psched-hero__content">
          <span className="psched-badge">LỊCH LÀM VIỆC</span>
          <h1>Giữ lịch làm việc gọn, rõ và đủ sát thực tế để hệ thống mở đúng slot phục vụ.</h1>
          <p>
            Đối tác chỉ cần quản lý ca theo nhân sự và ngày trong tuần. Khi lịch rõ, đội ngũ điều phối sẽ dễ phân công hơn,
            website công khai cũng hiển thị khung giờ chính xác hơn.
          </p>

          <div className="psched-hero__actions">
            <button type="button" className="psched-btn psched-btn--primary" onClick={openCreateModal}>
              Thêm ca làm việc
            </button>
            <button
              type="button"
              className="psched-btn psched-btn--secondary"
              onClick={() => activeItem && openEditModal(activeItem)}
              disabled={!activeItem}
            >
              Chỉnh ca đang xem
            </button>
          </div>

          {message ? <div className="psched-alert">{message}</div> : null}
          {sourceMode === "fallback" ? (
            <div className="psched-note">Đang hiển thị dữ liệu dự phòng để bạn vẫn chỉnh giao diện khi API phản hồi chậm.</div>
          ) : null}
        </div>

        <aside className="psched-hero__side">
          <div className="psched-side-card">
            <span className="psched-side-card__label">Khả năng phủ lịch</span>
            <strong>{stats.coveredDays}/7 ngày</strong>
            <p>{stats.active} ca đang áp dụng cho đội ngũ hiện tại.</p>
          </div>
          <div className="psched-side-card">
            <span className="psched-side-card__label">Khung giờ hoạt động</span>
            <strong>{stats.totalHours} giờ / tuần</strong>
            <p>{stats.staffed} nhân sự đã có ca hiển thị trên hệ thống.</p>
          </div>
          <div className="psched-side-card psched-side-card--accent">
            <span className="psched-side-card__label">Ngày đông ca nhất</span>
            <strong>{busiestDay?.label || "Chưa có"}</strong>
            <p>{busiestDay ? `${busiestDay.activeCount} ca đang mở` : "Thêm lịch để hệ thống phân phối booking tốt hơn."}</p>
          </div>
        </aside>
      </section>

      <section className="psched-stats">
        <article className="psched-stat-card">
          <span>Tổng ca</span>
          <strong>{stats.total}</strong>
          <small>Tất cả lịch đã khai báo</small>
        </article>
        <article className="psched-stat-card">
          <span>Đang áp dụng</span>
          <strong>{stats.active}</strong>
          <small>Ca đang mở để nhận booking</small>
        </article>
        <article className="psched-stat-card">
          <span>Nhân sự đã có lịch</span>
          <strong>{stats.staffed}</strong>
          <small>Đang được phân ca ít nhất một buổi</small>
        </article>
        <article className="psched-stat-card">
          <span>Giờ vận hành</span>
          <strong>{stats.totalHours}h</strong>
          <small>Tổng giờ mở slot hiện tại</small>
        </article>
      </section>

      <section className="psched-toolbar">
        <div className="psched-field psched-field--search">
          <label htmlFor="psched-search">Tìm nhanh</label>
          <input
            id="psched-search"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="Tên nhân sự, chuyên môn, ngày hoặc khung giờ"
          />
        </div>
        <div className="psched-field">
          <label htmlFor="psched-day">Ngày</label>
          <select id="psched-day" value={filterDay} onChange={(event) => setFilterDay(event.target.value)}>
            <option value="all">Tất cả</option>
            {DAYS.map((day) => (
              <option key={day.value} value={day.value}>
                {day.label}
              </option>
            ))}
          </select>
        </div>
        <div className="psched-field">
          <label htmlFor="psched-status">Trạng thái</label>
          <select id="psched-status" value={filterStatus} onChange={(event) => setFilterStatus(event.target.value)}>
            <option value="all">Tất cả</option>
            <option value="1">Đang áp dụng</option>
            <option value="0">Tạm ẩn</option>
          </select>
        </div>
        <div className="psched-field">
          <label htmlFor="psched-staff">Nhân sự</label>
          <select id="psched-staff" value={filterStaff} onChange={(event) => setFilterStaff(event.target.value)}>
            <option value="all">Tất cả</option>
            {staffOptions.map((staff) => (
              <option key={staff.id} value={staff.id}>
                {staff.name}
              </option>
            ))}
          </select>
        </div>
      </section>

      <section className="psched-main-grid">
        <div className="psched-panel psched-list-panel">
          <div className="psched-panel__head">
            <div>
              <h2>Danh sách ca làm việc</h2>
              <p>{visibleItems.length} ca phù hợp với bộ lọc hiện tại.</p>
            </div>
          </div>

          <div className="psched-list">
            {visibleItems.length ? (
              visibleItems.map((item) => {
                const status = getStatusMeta(item);
                const isActiveCard = item.id === activeItem?.id;
                return (
                  <button
                    type="button"
                    key={item.id}
                    className={`psched-shift-card ${isActiveCard ? "is-current" : ""}`}
                    onClick={() => setActiveId(item.id)}
                  >
                    <div className="psched-shift-card__top">
                      <span className="psched-shift-card__day">{getDayMeta(item.day_of_week).label}</span>
                      <span className={`psched-status ${status.className}`}>{status.label}</span>
                    </div>
                    <strong>{item.staff_name}</strong>
                    <p>{item.specialty || "Chưa có chuyên môn"}</p>
                    <div className="psched-shift-card__meta">
                      <span>{item.start_time} - {item.end_time}</span>
                      <span>{getHoursBetween(item.start_time, item.end_time)} giờ</span>
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="psched-empty">
                <strong>Chưa có ca phù hợp</strong>
                <p>Thử đổi bộ lọc hoặc tạo ca mới để bắt đầu mở slot phục vụ.</p>
              </div>
            )}
          </div>
        </div>

        <aside className="psched-panel psched-detail-panel">
          {activeItem ? (
            <>
              <div className="psched-panel__head">
                <div>
                  <h2>Chi tiết ca đang chọn</h2>
                  <p>Điều chỉnh nhanh để đồng bộ với lịch phục vụ thực tế.</p>
                </div>
                <span className={`psched-status ${getStatusMeta(activeItem).className}`}>{getStatusMeta(activeItem).label}</span>
              </div>

              <div className="psched-detail-card">
                <div className="psched-detail-card__profile">
                  <div className="psched-avatar">{String(activeItem.staff_name || "?").charAt(0)}</div>
                  <div>
                    <strong>{activeItem.staff_name}</strong>
                    <p>{activeItem.specialty || "Chưa có chuyên môn"}</p>
                  </div>
                </div>

                <div className="psched-detail-grid">
                  <div>
                    <span>Ngày làm việc</span>
                    <strong>{activeCoverage?.label}</strong>
                  </div>
                  <div>
                    <span>Khung giờ</span>
                    <strong>{activeItem.start_time} - {activeItem.end_time}</strong>
                  </div>
                  <div>
                    <span>Tổng thời lượng</span>
                    <strong>{getHoursBetween(activeItem.start_time, activeItem.end_time)} giờ</strong>
                  </div>
                  <div>
                    <span>Mã ca</span>
                    <strong>#{activeItem.id}</strong>
                  </div>
                </div>

                <div className="psched-detail-actions">
                  <button type="button" className="psched-btn psched-btn--primary" onClick={() => openEditModal(activeItem)}>
                    Sửa ca này
                  </button>
                  <button type="button" className="psched-btn psched-btn--ghost" onClick={() => setDeleteTarget(activeItem)}>
                    Xóa ca
                  </button>
                </div>
              </div>

              <div className="psched-coverage-note">
                <strong>Gợi ý vận hành</strong>
                <ul>
                  <li>Giữ lịch đồng bộ với thực tế để tránh mở slot vượt khả năng phục vụ.</li>
                  <li>Nếu nhân sự nghỉ đột xuất, nên tạm ẩn ca trước khi booking mới đổ vào.</li>
                  <li>Ca dài hơn 8 giờ nên được rà lại để đảm bảo phân bổ hợp lý hơn.</li>
                </ul>
              </div>
            </>
          ) : (
            <div className="psched-empty psched-empty--detail">
              <strong>Chưa có ca nào được chọn</strong>
              <p>Hãy chọn một ca bên trái để xem chi tiết hoặc tạo lịch mới.</p>
            </div>
          )}
        </aside>
      </section>

      <section className="psched-panel psched-week-panel">
        <div className="psched-panel__head">
          <div>
            <h2>Độ phủ lịch theo tuần</h2>
            <p>Nhìn nhanh ngày nào đang đủ người và ngày nào nên bổ sung ca.</p>
          </div>
        </div>

        <div className="psched-week-grid">
          {coverage.map((day) => (
            <article key={day.value} className="psched-week-card">
              <span className="psched-week-card__day">{day.short}</span>
              <strong>{day.activeCount}</strong>
              <small>ca đang mở</small>
              <div className="psched-week-card__meta">
                <span>{day.total} tổng ca</span>
                <span>{day.hourCount} giờ</span>
              </div>
            </article>
          ))}
        </div>
      </section>

      <WorkspaceModal
        open={modalOpen}
        onClose={closeModal}
        size="lg"
        title={editingId ? "Chỉnh ca làm việc" : "Thêm ca làm việc"}
        subtitle="Quản lý lịch theo nhân sự để slot booking mở ra đúng khả năng phục vụ thật."
        footer={
          <>
            <button type="button" className="button secondary" onClick={closeModal}>
              Đóng
            </button>
            <button type="submit" form="provider-schedule-form" className="button primary">
              {editingId ? "Lưu thay đổi" : "Tạo ca mới"}
            </button>
          </>
        }
      >
        <form id="provider-schedule-form" className="psched-form" onSubmit={handleSubmit}>
          <div className="psched-form__grid">
            <label>
              <span>Nhân sự</span>
              <select
                value={form.staff_id}
                onChange={(event) => setForm((prev) => ({ ...prev, staff_id: event.target.value }))}
                required
              >
                <option value="">Chọn nhân sự</option>
                {staffOptions.map((staff) => (
                  <option key={staff.id} value={staff.id}>
                    {staff.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>Ngày trong tuần</span>
              <select
                value={form.day_of_week}
                onChange={(event) => setForm((prev) => ({ ...prev, day_of_week: Number(event.target.value) }))}
              >
                {DAYS.map((day) => (
                  <option key={day.value} value={day.value}>
                    {day.label}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>Bắt đầu</span>
              <input
                type="time"
                value={form.start_time}
                onChange={(event) => setForm((prev) => ({ ...prev, start_time: event.target.value }))}
                required
              />
            </label>

            <label>
              <span>Kết thúc</span>
              <input
                type="time"
                value={form.end_time}
                onChange={(event) => setForm((prev) => ({ ...prev, end_time: event.target.value }))}
                required
              />
            </label>
          </div>

          <label className="psched-form__switch">
            <input
              type="checkbox"
              checked={Number(form.is_active) === 1}
              onChange={(event) => setForm((prev) => ({ ...prev, is_active: event.target.checked ? 1 : 0 }))}
            />
            <span>Hiển thị ca này để hệ thống mở slot booking</span>
          </label>
        </form>
      </WorkspaceModal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Xóa ca làm việc"
        description={`Bạn có chắc muốn xóa ca ${deleteTarget?.staff_name || "này"} vào ${deleteTarget ? getDayMeta(deleteTarget.day_of_week).label : ""}?`}
        confirmText="Xóa ca"
      />
    </div>
  );
}
