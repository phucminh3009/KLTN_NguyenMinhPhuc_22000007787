import { useEffect, useState } from "react";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import EmptyState from "../../components/EmptyState";
import SectionIntro from "../../components/SectionIntro";

function formatDateTime(value) {
  if (!value) return "—";
  return new Date(value).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });
}

export default function AdminSupportPage() {
  const [items, setItems] = useState(null);
  const [active, setActive] = useState(null);
  const [messages, setMessages] = useState([]);
  const [reply, setReply] = useState("");
  const [notice, setNotice] = useState("");

  async function load(selectedId = active?.id) {
    const response = await http.get("/admin/support");
    const nextItems = response.data?.items || [];
    setItems(nextItems);
    const picked = nextItems.find((item) => item.id === selectedId) || nextItems[0] || null;
    if (picked) {
      const detail = await http.get(`/admin/support/${picked.id}`);
      setActive(detail.data?.ticket || picked);
      setMessages(detail.data?.messages || []);
    } else {
      setActive(null);
      setMessages([]);
    }
  }

  useEffect(() => {
    load().catch((error) => {
      setItems([]);
      setNotice(error.response?.data?.message || "Không thể tải ticket hỗ trợ.");
    });
  }, []);

  async function sendReply(event) {
    event.preventDefault();
    if (!active?.id) return;
    try {
      const response = await http.post(`/admin/support/${active.id}/messages`, { message: reply });
      setNotice(response.data?.message || "Đã phản hồi ticket.");
      setReply("");
      await load(active.id);
    } catch (error) {
      setNotice(error.response?.data?.message || "Không thể phản hồi ticket.");
    }
  }

  async function updateTicket(status) {
    if (!active?.id) return;
    try {
      const response = await http.put(`/admin/support/${active.id}`, { status });
      setNotice(response.data?.message || "Đã cập nhật ticket.");
      await load(active.id);
    } catch (error) {
      setNotice(error.response?.data?.message || "Không thể cập nhật ticket.");
    }
  }

  if (!items) return <LoadingState />;

  return (
    <div className="stack-list portal-support-page">
      {notice ? <div className={`inline-message ${notice.includes("Không thể") ? "error" : "success"}`}>{notice}</div> : null}
      <section className="card">
        <SectionIntro eyebrow="Support desk" title="Ticket hỗ trợ khách hàng" description="Admin có thể theo dõi toàn bộ luồng hỗ trợ, phản hồi nhanh và chốt trạng thái ticket ngay trong một màn." />
      </section>
      <div className="portal-support-grid">
        <article className="card portal-support-sidebar">
          <h3>Hàng đợi ticket</h3>
          {!items.length ? <EmptyState title="Chưa có ticket" description="Khi khách hàng gửi yêu cầu, ticket sẽ hiển thị tại đây." /> : items.map((item) => (
            <button key={item.id} type="button" className={`portal-ticket-item ${active?.id === item.id ? "active" : ""}`} onClick={() => load(item.id)}>
              <div>
                <strong>{item.subject}</strong>
                <p>{item.customer_name} · {item.business_name || "Nền tảng"}</p>
              </div>
              <div className="portal-ticket-meta">
                <span className={`status-badge ${["resolved", "closed"].includes(item.status) ? "success" : "warning"}`}>{item.status}</span>
                <small>{formatDateTime(item.updated_at)}</small>
              </div>
            </button>
          ))}
        </article>
        <article className="card portal-support-thread">
          {!active ? <EmptyState title="Chọn một ticket" description="Nội dung trao đổi và hành động xử lý sẽ hiện tại đây." /> : (
            <>
              <div className="portal-thread-head">
                <div>
                  <span className="eyebrow">Ticket #{active.id}</span>
                  <h3>{active.subject}</h3>
                  <p>{active.customer_name} · {active.customer_email} · {active.business_name || "Nền tảng"}</p>
                </div>
                <div className="portal-inline-actions">
                  <button type="button" className="button secondary" onClick={() => updateTicket("pending")}>Đang xử lý</button>
                  <button type="button" className="button secondary" onClick={() => updateTicket("resolved")}>Hoàn tất</button>
                  <button type="button" className="button secondary" onClick={() => updateTicket("closed")}>Đóng</button>
                </div>
              </div>
              <div className="portal-thread-list">
                {messages.map((item) => (
                  <article key={item.id} className={`portal-thread-message ${item.sender_role === "ADMIN" ? "mine" : "other"}`}>
                    <strong>{item.sender_name || item.sender_role}</strong>
                    <p>{item.message}</p>
                    <small>{formatDateTime(item.created_at)}</small>
                  </article>
                ))}
              </div>
              <form className="stack-list" onSubmit={sendReply}>
                <textarea className="portal-input" rows="4" placeholder="Nhập phản hồi của quản trị viên" value={reply} onChange={(event) => setReply(event.target.value)} />
                <button type="submit" className="button primary">Gửi phản hồi</button>
              </form>
            </>
          )}
        </article>
      </div>
    </div>
  );
}
