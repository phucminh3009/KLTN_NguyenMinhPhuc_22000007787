import { useEffect, useMemo, useState } from "react";
import { NavLink } from "react-router-dom";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";

const defaultLeaveForm = { start_date: "", end_date: "", reason: "" };

function formatDateTime(value) {
  if (!value) return "Chưa có dữ liệu";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatDate(value) {
  if (!value) return "Chưa cập nhật";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("vi-VN", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function leaveStatusMeta(status) {
  const key = String(status || "").toLowerCase();
  if (key === "approved") return { label: "Đã duyệt", tone: "success" };
  if (key === "rejected") return { label: "Từ chối", tone: "danger" };
  if (key === "pending") return { label: "Chờ duyệt", tone: "warning" };
  return { label: status || "Đang cập nhật", tone: "default" };
}

function attendanceTone(item) {
  if (item?.check_in_at && item?.check_out_at) return "success";
  if (item?.check_in_at && !item?.check_out_at) return "warning";
  return "default";
}

function durationLabel(start, end) {
  if (!start || !end) return "Chưa đủ dữ liệu";
  const s = new Date(start);
  const e = new Date(end);
  const diffMs = e - s;
  if (!Number.isFinite(diffMs) || diffMs <= 0) return "Chưa đủ dữ liệu";
  const hours = Math.floor(diffMs / 3600000);
  const minutes = Math.round((diffMs % 3600000) / 60000);
  return `${hours}h ${minutes}p`;
}

function buildFallback() {
  const now = new Date();
  return {
    today: {
      attendance_date: now.toISOString().slice(0, 10),
      check_in_at: null,
      check_out_at: null,
      note: "Chưa có dữ liệu trực tiếp từ máy chủ. Bạn vẫn có thể thử chấm công lại.",
    },
    history: [],
    leaveRequests: [],
  };
}

export default function StaffAttendancePage() {
  const [data, setData] = useState(null);
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState("default");
  const [keyword, setKeyword] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [leaveForm, setLeaveForm] = useState(defaultLeaveForm);
  const [selectedLeaveId, setSelectedLeaveId] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  async function load() {
    const response = await http.get("/staff/attendance");
    setData(response.data || buildFallback());
  }

  useEffect(() => {
    let mounted = true;
    load().catch((error) => {
      if (!mounted) return;
      setData(buildFallback());
      setMessage(error.response?.data?.message || "Không thể tải dữ liệu chấm công. Hệ thống đang hiển thị chế độ an toàn.");
      setMessageTone("danger");
    });
    return () => {
      mounted = false;
    };
  }, []);

  const history = data?.history || [];
  const leaveRequests = data?.leaveRequests || [];
  const today = data?.today || buildFallback().today;

  const stats = useMemo(() => {
    const completedDays = history.filter((item) => item.check_in_at && item.check_out_at).length;
    const openShifts = history.filter((item) => item.check_in_at && !item.check_out_at).length;
    const pendingLeave = leaveRequests.filter((item) => String(item.status || "").toLowerCase() === "pending").length;

    return [
      {
        label: "Ngày đã chấm công",
        value: history.length,
        hint: "Lịch sử ghi nhận gần đây",
        tone: "info",
      },
      {
        label: "Ca đã hoàn tất",
        value: completedDays,
        hint: "Đã có đủ check-in và check-out",
        tone: "success",
      },
      {
        label: "Ca đang mở",
        value: openShifts,
        hint: "Cần check-out để chốt công",
        tone: "warning",
      },
      {
        label: "Yêu cầu nghỉ",
        value: pendingLeave,
        hint: "Đang chờ cửa hàng phản hồi",
        tone: "default",
      },
    ];
  }, [history, leaveRequests]);

  const filteredHistory = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return history.filter((item) => {
      if (!q) return true;
      const haystack = [item.attendance_date, item.note, item.check_in_at, item.check_out_at].filter(Boolean).join(" ").toLowerCase();
      return haystack.includes(q);
    });
  }, [history, keyword]);

  const filteredLeaves = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return [...leaveRequests]
      .filter((item) => {
        if (statusFilter !== "all" && String(item.status || "").toLowerCase() !== statusFilter) return false;
        if (!q) return true;
        const haystack = [item.start_date, item.end_date, item.reason, item.review_note, item.status].filter(Boolean).join(" ").toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => new Date(b.start_date || 0) - new Date(a.start_date || 0));
  }, [leaveRequests, keyword, statusFilter]);

  useEffect(() => {
    if (!filteredLeaves.length) {
      setSelectedLeaveId(null);
      return;
    }
    if (!filteredLeaves.some((item) => item.id === selectedLeaveId)) {
      setSelectedLeaveId(filteredLeaves[0].id);
    }
  }, [filteredLeaves, selectedLeaveId]);

  const selectedLeave = filteredLeaves.find((item) => item.id === selectedLeaveId) || filteredLeaves[0] || null;

  async function postAction(endpoint, payload = {}, successMessage) {
    try {
      setActionLoading(true);
      const response = await http.post(endpoint, payload);
      await load();
      setMessage(successMessage || response.data?.message || "Đã cập nhật dữ liệu.");
      setMessageTone("success");
    } catch (error) {
      setMessage(error.response?.data?.message || "Không thể cập nhật dữ liệu. Vui lòng thử lại.");
      setMessageTone("danger");
    } finally {
      setActionLoading(false);
    }
  }

  async function submitLeave(event) {
    event.preventDefault();
    await postAction("/staff/leave-requests", leaveForm, "Đã gửi yêu cầu nghỉ phép.");
    setLeaveForm(defaultLeaveForm);
  }

  if (!data && !message) return <LoadingState label="Đang tải dữ liệu chấm công..." />;

  return (
    <div className="staff-attendance-clean stack-list">
      {message ? <div className={`staff-attendance-clean__alert ${messageTone}`}>{message}</div> : null}

      <section className="card staff-attendance-clean__hero">
        <div className="staff-attendance-clean__hero-copy">
          <span className="eyebrow">Attendance</span>
          <h2>Chấm công và gửi nghỉ phép theo cách gọn hơn, rõ trạng thái hơn và đủ dùng cho vận hành thật.</h2>
          <p>
            Bạn có thể check-in, check-out, theo dõi lịch sử làm việc và gửi yêu cầu nghỉ ngay trong cùng một màn hình,
            không cần đổi qua nhiều khu vực rời rạc.
          </p>

          <div className="staff-attendance-clean__hero-actions">
            <button
              type="button"
              className="button primary"
              disabled={actionLoading}
              onClick={() => postAction("/staff/attendance/check-in", {}, "Đã check-in thành công.")}
            >
              Check-in ngay
            </button>
            <button
              type="button"
              className="button secondary"
              disabled={actionLoading}
              onClick={() => postAction("/staff/attendance/check-out", {}, "Đã check-out thành công.")}
            >
              Check-out
            </button>
            <NavLink to="/staff/schedules" className="button ghost">Xem lịch làm việc</NavLink>
          </div>
        </div>

        <aside className="staff-attendance-clean__hero-panel">
          <div className="staff-attendance-clean__panel-head">
            <div>
              <span className="eyebrow">Ca hiện tại</span>
              <h3>{formatDate(today.attendance_date)}</h3>
            </div>
            <span className={`staff-attendance-clean__status ${attendanceTone(today)}`}>
              {today.check_in_at && today.check_out_at ? "Đã hoàn tất" : today.check_in_at ? "Đang trong ca" : "Chưa check-in"}
            </span>
          </div>

          <div className="staff-attendance-clean__panel-grid">
            <div>
              <small>Check-in</small>
              <strong>{formatDateTime(today.check_in_at)}</strong>
            </div>
            <div>
              <small>Check-out</small>
              <strong>{formatDateTime(today.check_out_at)}</strong>
            </div>
          </div>

          <div className="staff-attendance-clean__highlight-block">
            <small>Tổng thời lượng</small>
            <strong>{durationLabel(today.check_in_at, today.check_out_at)}</strong>
            <p>{today.note || "Lịch sử trong ngày sẽ được đồng bộ tự động sau mỗi thao tác chấm công."}</p>
          </div>
        </aside>
      </section>

      <section className="staff-attendance-clean__stats-grid">
        {stats.map((item) => (
          <article key={item.label} className={`card staff-attendance-clean__stat-card ${item.tone}`}>
            <span>{item.label}</span>
            <strong>{item.value}</strong>
            <small>{item.hint}</small>
          </article>
        ))}
      </section>

      <section className="card staff-attendance-clean__filters">
        <div className="staff-attendance-clean__filters-head">
          <div>
            <span className="eyebrow">Tra cứu nhanh</span>
            <h3>Tìm lịch sử chấm công hoặc yêu cầu nghỉ theo từ khóa và trạng thái</h3>
          </div>
          <div className="staff-attendance-clean__record-badge">{filteredHistory.length} dòng công • {filteredLeaves.length} yêu cầu</div>
        </div>

        <div className="staff-attendance-clean__filters-grid">
          <label>
            <span>Tìm kiếm</span>
            <input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="Ngày, lý do nghỉ, ghi chú hoặc trạng thái"
            />
          </label>

          <label>
            <span>Trạng thái nghỉ phép</span>
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
              <option value="all">Tất cả</option>
              <option value="pending">Chờ duyệt</option>
              <option value="approved">Đã duyệt</option>
              <option value="rejected">Từ chối</option>
            </select>
          </label>
        </div>
      </section>

      <section className="staff-attendance-clean__content-grid">
        <div className="stack-list">
          <article className="card staff-attendance-clean__list-card">
            <div className="staff-attendance-clean__section-head">
              <div>
                <span className="eyebrow">Lịch sử chấm công</span>
                <h3>Theo dõi các mốc check-in và check-out gần nhất</h3>
              </div>
            </div>

            <div className="staff-attendance-clean__timeline">
              {filteredHistory.length ? (
                filteredHistory.map((item) => (
                  <article key={item.id || `${item.attendance_date}-${item.check_in_at || "none"}`} className={`staff-attendance-clean__timeline-item ${attendanceTone(item)}`}>
                    <div className="staff-attendance-clean__timeline-main">
                      <strong>{formatDate(item.attendance_date)}</strong>
                      <p>{item.note || "Không có ghi chú thêm cho ngày này."}</p>
                    </div>
                    <div className="staff-attendance-clean__timeline-meta">
                      <div>
                        <small>Check-in</small>
                        <strong>{formatDateTime(item.check_in_at)}</strong>
                      </div>
                      <div>
                        <small>Check-out</small>
                        <strong>{formatDateTime(item.check_out_at)}</strong>
                      </div>
                    </div>
                  </article>
                ))
              ) : (
                <div className="staff-attendance-clean__empty">Chưa có dữ liệu chấm công phù hợp với bộ lọc hiện tại.</div>
              )}
            </div>
          </article>

          <article className="card staff-attendance-clean__list-card">
            <div className="staff-attendance-clean__section-head">
              <div>
                <span className="eyebrow">Yêu cầu nghỉ phép</span>
                <h3>Danh sách yêu cầu đã gửi và phản hồi từ cửa hàng</h3>
              </div>
            </div>

            <div className="staff-attendance-clean__leave-list">
              {filteredLeaves.length ? (
                filteredLeaves.map((item) => {
                  const meta = leaveStatusMeta(item.status);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`staff-attendance-clean__leave-item ${selectedLeave?.id === item.id ? "is-active" : ""}`}
                      onClick={() => setSelectedLeaveId(item.id)}
                    >
                      <div>
                        <strong>{formatDate(item.start_date)} → {formatDate(item.end_date)}</strong>
                        <p>{item.reason || "Chưa có lý do."}</p>
                      </div>
                      <span className={`staff-attendance-clean__badge ${meta.tone}`}>{meta.label}</span>
                    </button>
                  );
                })
              ) : (
                <div className="staff-attendance-clean__empty">Chưa có yêu cầu nghỉ phép phù hợp với bộ lọc hiện tại.</div>
              )}
            </div>
          </article>
        </div>

        <div className="stack-list">
          <article className="card staff-attendance-clean__detail-card">
            <div className="staff-attendance-clean__section-head">
              <div>
                <span className="eyebrow">Gửi nghỉ phép</span>
                <h3>Tạo yêu cầu mới ngay trong portal</h3>
              </div>
            </div>

            <form className="staff-attendance-clean__leave-form" onSubmit={submitLeave}>
              <div className="staff-attendance-clean__form-grid">
                <label>
                  <span>Từ ngày</span>
                  <input
                    type="date"
                    value={leaveForm.start_date}
                    onChange={(event) => setLeaveForm((prev) => ({ ...prev, start_date: event.target.value }))}
                    required
                  />
                </label>
                <label>
                  <span>Đến ngày</span>
                  <input
                    type="date"
                    value={leaveForm.end_date}
                    onChange={(event) => setLeaveForm((prev) => ({ ...prev, end_date: event.target.value }))}
                    required
                  />
                </label>
              </div>

              <label>
                <span>Lý do nghỉ</span>
                <textarea
                  rows="5"
                  value={leaveForm.reason}
                  onChange={(event) => setLeaveForm((prev) => ({ ...prev, reason: event.target.value }))}
                  placeholder="Mô tả ngắn lý do để cửa hàng duyệt nhanh hơn"
                  required
                />
              </label>

              <button className="button primary" type="submit" disabled={actionLoading}>
                Gửi yêu cầu nghỉ phép
              </button>
            </form>
          </article>

          <article className="card staff-attendance-clean__detail-card">
            <div className="staff-attendance-clean__section-head">
              <div>
                <span className="eyebrow">Chi tiết yêu cầu</span>
                <h3>{selectedLeave ? "Yêu cầu đang chọn" : "Chưa có yêu cầu nào"}</h3>
              </div>
            </div>

            {selectedLeave ? (
              <div className="staff-attendance-clean__detail-body">
                <div className="staff-attendance-clean__detail-row">
                  <span>Thời gian</span>
                  <strong>{formatDate(selectedLeave.start_date)} → {formatDate(selectedLeave.end_date)}</strong>
                </div>
                <div className="staff-attendance-clean__detail-row">
                  <span>Trạng thái</span>
                  <strong className={`staff-attendance-clean__badge ${leaveStatusMeta(selectedLeave.status).tone}`}>{leaveStatusMeta(selectedLeave.status).label}</strong>
                </div>
                <div className="staff-attendance-clean__detail-row is-block">
                  <span>Lý do</span>
                  <p>{selectedLeave.reason || "Chưa có nội dung."}</p>
                </div>
                <div className="staff-attendance-clean__detail-row is-block">
                  <span>Phản hồi từ cửa hàng</span>
                  <p>{selectedLeave.review_note || "Chưa có phản hồi. Bạn sẽ thấy cập nhật tại đây ngay khi cửa hàng xử lý."}</p>
                </div>
              </div>
            ) : (
              <div className="staff-attendance-clean__empty">Chọn một yêu cầu nghỉ phép để xem chi tiết ở đây.</div>
            )}
          </article>
        </div>
      </section>
    </div>
  );
}
