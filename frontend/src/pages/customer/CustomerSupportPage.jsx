import { useEffect, useMemo, useState } from "react";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import EmptyState from "../../components/EmptyState";

const defaultForm = {
  subject: "",
  message: "",
  category: "general",
  priority: "normal",
  business_id: "",
};

const STATUS_META = {
  open: { label: "Đang mở", tone: "warning" },
  pending: { label: "Đang chờ", tone: "warning" },
  resolved: { label: "Đã xử lý", tone: "success" },
  closed: { label: "Đã đóng", tone: "default" },
};

const CATEGORY_LABEL = {
  general: "Tổng quát",
  booking: "Booking",
  payment: "Thanh toán",
  account: "Tài khoản",
};

function formatDateTime(value) {
  if (!value) return "—";
  return new Date(value).toLocaleString("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

function getStatusMeta(status) {
  const key = String(status || "").toLowerCase();
  return STATUS_META[key] || { label: status || "Đang cập nhật", tone: "default" };
}

function getPriorityLabel(priority) {
  const map = {
    low: "Ưu tiên thấp",
    normal: "Bình thường",
    high: "Ưu tiên cao",
  };
  return map[String(priority || "").toLowerCase()] || "Bình thường";
}

function getThreadPreview(ticket, messages) {
  if (!ticket) return null;
  const latest = messages[messages.length - 1];
  if (!latest) return ticket.latest_message || "Chưa có nội dung mới";
  return latest.message || ticket.latest_message || "Chưa có nội dung mới";
}

export default function CustomerSupportPage() {
  const [items, setItems] = useState(null);
  const [active, setActive] = useState(null);
  const [messages, setMessages] = useState([]);
  const [form, setForm] = useState(defaultForm);
  const [reply, setReply] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  async function load(selectedId = active?.id) {
    const response = await http.get("/customer/support");
    const nextItems = response.data?.items || [];
    setItems(nextItems);

    const picked = nextItems.find((item) => item.id === selectedId) || nextItems[0] || null;
    if (!picked) {
      setActive(null);
      setMessages([]);
      return;
    }

    const detail = await http.get(`/customer/support/${picked.id}`);
    setActive(detail.data?.ticket || picked);
    setMessages(detail.data?.messages || []);
  }

  useEffect(() => {
    let mounted = true;
    Promise.resolve()
      .then(() => load())
      .catch((error) => {
        if (!mounted) return;
        setItems([]);
        setNotice(error.response?.data?.message || "Không thể tải trung tâm hỗ trợ.");
      });
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stats = useMemo(() => {
    const source = items || [];
    const openCount = source.filter((item) => ["open", "pending"].includes(String(item.status || "").toLowerCase())).length;
    const resolvedCount = source.filter((item) => ["resolved", "closed"].includes(String(item.status || "").toLowerCase())).length;
    const waitingAdmin = source.filter((item) => {
      const latest = String(item.latest_sender_role || "").toUpperCase();
      return latest === "CUSTOMER" && ["open", "pending"].includes(String(item.status || "").toLowerCase());
    }).length;
    return {
      total: source.length,
      open: openCount,
      resolved: resolvedCount,
      waitingAdmin,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    const source = items || [];
    return source.filter((item) => {
      const matchesStatus = statusFilter === "all" || String(item.status || "").toLowerCase() === statusFilter;
      const text = `${item.subject || ""} ${item.latest_message || ""} ${item.business_name || ""}`.toLowerCase();
      const matchesQuery = !query.trim() || text.includes(query.trim().toLowerCase());
      return matchesStatus && matchesQuery;
    });
  }, [items, query, statusFilter]);

  async function handleCreate(event) {
    event.preventDefault();
    try {
      const response = await http.post("/customer/support", {
        ...form,
        business_id: form.business_id || null,
      });
      setNotice(response.data?.message || "Đã tạo ticket hỗ trợ.");
      setForm(defaultForm);
      await load(response.data?.id);
    } catch (error) {
      setNotice(error.response?.data?.message || "Không thể tạo ticket hỗ trợ.");
    }
  }

  async function handleReply(event) {
    event.preventDefault();
    if (!active?.id || !reply.trim()) return;
    try {
      const response = await http.post(`/customer/support/${active.id}/messages`, { message: reply.trim() });
      setNotice(response.data?.message || "Đã gửi phản hồi.");
      setReply("");
      await load(active.id);
    } catch (error) {
      setNotice(error.response?.data?.message || "Không thể gửi phản hồi.");
    }
  }

  async function handleClose() {
    if (!active?.id) return;
    try {
      const response = await http.put(`/customer/support/${active.id}`, { status: "closed" });
      setNotice(response.data?.message || "Đã đóng ticket.");
      await load(active.id);
    } catch (error) {
      setNotice(error.response?.data?.message || "Không thể cập nhật ticket.");
    }
  }

  if (!items) return <LoadingState />;

  const activeStatus = active ? getStatusMeta(active.status) : null;
  const threadPreview = getThreadPreview(active, messages);

  return (
    <div className="customer-support-clean stack-list">
      {notice ? <div className={`inline-message ${notice.includes("Không thể") ? "error" : "success"}`}>{notice}</div> : null}

      <section className="card customer-support-clean__hero">
        <div className="customer-support-clean__hero-copy">
          <span className="eyebrow">Customer support</span>
          <h2>Trung tâm hỗ trợ gọn hơn, rõ tiến độ hơn và dễ theo dõi phản hồi hơn.</h2>
          <p>
            Gửi yêu cầu hỗ trợ, xem ticket đang mở, theo dõi trao đổi với quản trị viên và giữ toàn bộ lịch sử
            xử lý trong một bố cục sáng, sạch và vừa màn hình hơn.
          </p>

          <div className="customer-support-clean__hero-actions">
            <button type="button" className="button primary" onClick={() => document.getElementById("customer-support-create")?.scrollIntoView({ behavior: "smooth", block: "start" })}>
              Tạo yêu cầu mới
            </button>
            <button type="button" className="button secondary" onClick={() => active && document.getElementById("customer-support-thread")?.scrollIntoView({ behavior: "smooth", block: "start" })}>
              Xem trao đổi hiện tại
            </button>
          </div>
        </div>

        <aside className="card subtle customer-support-clean__summary">
          <div className="customer-support-clean__summary-head">
            <div>
              <span className="eyebrow">Ticket cần chú ý</span>
              <h3>{active?.subject || "Chưa chọn ticket"}</h3>
            </div>
            {activeStatus ? <span className={`status-badge ${activeStatus.tone}`}>{activeStatus.label}</span> : null}
          </div>

          {active ? (
            <>
              <div className="customer-support-clean__summary-grid">
                <div>
                  <small>Chủ đề</small>
                  <strong>{CATEGORY_LABEL[String(active.category || "general").toLowerCase()] || "Tổng quát"}</strong>
                </div>
                <div>
                  <small>Ưu tiên</small>
                  <strong>{getPriorityLabel(active.priority)}</strong>
                </div>
                <div>
                  <small>Cập nhật gần nhất</small>
                  <strong>{formatDateTime(active.updated_at || active.created_at)}</strong>
                </div>
                <div>
                  <small>Điểm xử lý</small>
                  <strong>{active.business_name || "Trung tâm nền tảng"}</strong>
                </div>
              </div>
              <p>{threadPreview}</p>
            </>
          ) : (
            <div className="customer-support-clean__empty-box">Chưa có ticket nào. Hãy tạo yêu cầu đầu tiên nếu bạn cần hỗ trợ.</div>
          )}
        </aside>
      </section>

      <section className="customer-support-clean__stats">
        <article className="customer-support-clean__kpi is-accent">
          <span>Tổng ticket</span>
          <strong>{stats.total}</strong>
          <small>Yêu cầu đã tạo</small>
        </article>
        <article className="customer-support-clean__kpi is-warning">
          <span>Đang mở</span>
          <strong>{stats.open}</strong>
          <small>Cần theo dõi tiếp</small>
        </article>
        <article className="customer-support-clean__kpi is-success">
          <span>Đã xử lý</span>
          <strong>{stats.resolved}</strong>
          <small>Đã có phản hồi rõ</small>
        </article>
        <article className="customer-support-clean__kpi">
          <span>Đang chờ admin</span>
          <strong>{stats.waitingAdmin}</strong>
          <small>Ưu tiên xem trước</small>
        </article>
      </section>

      <section className="customer-support-clean__toolbar card subtle">
        <input
          className="portal-input"
          placeholder="Tìm theo chủ đề hoặc nội dung ticket"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <select className="portal-input" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
          <option value="all">Tất cả trạng thái</option>
          <option value="open">Đang mở</option>
          <option value="pending">Đang chờ</option>
          <option value="resolved">Đã xử lý</option>
          <option value="closed">Đã đóng</option>
        </select>
        <button type="button" className="button secondary" onClick={() => load(active?.id).catch(() => setNotice("Không thể tải lại dữ liệu hỗ trợ."))}>
          Làm mới dữ liệu
        </button>
      </section>

      <div className="customer-support-clean__grid">
        <article id="customer-support-create" className="card customer-support-clean__compose">
          <div className="customer-support-clean__panel-head">
            <div>
              <span className="eyebrow">Tạo ticket</span>
              <h3>Gửi yêu cầu mới</h3>
            </div>
          </div>

          <form className="customer-support-clean__form" onSubmit={handleCreate}>
            <input
              className="portal-input"
              placeholder="Chủ đề hỗ trợ"
              value={form.subject}
              onChange={(event) => setForm((prev) => ({ ...prev, subject: event.target.value }))}
            />
            <div className="customer-support-clean__form-row">
              <select className="portal-input" value={form.category} onChange={(event) => setForm((prev) => ({ ...prev, category: event.target.value }))}>
                <option value="general">Tổng quát</option>
                <option value="booking">Booking</option>
                <option value="payment">Thanh toán</option>
                <option value="account">Tài khoản</option>
              </select>
              <select className="portal-input" value={form.priority} onChange={(event) => setForm((prev) => ({ ...prev, priority: event.target.value }))}>
                <option value="low">Ưu tiên thấp</option>
                <option value="normal">Bình thường</option>
                <option value="high">Ưu tiên cao</option>
              </select>
            </div>
            <input
              className="portal-input"
              placeholder="ID cửa hàng liên quan (nếu có)"
              value={form.business_id}
              onChange={(event) => setForm((prev) => ({ ...prev, business_id: event.target.value }))}
            />
            <textarea
              className="portal-input"
              rows="6"
              placeholder="Mô tả ngắn gọn vấn đề bạn đang gặp"
              value={form.message}
              onChange={(event) => setForm((prev) => ({ ...prev, message: event.target.value }))}
            />
            <button className="button primary" type="submit">Gửi ticket</button>
          </form>

          <div className="customer-support-clean__tips">
            <div>
              <strong>Gửi rõ bối cảnh</strong>
              <p>Nêu mã lịch, thời gian hoặc cửa hàng liên quan để đội hỗ trợ phản hồi nhanh hơn.</p>
            </div>
            <div>
              <strong>Ưu tiên đúng mức</strong>
              <p>Chỉ chọn ưu tiên cao khi ticket ảnh hưởng trực tiếp đến lịch hẹn hoặc thanh toán.</p>
            </div>
          </div>
        </article>

        <article className="card customer-support-clean__tickets">
          <div className="customer-support-clean__panel-head">
            <div>
              <span className="eyebrow">Danh sách ticket</span>
              <h3>Yêu cầu đã gửi</h3>
            </div>
            <span className="customer-support-clean__counter">{filteredItems.length} ticket</span>
          </div>

          {!filteredItems.length ? (
            <EmptyState title="Chưa có ticket phù hợp" description="Thử đổi bộ lọc hoặc tạo yêu cầu mới để bắt đầu trao đổi." />
          ) : (
            <div className="customer-support-clean__ticket-list">
              {filteredItems.map((item) => {
                const meta = getStatusMeta(item.status);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`customer-support-clean__ticket-item ${active?.id === item.id ? "is-active" : ""}`}
                    onClick={() => load(item.id).catch(() => setNotice("Không thể mở ticket này."))}
                  >
                    <div className="customer-support-clean__ticket-copy">
                      <div className="customer-support-clean__ticket-top">
                        <strong>{item.subject || `Ticket #${item.id}`}</strong>
                        <span className={`status-badge ${meta.tone}`}>{meta.label}</span>
                      </div>
                      <p>{item.latest_message || "Đã tạo ticket mới"}</p>
                    </div>
                    <div className="customer-support-clean__ticket-meta">
                      <small>{CATEGORY_LABEL[String(item.category || "general").toLowerCase()] || "Tổng quát"}</small>
                      <small>{formatDateTime(item.updated_at)}</small>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </article>
      </div>

      <section id="customer-support-thread" className="card customer-support-clean__thread-wrap">
        {!active ? (
          <EmptyState title="Chọn một ticket" description="Chi tiết trao đổi sẽ hiện tại đây khi bạn chọn hoặc tạo một ticket." />
        ) : (
          <>
            <div className="customer-support-clean__thread-head">
              <div>
                <span className="eyebrow">Ticket #{active.id}</span>
                <h3>{active.subject}</h3>
                <p>{active.business_name || "Trung tâm nền tảng"} · {formatDateTime(active.created_at)}</p>
              </div>
              <div className="customer-support-clean__thread-actions">
                <span className={`status-badge ${activeStatus?.tone || "default"}`}>{activeStatus?.label || "Đang cập nhật"}</span>
                {String(active.status || "").toLowerCase() !== "closed" ? (
                  <button type="button" className="button secondary" onClick={handleClose}>
                    Đóng ticket
                  </button>
                ) : null}
              </div>
            </div>

            <div className="customer-support-clean__messages">
              {messages.length ? messages.map((item) => (
                <article
                  key={item.id}
                  className={`customer-support-clean__message ${String(item.sender_role || "").toUpperCase() === "CUSTOMER" ? "is-mine" : "is-other"}`}
                >
                  <strong>{item.sender_name || item.sender_role}</strong>
                  <p>{item.message}</p>
                  <small>{formatDateTime(item.created_at)}</small>
                </article>
              )) : <div className="customer-support-clean__empty-box">Chưa có tin nhắn nào trong ticket này.</div>}
            </div>

            {String(active.status || "").toLowerCase() !== "closed" ? (
              <form className="customer-support-clean__reply" onSubmit={handleReply}>
                <textarea
                  className="portal-input"
                  rows="4"
                  placeholder="Nhập phản hồi của bạn"
                  value={reply}
                  onChange={(event) => setReply(event.target.value)}
                />
                <div className="customer-support-clean__reply-actions">
                  <button className="button primary" type="submit">Gửi phản hồi</button>
                </div>
              </form>
            ) : (
              <div className="customer-support-clean__closed-note">Ticket đã đóng. Nếu cần hỗ trợ thêm, bạn có thể tạo ticket mới.</div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
