import { useEffect, useMemo, useRef, useState } from "react";
import { getStoredUser } from "../app/auth";
import { http } from "../api/http";
import { DEFAULT_IMAGE_PLACEHOLDER, resolveAssetUrl, uploadImageFile } from "../utils/uploads";
import LoadingState from "./LoadingState";
import EmptyState from "./EmptyState";
import "./PortalMessageCenter.css";

const MODE_COPY = {
  customer: {
    eyebrow: "Liên hệ booking",
    title: "Chỉ chat với chủ cửa hàng và nhân sự đang xử lý lịch của bạn.",
    description: "Khi lịch còn hiệu lực, bạn có thể trao đổi trực tiếp với đối tác và đúng nhân sự được gán cho booking đó. Khi dịch vụ đã hoàn tất hoặc bị hủy, cuộc trò chuyện sẽ tự ẩn khỏi danh sách.",
  },
  provider: {
    eyebrow: "Tin nhắn vận hành",
    title: "Trao đổi trực tiếp với khách đang có booking, admin và nhân sự nội bộ.",
    description: "Đối tác chỉ giữ các hội thoại còn cần vận hành: khách có lịch đang hoạt động, admin và đội ngũ nhân sự của cửa hàng.",
  },
  staff: {
    eyebrow: "Trao đổi được phân công",
    title: "Staff chỉ chat với chủ cửa hàng và đúng khách hàng được giao xử lý.",
    description: "Bạn sẽ chỉ nhìn thấy những khách thuộc booking đang hoạt động và được phân công trực tiếp cho mình. Khi booking hoàn tất hoặc bị hủy, luồng chat sẽ tự ẩn.",
  },
  admin: {
    eyebrow: "Điều phối đối tác",
    title: "Admin chỉ cần trao đổi với đối tác.",
    description: "Khung chat admin được rút gọn để tập trung xử lý với chủ cửa hàng, không mở chat trực tiếp với staff hoặc khách hàng.",
  },
};

const ROLE_OPTIONS = [
  { value: "all", label: "Tất cả vai trò" },
  { value: "ADMIN", label: "Admin" },
  { value: "PARTNER", label: "Đối tác" },
  { value: "STAFF", label: "Nhân sự" },
  { value: "CUSTOMER", label: "Khách hàng" },
];

const MODE_ROLE_FILTERS = {
  customer: ["all", "PARTNER", "STAFF"],
  provider: ["all", "ADMIN", "CUSTOMER", "STAFF"],
  staff: ["all", "PARTNER", "CUSTOMER"],
  admin: ["all", "PARTNER"],
};

const MODE_BOOKING_LINK = {
  customer: "/customer/bookings",
  provider: "/provider/bookings",
  staff: "/staff/bookings",
  admin: "/admin/bookings",
};

function formatDateTime(value) {
  if (!value) return "—";
  return new Date(value).toLocaleString("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
  });
}

function getConversationPreview(item) {
  if (item?.latest_message) return String(item.latest_message).slice(0, 120);
  if (item?.latest_image_url) return "Đã gửi một ảnh";
  return "Chưa có nội dung mới.";
}

function getRoleTone(role) {
  const key = String(role || "").toUpperCase();
  if (key === "ADMIN") return "danger";
  if (key === "PARTNER") return "brand";
  if (key === "STAFF") return "success";
  return "default";
}

function getCounterpartLabel(counterpart) {
  if (!counterpart) return "Liên hệ";
  return [counterpart.role_label, counterpart.business_name || counterpart.specialty].filter(Boolean).join(" · ");
}

export default function PortalMessageCenter({ mode = "customer" }) {
  const copy = MODE_COPY[mode] || MODE_COPY.customer;
  const currentUserId = Number(getStoredUser()?.id || 0);
  const activeIdRef = useRef(null);
  const replyImageInputRef = useRef(null);
  const composeImageInputRef = useRef(null);

  const [contacts, setContacts] = useState(null);
  const [conversations, setConversations] = useState(null);
  const [activeId, setActiveId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [notice, setNotice] = useState("");
  const [noticeTone, setNoticeTone] = useState("success");
  const [contactQuery, setContactQuery] = useState("");
  const [threadQuery, setThreadQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [draftRecipientId, setDraftRecipientId] = useState("");
  const [draftMessage, setDraftMessage] = useState("");
  const [reply, setReply] = useState("");
  const [sending, setSending] = useState(false);
  const [uploadingReplyImage, setUploadingReplyImage] = useState(false);
  const [uploadingComposeImage, setUploadingComposeImage] = useState(false);
  const [replyImageUrl, setReplyImageUrl] = useState("");
  const [composeImageUrl, setComposeImageUrl] = useState("");

  function showNotice(message, tone = "success") {
    setNotice(message);
    setNoticeTone(tone);
  }

  async function loadConversations(selectedId = activeIdRef.current) {
    const response = await http.get("/chat/conversations");
    const items = response.data?.items || [];
    const normalizedSelectedId = Number(selectedId || 0);
    const pickedId = items.some((item) => Number(item.id) === normalizedSelectedId)
      ? normalizedSelectedId
      : (items[0]?.id || null);
    setConversations(items);
    return { items, pickedId };
  }

  async function loadDetail(conversationId) {
    if (!conversationId) {
      setDetail(null);
      return null;
    }
    const detailResponse = await http.get(`/chat/conversations/${conversationId}`);
    setDetail(detailResponse.data || null);
    await http.post(`/chat/conversations/${conversationId}/read`).catch(() => null);
    return detailResponse.data || null;
  }

  async function loadAll(selectedId = activeIdRef.current) {
    const [contactsResponse, conversationsState] = await Promise.all([http.get("/chat/contacts"), loadConversations(selectedId)]);
    const nextContacts = contactsResponse.data?.items || [];
    setContacts(nextContacts);
    const pickedId = conversationsState.pickedId;
    setActiveId(pickedId);
    activeIdRef.current = pickedId;
    await loadDetail(pickedId);
    const refreshResponse = await http.get("/chat/conversations");
    setConversations(refreshResponse.data?.items || []);
  }

  const allowedRoleFilters = MODE_ROLE_FILTERS[mode] || MODE_ROLE_FILTERS.customer;

  const visibleRoleOptions = ROLE_OPTIONS.filter((option) => allowedRoleFilters.includes(option.value));

  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);

  useEffect(() => {
    if (!allowedRoleFilters.includes(roleFilter)) {
      setRoleFilter("all");
    }
  }, [allowedRoleFilters, roleFilter]);

  useEffect(() => {
    let mounted = true;
    Promise.resolve()
      .then(() => loadAll())
      .catch((error) => {
        if (!mounted) return;
        setContacts([]);
        setConversations([]);
        setDetail(null);
        showNotice(error?.response?.data?.message || "Không thể tải trung tâm tin nhắn.", "error");
      });

    const timer = window.setInterval(() => {
      if (!mounted) return;
      loadAll(activeIdRef.current).catch(() => null);
    }, 25000);

    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, []);

  const filteredContacts = useMemo(() => {
    const source = contacts || [];
    return source.filter((item) => {
      const matchesRole = roleFilter === "all" || String(item.role || "").toUpperCase() === roleFilter;
      const text = `${item.name || ""} ${item.email || ""} ${item.business_name || ""} ${item.role_label || ""}`.toLowerCase();
      const matchesQuery = !contactQuery.trim() || text.includes(contactQuery.trim().toLowerCase());
      return matchesRole && matchesQuery;
    });
  }, [contacts, roleFilter, contactQuery]);

  const filteredThreads = useMemo(() => {
    const source = conversations || [];
    return source.filter((item) => {
      const counterpart = item.counterpart || {};
      const bookingSummary = item.booking_summary || {};
      const text = `${counterpart.name || ""} ${counterpart.business_name || ""} ${item.latest_message || ""} ${bookingSummary.service_title || ""}`.toLowerCase();
      return !threadQuery.trim() || text.includes(threadQuery.trim().toLowerCase());
    });
  }, [conversations, threadQuery]);

  const stats = useMemo(() => {
    const threads = conversations || [];
    return {
      totalThreads: threads.length,
      unreadThreads: threads.filter((item) => Number(item.unread_count || 0) > 0).length,
      pinnedThreads: threads.filter((item) => Number(item.is_pinned || 0) === 1).length,
      totalContacts: (contacts || []).length,
      recentContacts: filteredContacts.slice(0, 4),
    };
  }, [contacts, conversations, filteredContacts]);

  async function openThread(conversationId) {
    try {
      setActiveId(conversationId);
      activeIdRef.current = conversationId;
      await loadDetail(conversationId);
      const conversationsResponse = await http.get("/chat/conversations");
      setConversations(conversationsResponse.data?.items || []);
    } catch (error) {
      showNotice(error?.response?.data?.message || "Không thể mở cuộc trò chuyện này.", "error");
    }
  }

  async function uploadChatImage(file, target = "reply") {
    if (!file) return;
    const setUploading = target === "reply" ? setUploadingReplyImage : setUploadingComposeImage;
    const setImageUrl = target === "reply" ? setReplyImageUrl : setComposeImageUrl;
    try {
      setUploading(true);
      const uploaded = await uploadImageFile(file, "content");
      const nextUrl = uploaded.url || uploaded.relative_url || "";
      setImageUrl(nextUrl);
      showNotice("Đã tải ảnh vào khung chat. Bạn có thể gửi ngay hoặc thêm mô tả ngắn.");
    } catch (error) {
      showNotice(error?.response?.data?.message || error?.message || "Không thể tải ảnh cho cuộc trò chuyện.", "error");
    } finally {
      setUploading(false);
      if (target === "reply" && replyImageInputRef.current) replyImageInputRef.current.value = "";
      if (target === "compose" && composeImageInputRef.current) composeImageInputRef.current.value = "";
    }
  }

  async function handleStartConversation(event) {
    event.preventDefault();
    if (!draftRecipientId || (!draftMessage.trim() && !composeImageUrl)) return;
    const openingMessage = draftMessage.trim() || (composeImageUrl ? "Ảnh đính kèm" : "");
    setSending(true);
    try {
      const response = await http.post("/chat/conversations", {
        recipient_user_id: Number(draftRecipientId),
        message: openingMessage,
      });
      const newConversationId = response.data?.conversation?.id || null;
      if (newConversationId && composeImageUrl) {
        await http.post(`/chat/conversations/${newConversationId}/messages`, {
          message: draftMessage.trim() ? "Ảnh đính kèm" : "",
          image_url: composeImageUrl,
        });
      }
      showNotice(response.data?.message || "Đã tạo cuộc trò chuyện mới.");
      setDraftMessage("");
      setComposeImageUrl("");
      await loadAll(newConversationId);
    } catch (error) {
      showNotice(error?.response?.data?.message || "Không thể bắt đầu cuộc trò chuyện.", "error");
    } finally {
      setSending(false);
    }
  }

  async function handleReply(event) {
    event.preventDefault();
    if (!activeId || (!reply.trim() && !replyImageUrl)) return;
    setSending(true);
    try {
      const response = await http.post(`/chat/conversations/${activeId}/messages`, {
        message: reply.trim(),
        image_url: replyImageUrl || undefined,
      });
      showNotice(response.data?.message || "Đã gửi tin nhắn.");
      setReply("");
      setReplyImageUrl("");
      await openThread(activeId);
    } catch (error) {
      showNotice(error?.response?.data?.message || "Không thể gửi tin nhắn.", "error");
    } finally {
      setSending(false);
    }
  }

  async function handlePin(conversationId) {
    if (!conversationId) return;
    try {
      const response = await http.post(`/chat/conversations/${conversationId}/pin`);
      showNotice(response.data?.message || "Đã cập nhật trạng thái ghim.");
      await loadAll(conversationId);
    } catch (error) {
      showNotice(error?.response?.data?.message || "Không thể cập nhật trạng thái ghim.", "error");
    }
  }

  if (!contacts || !conversations) return <LoadingState label="Đang tải trung tâm tin nhắn..." />;

  const activeConversation = detail?.conversation || null;
  const activeMessages = detail?.messages || [];
  const activeCounterpart = activeConversation?.counterpart || null;
  const bookingSummary = activeConversation?.booking_summary || null;

  return (
    <div className="stack-list portal-chat-center">
      {notice ? <div className={`inline-message ${noticeTone === "error" ? "error" : "success"}`}>{notice}</div> : null}

      <section className="card portal-chat-center__hero">
        <div className="portal-chat-center__hero-copy">
          <span className="eyebrow">{copy.eyebrow}</span>
          <h2>{copy.title}</h2>
          <p>{copy.description}</p>
          <div className="portal-chat-center__hero-actions">
            {stats.recentContacts.map((item) => (
              <button
                key={item.id}
                type="button"
                className="button secondary button-compact"
                onClick={() => setDraftRecipientId(String(item.id))}
              >
                Nhắn {item.name?.split(" ").slice(-1)[0] || item.name}
              </button>
            ))}
          </div>
        </div>

        <aside className="portal-chat-center__hero-stats">
          <article className="portal-chat-center__metric is-brand">
            <span>Cuộc trò chuyện</span>
            <strong>{stats.totalThreads}</strong>
            <small>Luồng chat đang lưu</small>
          </article>
          <article className="portal-chat-center__metric is-warning">
            <span>Chưa đọc</span>
            <strong>{stats.unreadThreads}</strong>
            <small>Cần phản hồi sớm</small>
          </article>
          <article className="portal-chat-center__metric">
            <span>Đã ghim</span>
            <strong>{stats.pinnedThreads}</strong>
            <small>Luồng quan trọng</small>
          </article>
        </aside>
      </section>

      <div className="portal-chat-center__layout">
        <section className="card portal-chat-center__compose">
          <div className="portal-chat-center__panel-head">
            <div>
              <span className="eyebrow">Bắt đầu trao đổi</span>
              <h3>Tạo cuộc trò chuyện mới</h3>
            </div>
          </div>

          <div className="portal-chat-center__filters">
            <input
              className="portal-input"
              placeholder="Tìm liên hệ theo tên, email, cửa hàng"
              value={contactQuery}
              onChange={(event) => setContactQuery(event.target.value)}
            />
            <select className="portal-input" value={roleFilter} onChange={(event) => setRoleFilter(event.target.value)}>
              {visibleRoleOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </div>

          <form className="portal-chat-center__compose-form" onSubmit={handleStartConversation}>
            <select
              className="portal-input"
              value={draftRecipientId}
              onChange={(event) => setDraftRecipientId(event.target.value)}
            >
              <option value="">Chọn người cần liên hệ</option>
              {filteredContacts.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · {item.role_label}{item.business_name ? ` · ${item.business_name}` : ""}
                </option>
              ))}
            </select>
            <textarea
              className="portal-input"
              rows={4}
              placeholder="Nhập tin nhắn mở đầu hoặc gửi ảnh để bắt đầu trao đổi..."
              value={draftMessage}
              onChange={(event) => setDraftMessage(event.target.value)}
            />

            {composeImageUrl ? (
              <div className="portal-chat-center__image-preview">
                <img src={resolveAssetUrl(composeImageUrl, DEFAULT_IMAGE_PLACEHOLDER)} alt="Ảnh chuẩn bị gửi" />
                <button type="button" className="button secondary button-compact" onClick={() => setComposeImageUrl("")}>Bỏ ảnh</button>
              </div>
            ) : null}

            <div className="portal-chat-center__reply-actions">
              <div className="portal-chat-center__upload-actions">
                <input
                  ref={composeImageInputRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(event) => uploadChatImage(event.target.files?.[0], "compose")}
                />
                <button type="button" className="button secondary button-compact" onClick={() => composeImageInputRef.current?.click()}>
                  {uploadingComposeImage ? "Đang tải ảnh..." : "Đính kèm ảnh"}
                </button>
              </div>
              <button type="submit" className="button primary" disabled={sending || !draftRecipientId || (!draftMessage.trim() && !composeImageUrl)}>
                {sending ? "Đang gửi..." : "Bắt đầu chat"}
              </button>
            </div>
          </form>

          <div className="portal-chat-center__contacts">
            {filteredContacts.length ? filteredContacts.slice(0, 8).map((item) => (
              <button
                key={item.id}
                type="button"
                className={`portal-chat-center__contact-chip ${draftRecipientId === String(item.id) ? "is-active" : ""}`}
                onClick={() => setDraftRecipientId(String(item.id))}
              >
                <strong>{item.name}</strong>
                <span>{item.role_label}{item.business_name ? ` · ${item.business_name}` : ""}</span>
              </button>
            )) : <EmptyState title="Không có liên hệ phù hợp" description="Hãy đổi bộ lọc hoặc thử từ khóa khác." />}
          </div>
        </section>

        <section className="card portal-chat-center__threads">
          <div className="portal-chat-center__panel-head">
            <div>
              <span className="eyebrow">Hộp thư</span>
              <h3>Luồng trao đổi gần đây</h3>
            </div>
            <span className="portal-chat-center__counter">{filteredThreads.length} cuộc trò chuyện</span>
          </div>

          <input
            className="portal-input"
            placeholder="Tìm theo người liên hệ hoặc nội dung gần nhất"
            value={threadQuery}
            onChange={(event) => setThreadQuery(event.target.value)}
          />

          <div className="portal-chat-center__thread-list">
            {filteredThreads.length ? filteredThreads.map((item) => {
              const counterpart = item.counterpart || {};
              const itemBooking = item.booking_summary || null;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`portal-chat-center__thread-item ${activeId === item.id ? "is-active" : ""}`}
                  onClick={() => openThread(item.id)}
                >
                  <div className="portal-chat-center__thread-head">
                    <div>
                      <strong>{counterpart.name || "Cuộc trò chuyện"}</strong>
                      <div className="portal-chat-center__thread-badges">
                        <span className={`status-badge ${getRoleTone(counterpart.role)}`}>{counterpart.role_label || "Liên hệ"}</span>
                        {Number(item.is_pinned || 0) === 1 ? <span className="status-badge brand">Đã ghim</span> : null}
                      </div>
                    </div>
                    {Number(item.unread_count || 0) > 0 ? <span className="portal-chat-center__unread-dot">{item.unread_count}</span> : null}
                  </div>
                  <p>{getConversationPreview(item)}</p>
                  {itemBooking ? <small className="portal-chat-center__booking-line">#{itemBooking.reference_code} · {itemBooking.service_title}</small> : null}
                  <div className="portal-chat-center__thread-meta">
                    <span>{counterpart.business_name || counterpart.email || "Nền tảng Lịch Hẹn Số"}</span>
                    <small>{formatDateTime(item.latest_message_at)}</small>
                  </div>
                </button>
              );
            }) : <EmptyState title="Chưa có cuộc trò chuyện nào" description="Hãy chọn một liên hệ bên trái để bắt đầu." />}
          </div>
        </section>

        <section className="card portal-chat-center__detail">
          {activeConversation && activeCounterpart ? (
            <>
              <div className="portal-chat-center__panel-head portal-chat-center__detail-head">
                <div>
                  <span className="eyebrow">Đang trao đổi với</span>
                  <h3>{activeCounterpart.name}</h3>
                  <p>{getCounterpartLabel(activeCounterpart)}</p>
                </div>
                <div className="portal-chat-center__detail-meta">
                  <span className={`status-badge ${getRoleTone(activeCounterpart.role)}`}>{activeCounterpart.role_label}</span>
                  <small>Cập nhật {formatDateTime(activeConversation.latest_message_at)}</small>
                </div>
              </div>

              {bookingSummary ? (
                <div className="portal-chat-center__booking-card">
                  <div>
                    <span className="eyebrow small">Booking liên quan</span>
                    <strong>{bookingSummary.service_title || "Lịch hẹn"}</strong>
                    <p>
                      {bookingSummary.reference_code ? `#${bookingSummary.reference_code}` : ""}
                      {bookingSummary.booking_date ? ` · ${bookingSummary.booking_date}` : ""}
                      {bookingSummary.start_time ? ` · ${String(bookingSummary.start_time).slice(0, 5)}` : ""}
                    </p>
                  </div>
                  <div className="portal-chat-center__booking-card-actions">
                    <span className={`status-badge ${bookingSummary.status === "completed" ? "success" : bookingSummary.status === "cancelled" ? "danger" : "brand"}`}>
                      {bookingSummary.status || "Đang xử lý"}
                    </span>
                    <a className="button secondary button-compact" href={MODE_BOOKING_LINK[mode] || MODE_BOOKING_LINK.customer}>Mở lịch liên quan</a>
                  </div>
                </div>
              ) : null}

              <div className="portal-chat-center__messages">
                {activeMessages.length ? activeMessages.map((item) => {
                  const isMine = Number(item.sender_user_id) === currentUserId;
                  return (
                    <article key={item.id} className={`portal-chat-center__message ${isMine ? "is-mine" : "is-other"}`}>
                      <div className="portal-chat-center__message-bubble">
                        <strong>{isMine ? "Bạn" : item.sender_name || activeCounterpart.name}</strong>
                        {item.message ? <p>{item.message}</p> : null}
                        {item.image_url ? (
                          <a className="portal-chat-center__message-image" href={resolveAssetUrl(item.image_url, DEFAULT_IMAGE_PLACEHOLDER)} target="_blank" rel="noreferrer">
                            <img src={resolveAssetUrl(item.image_url, DEFAULT_IMAGE_PLACEHOLDER)} alt="Ảnh đính kèm" />
                          </a>
                        ) : null}
                        <small>{formatDateTime(item.created_at)}</small>
                      </div>
                    </article>
                  );
                }) : <EmptyState title="Chưa có tin nhắn" description="Hãy gửi phản hồi đầu tiên để bắt đầu trao đổi." />}
              </div>

              <form className="portal-chat-center__reply" onSubmit={handleReply}>
                <textarea
                  className="portal-input"
                  rows={4}
                  placeholder="Nhập phản hồi của bạn hoặc đính kèm ảnh..."
                  value={reply}
                  onChange={(event) => setReply(event.target.value)}
                />

                {replyImageUrl ? (
                  <div className="portal-chat-center__image-preview is-inline">
                    <img src={resolveAssetUrl(replyImageUrl, DEFAULT_IMAGE_PLACEHOLDER)} alt="Ảnh trả lời" />
                    <button type="button" className="button secondary button-compact" onClick={() => setReplyImageUrl("")}>Bỏ ảnh</button>
                  </div>
                ) : null}

                <div className="portal-chat-center__reply-actions">
                  <div className="portal-chat-center__upload-actions">
                    <input
                      ref={replyImageInputRef}
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(event) => uploadChatImage(event.target.files?.[0], "reply")}
                    />
                    <button type="button" className="button secondary button-compact" onClick={() => replyImageInputRef.current?.click()}>
                      {uploadingReplyImage ? "Đang tải ảnh..." : "Đính kèm ảnh"}
                    </button>
                    <button type="button" className="button secondary button-compact" onClick={() => handlePin(activeConversation.id)}>
                      {Number(activeConversation.is_pinned || 0) === 1 ? "Bỏ ghim" : "Ghim hội thoại"}
                    </button>
                  </div>
                  <button type="submit" className="button primary" disabled={sending || (!reply.trim() && !replyImageUrl)}>
                    {sending ? "Đang gửi..." : "Gửi tin nhắn"}
                  </button>
                </div>
              </form>
            </>
          ) : (
            <div className="portal-chat-center__empty-detail">
              <EmptyState
                title="Chọn một cuộc trò chuyện"
                description="Danh sách bên trái chỉ hiển thị các cuộc trò chuyện còn liên quan trực tiếp tới booking hoặc vận hành hiện tại của bạn."
              />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
