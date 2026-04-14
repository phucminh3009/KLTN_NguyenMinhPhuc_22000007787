import { useEffect, useMemo, useState } from "react";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import {
  formatDate,
  formatStatusLabel,
  getInitials,
} from "../../utils/adminPresentation";

const STATUS_OPTIONS = [
  { value: "all", label: "Tất cả" },
  { value: "pending", label: "Chờ xử lý" },
  { value: "approved", label: "Đã duyệt" },
  { value: "rejected", label: "Từ chối" },
];

const STORAGE_KEY = "lhs_partner_review_hidden_ids";

function getTone(status) {
  if (status === "approved") return "success";
  if (status === "rejected") return "danger";
  return "warning";
}

function getReadiness(item) {
  const checks = [
    { label: "Tên doanh nghiệp", ok: Boolean(item?.business_name) },
    { label: "Người đại diện", ok: Boolean(item?.owner_name) },
    { label: "Email liên hệ", ok: Boolean(item?.email) },
    { label: "Số điện thoại", ok: Boolean(item?.phone) },
    { label: "Địa chỉ", ok: Boolean(item?.address) },
    { label: "Mô tả hoạt động", ok: Boolean(item?.description) },
  ];
  const done = checks.filter((entry) => entry.ok).length;
  const percent = Math.round((done / checks.length) * 100);
  return { checks, done, total: checks.length, percent };
}

function getCityLabel(address = "") {
  const text = String(address).toLowerCase().trim();
  if (!text) return "TP.HCM";
  if (
    text.includes("hồ chí minh") ||
    text.includes("ho chi minh") ||
    text.includes("tp.hcm") ||
    text.includes("tp hcm")
  ) {
    return "TP.HCM";
  }
  if (text.includes("đà nẵng") || text.includes("da nang")) return "Đà Nẵng";
  if (text.includes("hà nội") || text.includes("ha noi")) return "Hà Nội";
  if (text.includes("cần thơ") || text.includes("can tho")) return "Cần Thơ";
  return "Khác";
}

function getLatestPendingDate(items) {
  const pendingRows = (items || []).filter(
    (item) => item.status === "pending" && item.created_at
  );
  if (!pendingRows.length) return "Không có";
  const oldest = [...pendingRows].sort(
    (a, b) => new Date(a.created_at) - new Date(b.created_at)
  )[0];
  return formatDate(oldest.created_at);
}

function getApprovalRate(items) {
  const source = items || [];
  if (!source.length) return 0;
  return Math.round(
    (source.filter((item) => item.status === "approved").length / source.length) *
      100
  );
}

function getMostCommonCity(items) {
  const counts = new Map();
  (items || []).forEach((item) => {
    const city = getCityLabel(item.address);
    counts.set(city, (counts.get(city) || 0) + 1);
  });
  const winner = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  return winner ? `${winner[0]} · ${winner[1]} hồ sơ` : "Chưa có dữ liệu";
}

function readHiddenIds() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed.map(Number).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function saveHiddenIds(ids) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // ignore
  }
}

export default function AdminApplicationsPage() {
  const [items, setItems] = useState(null);
  const [message, setMessage] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [keyword, setKeyword] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [notes, setNotes] = useState("");
  const [credentials, setCredentials] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [clearingNotice, setClearingNotice] = useState(false);
  const [queueSelection, setQueueSelection] = useState([]);
  const [hiddenIds, setHiddenIds] = useState([]);

  async function load() {
    const response = await http.get("/admin/partner-applications");
    const rows = response.data.items || [];
    setItems(rows);
  }

  useEffect(() => {
    setHiddenIds(readHiddenIds());
    load();
  }, []);

  useEffect(() => {
    saveHiddenIds(hiddenIds);
  }, [hiddenIds]);

  const visibleItems = useMemo(() => {
    const source = items || [];
    return source.filter((item) => !hiddenIds.includes(item.id));
  }, [items, hiddenIds]);

  const stats = useMemo(() => {
    const source = items || [];
    return {
      total: source.length,
      pending: source.filter((item) => item.status === "pending").length,
      approved: source.filter((item) => item.status === "approved").length,
      rejected: source.filter((item) => item.status === "rejected").length,
      newestPending: getLatestPendingDate(source),
      cities: Array.from(
        new Set(source.map((item) => getCityLabel(item.address)).filter(Boolean))
      ).length,
      approvalRate: getApprovalRate(source),
      commonCity: getMostCommonCity(source),
    };
  }, [items]);

  const filtered = useMemo(() => {
    return visibleItems.filter((item) => {
      const matchesStatus =
        filterStatus === "all" || item.status === filterStatus;
      const haystack = `${item.business_name} ${item.owner_name} ${item.category} ${item.email} ${item.phone} ${item.address || ""} ${item.website_reference || ""}`.toLowerCase();
      const matchesKeyword =
        !keyword || haystack.includes(keyword.toLowerCase());
      return matchesStatus && matchesKeyword;
    });
  }, [visibleItems, filterStatus, keyword]);

  const selected = useMemo(() => {
    const source = filtered.length ? filtered : visibleItems;
    return source.find((item) => item.id === selectedId) || source[0] || null;
  }, [filtered, visibleItems, selectedId]);

  useEffect(() => {
    if (!visibleItems.length) {
      setSelectedId(null);
      setNotes("");
      setCredentials(null);
      return;
    }
    if (!selected) return;
    setSelectedId(selected.id);
    setNotes(selected.notes || "");
  }, [selected?.id, visibleItems.length]);

  const readiness = useMemo(() => getReadiness(selected), [selected]);
  const decisionNoticeVisible = Boolean(
    selected &&
      !selected.decision_notice_dismissed_at &&
      ["approved", "rejected"].includes(selected.status)
  );
  const rejectionReason = String(selected?.notes || "").trim();

  const pendingVisibleCount = filtered.filter(
    (item) => item.status === "pending"
  ).length;

  function toggleQueueSelection(id) {
    setQueueSelection((current) =>
      current.includes(id)
        ? current.filter((entry) => entry !== id)
        : [...current, id]
    );
  }

  function clearQueueSelection() {
    setQueueSelection([]);
  }

  function selectAllFiltered() {
    setQueueSelection(filtered.map((item) => item.id));
  }

  function removeSelectedFromQueue() {
    if (!queueSelection.length) return;
    const nextHiddenIds = Array.from(new Set([...hiddenIds, ...queueSelection]));
    setHiddenIds(nextHiddenIds);
    setMessage(
      `Đã xóa ${queueSelection.length} hồ sơ khỏi danh sách cần xem xét.`
    );
    if (queueSelection.includes(selectedId)) {
      const nextVisible = filtered.find(
        (item) => !queueSelection.includes(item.id)
      );
      setSelectedId(nextVisible?.id || null);
      setCredentials(null);
    }
    setQueueSelection([]);
  }

  function restoreHiddenQueue() {
    setHiddenIds([]);
    setMessage("Đã khôi phục lại các hồ sơ đã xóa khỏi danh sách xem xét.");
  }

  async function updateStatus(status) {
    if (!selected || isSubmitting) return;
    try {
      setIsSubmitting(true);
      const response = await http.put(
        `/admin/partner-applications/${selected.id}`,
        { status, notes }
      );
      setMessage(response.data.message || "Đã cập nhật hồ sơ hợp tác.");
      setCredentials(response.data.credentials || null);
      await load();
    } catch (error) {
      setMessage(
        error.response?.data?.message ||
          "Không thể cập nhật hồ sơ hợp tác."
      );
    } finally {
      setIsSubmitting(false);
    }
  }


  async function clearDecisionNotice() {
    if (!selected || clearingNotice) return;
    try {
      setClearingNotice(true);
      const response = await http.put(`/admin/partner-applications/${selected.id}/clear-notice`);
      setMessage(response.data?.message || "Đã xóa thông báo kết quả của hồ sơ.");
      setCredentials(null);
      await load();
    } catch (error) {
      setMessage(error.response?.data?.message || "Không thể xóa thông báo kết quả của hồ sơ.");
    } finally {
      setClearingNotice(false);
    }
  }

  if (!items) return <LoadingState />;

  return (
    <div className="stack-list admin-page-stack admin-application-pro-page">
      {message ? (
        <div
          className={`inline-message ${
            message.includes("Không thể") ? "error" : "success"
          }`}
        >
          {message}
        </div>
      ) : null}

      <section className="card admin-application-pro-hero">
        <div className="admin-application-pro-hero-main">
          <div className="admin-application-pro-badge">Duyệt hợp tác</div>
          <h2>Hàng đợi hồ sơ đối tác gọn gàng, rõ việc và dễ xử lý hơn.</h2>
          <p>
            Tập trung vào những hồ sơ cần phản hồi, giảm cảm giác rối mắt và giữ
            luồng duyệt hồ sơ chuyên nghiệp hơn cho admin.
          </p>

          <div className="admin-application-pro-hero-actions">
            <button
              type="button"
              className="button primary"
              onClick={() => {
                const firstPending =
                  filtered.find((item) => item.status === "pending") ||
                  visibleItems.find((item) => item.status === "pending");
                if (firstPending) {
                  setSelectedId(firstPending.id);
                  setCredentials(null);
                }
              }}
            >
              Mở hồ sơ chờ xử lý
            </button>

            <button
              type="button"
              className="button secondary"
              onClick={() => {
                setFilterStatus("all");
                setKeyword("");
                clearQueueSelection();
              }}
            >
              Xem toàn bộ
            </button>

            <button
              type="button"
              className="button ghost"
              onClick={restoreHiddenQueue}
              disabled={!hiddenIds.length}
            >
              Khôi phục danh sách
            </button>
          </div>
        </div>

        <div className="admin-application-pro-hero-side">
          <div className="admin-application-pro-mini-stat">
            <small>Hồ sơ chờ xử lý</small>
            <strong>{stats.pending}</strong>
            <span>Ưu tiên phản hồi sớm</span>
          </div>
          <div className="admin-application-pro-mini-stat">
            <small>Tỷ lệ duyệt</small>
            <strong>{stats.approvalRate}%</strong>
            <span>{stats.commonCity}</span>
          </div>
          <div className="admin-application-pro-mini-stat">
            <small>Hồ sơ tồn sớm nhất</small>
            <strong>{stats.newestPending}</strong>
            <span>{hiddenIds.length} hồ sơ đã ẩn khỏi danh sách</span>
          </div>
        </div>
      </section>

      <section className="admin-application-pro-kpis">
        <article className="card admin-application-pro-kpi">
          <small>Tổng hồ sơ</small>
          <strong>{stats.total}</strong>
          <p>Toàn bộ đơn đăng ký đang có trên hệ thống.</p>
        </article>
        <article className="card admin-application-pro-kpi warning">
          <small>Chờ xử lý</small>
          <strong>{stats.pending}</strong>
          <p>Cần phản hồi để không chậm nhịp onboarding.</p>
        </article>
        <article className="card admin-application-pro-kpi success">
          <small>Đã duyệt</small>
          <strong>{stats.approved}</strong>
          <p>Đã tạo quyền truy cập cổng đối tác.</p>
        </article>
        <article className="card admin-application-pro-kpi danger">
          <small>Từ chối</small>
          <strong>{stats.rejected}</strong>
          <p>Đã có phản hồi và ghi chú thẩm định.</p>
        </article>
      </section>

      <section className="card admin-application-pro-filter-card">
        <div className="admin-application-pro-filter-row">
          <label className="admin-application-pro-field">
            <span>Tìm hồ sơ</span>
            <input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder="Tên doanh nghiệp, người đại diện, email, số điện thoại..."
            />
          </label>

          <label className="admin-application-pro-field">
            <span>Trạng thái</span>
            <select
              value={filterStatus}
              onChange={(event) => setFilterStatus(event.target.value)}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="admin-application-pro-pill-row">
          {STATUS_OPTIONS.map((option) => {
            const count =
              option.value === "all"
                ? visibleItems.length
                : visibleItems.filter((entry) => entry.status === option.value)
                    .length;

            return (
              <button
                key={option.value}
                type="button"
                className={`admin-application-pro-pill ${
                  filterStatus === option.value ? "active" : ""
                }`}
                onClick={() => setFilterStatus(option.value)}
              >
                <span>{option.label}</span>
                <strong>{count}</strong>
              </button>
            );
          })}
        </div>
      </section>

      <section className="admin-application-pro-layout">
        <article className="card admin-application-pro-queue-card">
          <div className="admin-application-pro-card-head">
            <div>
              <span className="eyebrow">Danh sách chờ duyệt</span>
              <h3>Danh sách cần xem xét</h3>
            </div>
            <span className="table-count-pill">{filtered.length} hồ sơ</span>
          </div>

          <div className="admin-application-pro-queue-toolbar">
            <div className="admin-application-pro-queue-summary">
              <span>{pendingVisibleCount} hồ sơ đang chờ xử lý</span>
              <span>{queueSelection.length} hồ sơ đang chọn</span>
            </div>

            <div className="admin-application-pro-queue-actions">
              <button type="button" className="button ghost" onClick={selectAllFiltered}>
                Chọn tất cả
              </button>
              <button type="button" className="button ghost" onClick={clearQueueSelection}>
                Bỏ chọn
              </button>
              <button
                type="button"
                className="button danger"
                disabled={!queueSelection.length}
                onClick={removeSelectedFromQueue}
              >
                Xóa khỏi danh sách
              </button>
            </div>
          </div>

          <div className="admin-application-pro-queue-list">
            {filtered.map((item) => {
              const readinessMeta = getReadiness(item);
              const checked = queueSelection.includes(item.id);

              return (
                <article
                  key={item.id}
                  className={`admin-application-pro-queue-item ${
                    selected?.id === item.id ? "active" : ""
                  }`}
                >
                  <label
                    className="admin-application-pro-queue-check"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleQueueSelection(item.id)}
                    />
                    <span />
                  </label>

                  <button
                    type="button"
                    className="admin-application-pro-queue-button"
                    onClick={() => {
                      setSelectedId(item.id);
                      setNotes(item.notes || "");
                      setCredentials(null);
                    }}
                  >
                    <div className="admin-application-pro-queue-top">
                      <div className="admin-application-pro-avatar">
                        {getInitials(item.owner_name || item.business_name)}
                      </div>

                      <div className="admin-application-pro-queue-copy">
                        <div className="admin-application-pro-queue-headline">
                          <strong>{item.business_name}</strong>
                          <span className={`status-badge ${getTone(item.status)}`}>
                            {formatStatusLabel(item.status)}
                          </span>
                        </div>

                        <p>{item.owner_name || "Chưa có người đại diện"}</p>

                        <div className="admin-application-pro-queue-meta">
                          <span>{item.category || "Chưa phân loại"}</span>
                          <span>{getCityLabel(item.address)}</span>
                          <span>{formatDate(item.created_at)}</span>
                        </div>

                        <div className="admin-application-pro-readiness-line">
                          <div className="admin-application-pro-readiness-text">
                            <span>Độ đầy đủ hồ sơ</span>
                            <strong>{readinessMeta.percent}%</strong>
                          </div>
                          <div className="admin-application-pro-progress">
                            <span style={{ width: `${readinessMeta.percent}%` }} />
                          </div>
                        </div>
                      </div>
                    </div>
                  </button>
                </article>
              );
            })}

            {!filtered.length ? (
              <div className="empty-inline-note">
                Không có hồ sơ nào khớp bộ lọc hiện tại.
              </div>
            ) : null}
          </div>
        </article>

        <article className="card admin-application-pro-detail-card">
          {selected ? (
            <>
              <div className="admin-application-pro-detail-head">
                <div>
                  <span className="eyebrow">Hồ sơ đang xem</span>
                  <h3>{selected.business_name}</h3>
                  <p>
                    {selected.category || "Chưa phân loại"} · gửi ngày{" "}
                    {formatDate(selected.created_at)}
                  </p>
                </div>
                <span className={`status-badge ${getTone(selected.status)}`}>
                  {formatStatusLabel(selected.status)}
                </span>
              </div>

              <div className="admin-application-pro-detail-grid">
                <article className="admin-application-pro-info-card">
                  <small>Người đại diện</small>
                  <strong>{selected.owner_name || "Chưa cập nhật"}</strong>
                </article>
                <article className="admin-application-pro-info-card">
                  <small>Email</small>
                  <strong>{selected.email || "Chưa cập nhật"}</strong>
                </article>
                <article className="admin-application-pro-info-card">
                  <small>Điện thoại</small>
                  <strong>{selected.phone || "Chưa cập nhật"}</strong>
                </article>
                <article className="admin-application-pro-info-card">
                  <small>Khu vực hoạt động</small>
                  <strong>{selected.address || "Chưa cập nhật"}</strong>
                </article>
                <article className="admin-application-pro-info-card">
                  <small>Website / kênh tham chiếu</small>
                  <strong>{selected.website_reference || "Chưa cập nhật"}</strong>
                </article>
              </div>

              <div className="admin-application-pro-summary-grid">
                <article className="admin-application-pro-panel">
                  <div className="admin-application-pro-panel-head">
                    <strong>Mô tả hoạt động</strong>
                    <span>{getCityLabel(selected.address)}</span>
                  </div>
                  <p>
                    {selected.description ||
                      "Đối tác chưa cung cấp mô tả chi tiết về mô hình hoạt động."}
                  </p>
                </article>

                <article className="admin-application-pro-panel">
                  <div className="admin-application-pro-panel-head">
                    <strong>Checklist hồ sơ</strong>
                    <span>
                      {readiness.done}/{readiness.total}
                    </span>
                  </div>

                  <div className="admin-application-pro-progress large">
                    <span style={{ width: `${readiness.percent}%` }} />
                  </div>

                  <div className="admin-application-pro-checklist">
                    {readiness.checks.map((entry) => (
                      <div
                        key={entry.label}
                        className={`admin-application-pro-checkitem ${
                          entry.ok ? "ok" : "missing"
                        }`}
                      >
                        <span>{entry.ok ? "Đủ" : "Thiếu"}</span>
                        <strong>{entry.label}</strong>
                      </div>
                    ))}
                  </div>
                </article>
              </div>

              <div className="admin-application-pro-guideline-grid">
                <article className="admin-application-pro-panel soft">
                  <div className="admin-application-pro-panel-head">
                    <strong>Gợi ý thẩm định</strong>
                    <span>Chuẩn nội bộ</span>
                  </div>
                  <ul className="admin-application-pro-list">
                    <li>Ưu tiên kiểm tra email và số điện thoại trước khi duyệt.</li>
                    <li>Ghi rõ lý do nếu từ chối để thống nhất cách phản hồi.</li>
                    <li>Chỉ mở quyền đối tác khi hồ sơ đã đủ mức tin cậy cần thiết.</li>
                  </ul>
                </article>

                <article className="admin-application-pro-panel soft">
                  <div className="admin-application-pro-panel-head">
                    <strong>Tóm tắt quyết định</strong>
                    <span>Snapshot nhanh</span>
                  </div>
                  <div className="admin-application-pro-decision-stats">
                    <div>
                      <small>Mức sẵn sàng</small>
                      <strong>{readiness.percent}%</strong>
                    </div>
                    <div>
                      <small>Nhóm khu vực</small>
                      <strong>{getCityLabel(selected.address)}</strong>
                    </div>
                    <div>
                      <small>Trạng thái</small>
                      <strong>{formatStatusLabel(selected.status)}</strong>
                    </div>
                  </div>
                </article>
              </div>

              <label className="admin-application-pro-notes">
                <span>Ghi chú thẩm định nội bộ</span>
                <textarea
                  rows="6"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Nhập ghi chú duyệt hoặc lý do từ chối..."
                />
              </label>

              {decisionNoticeVisible && selected.status === "rejected" ? (
                <div className="admin-application-pro-alert danger">
                  <div className="admin-application-pro-alert-head">
                    <div>
                      <strong>Hồ sơ đã bị từ chối</strong>
                      <p>
                        {rejectionReason
                          ? `Lý do từ chối: ${rejectionReason}`
                          : "Hồ sơ đã bị từ chối mà không kèm ghi chú chi tiết."}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="button tertiary button-compact"
                      onClick={clearDecisionNotice}
                      disabled={clearingNotice}
                    >
                      {clearingNotice ? "Đang xóa..." : "Xóa thông báo"}
                    </button>
                  </div>
                </div>
              ) : null}

              {decisionNoticeVisible && selected.status === "approved" ? (
                <div className="admin-application-pro-alert success">
                  <div className="admin-application-pro-alert-head">
                    <div>
                      <strong>Hồ sơ đã được duyệt</strong>
                      <p>
                        Đối tác có thể đăng nhập vào cổng đối tác bằng email đã đăng ký với mật khẩu mặc định 123456.
                      </p>
                    </div>
                    <button
                      type="button"
                      className="button tertiary button-compact"
                      onClick={clearDecisionNotice}
                      disabled={clearingNotice}
                    >
                      {clearingNotice ? "Đang xóa..." : "Xóa thông báo"}
                    </button>
                  </div>
                </div>
              ) : null}

              <div className="admin-application-pro-action-row">
                <button
                  type="button"
                  className="button primary"
                  disabled={isSubmitting}
                  onClick={() => updateStatus("approved")}
                >
                  {isSubmitting ? "Đang xử lý..." : "Duyệt và kích hoạt"}
                </button>

                <button
                  type="button"
                  className="button secondary"
                  disabled={isSubmitting}
                  onClick={() => updateStatus("rejected")}
                >
                  Từ chối hồ sơ
                </button>
              </div>

              {credentials ? (
                <div className="credential-box admin-application-pro-credential-box">
                  <div className="admin-application-pro-alert-head">
                    <strong>Tài khoản đối tác đã sẵn sàng</strong>
                    <button
                      type="button"
                      className="button tertiary button-compact"
                      onClick={clearDecisionNotice}
                      disabled={clearingNotice}
                    >
                      {clearingNotice ? "Đang xóa..." : "Xóa thông báo"}
                    </button>
                  </div>
                  <div className="credential-row">
                    <span>Email</span>
                    <code>{credentials.email}</code>
                  </div>
                  <div className="credential-row">
                    <span>Mật khẩu mặc định</span>
                    <code>{credentials.temporary_password}</code>
                  </div>
                  <small>
                    Gửi thông tin này cho đối tác và yêu cầu đổi mật khẩu sau lần
                    đăng nhập đầu tiên.
                  </small>
                </div>
              ) : null}
            </>
          ) : (
            <div className="empty-inline-note">
              Chọn một hồ sơ trong danh sách để xem chi tiết.
            </div>
          )}
        </article>
      </section>
    </div>
  );
}