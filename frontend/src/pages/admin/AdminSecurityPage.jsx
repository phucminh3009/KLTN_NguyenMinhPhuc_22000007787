import { useEffect, useMemo, useState } from "react";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import StatCard from "../../components/StatCard";
import { formatDate } from "../../utils/adminPresentation";

function normalise(value, fallback = "Chưa cập nhật") {
  return String(value ?? "").trim() || fallback;
}

function toNumber(value, fallback = 0) {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function getSeverityTone(value) {
  const severity = String(value || "").toLowerCase();
  if (["critical", "high"].includes(severity)) return "danger";
  if (["medium", "warning"].includes(severity)) return "warning";
  if (["low", "info"].includes(severity)) return "success";
  return "neutral";
}

function buildEvents(source) {
  if (!Array.isArray(source)) return [];
  return source.map((item, index) => ({
    id: item?.id || `event-${index}`,
    time: item?.time || item?.created_at || item?.occurred_at || "",
    title: normalise(item?.title || item?.event || item?.name, `Sự kiện ${index + 1}`),
    severity: normalise(item?.severity || item?.level, "info"),
    ip: normalise(item?.ip || item?.ip_address, "-"),
    endpoint: normalise(item?.endpoint || item?.route || item?.path, "-"),
    detail: normalise(item?.detail || item?.message, "Không có mô tả chi tiết"),
  }));
}

function buildLocks(source) {
  if (!Array.isArray(source)) return [];
  return source.map((item, index) => ({
    id: item?.id || `lock-${index}`,
    account: normalise(item?.account || item?.email || item?.username, `Tài khoản ${index + 1}`),
    reason: normalise(item?.reason || item?.message, "Đăng nhập sai nhiều lần"),
    until: item?.until || item?.expires_at || "",
    ip: normalise(item?.ip || item?.ip_address, "-"),
  }));
}

const FALLBACK_DATA = {
  summary: {
    strictMode: "Bật",
    bodyLimit: "2mb",
    trustProxy: "Tắt",
    allowedOrigins: 1,
    passwordFlags: 0,
    loginFailures24h: 2,
    rateLimitHits24h: 1,
    originBlocks24h: 0,
  },
  lockedAccounts: [],
  events: [
    {
      id: "e1",
      time: "2026-04-03T12:20:00",
      title: "Login sai mật khẩu nhiều lần",
      severity: "medium",
      ip: "127.0.0.1",
      endpoint: "/api/auth/login",
      detail: "Tài khoản thử đăng nhập sai quá số lần cho phép nhưng chưa tới mức khóa cứng.",
    },
    {
      id: "e2",
      time: "2026-04-03T10:45:00",
      title: "Rate limit chặn request booking",
      severity: "high",
      ip: "127.0.0.1",
      endpoint: "/api/appointments",
      detail: "Có request vượt ngưỡng tạo lịch trong khoảng thời gian ngắn.",
    },
  ],
  rateLimits: [
    { id: "login", name: "login", quota: "8 request / 15 phút" },
    { id: "contact", name: "contact", quota: "20 request / 60 phút" },
    { id: "booking", name: "booking", quota: "20 request / 30 phút" },
  ],
};

export default function AdminSecurityPage() {
  const [data, setData] = useState(null);
  const [severityFilter, setSeverityFilter] = useState("all");
  const [keyword, setKeyword] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [loadSource, setLoadSource] = useState("api");

  useEffect(() => {
    let mounted = true;

    async function load() {
      try {
        const response = await Promise.race([
          http.get("/admin/security"),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error("timeout")), 2500),
          ),
        ]);

        if (!mounted) return;
        const payload = response?.data || {};
        setData({
          summary: payload.summary || payload.totals || FALLBACK_DATA.summary,
          lockedAccounts: payload.lockedAccounts || payload.locks || payload.blockedUsers || FALLBACK_DATA.lockedAccounts,
          events: payload.events || payload.logs || payload.securityEvents || FALLBACK_DATA.events,
          rateLimits: payload.rateLimits || payload.limits || FALLBACK_DATA.rateLimits,
          origin: payload.origin || payload.allowedOrigin || "http://localhost:5173",
          checklist: payload.checklist || payload.securityChecklist || [],
        });
        setLoadSource("api");
      } catch (error) {
        if (!mounted) return;
        setData(FALLBACK_DATA);
        setLoadSource("fallback");
      }
    }

    load();
    return () => {
      mounted = false;
    };
  }, []);

  const events = useMemo(() => buildEvents(data?.events || []), [data]);
  const lockedAccounts = useMemo(() => buildLocks(data?.lockedAccounts || []), [data]);

  const filteredEvents = useMemo(() => {
    return events
      .filter((item) => {
        const haystack = [item.title, item.detail, item.ip, item.endpoint].join(" ").toLowerCase();
        const matchesKeyword = !keyword || haystack.includes(keyword.toLowerCase());
        const matchesSeverity =
          severityFilter === "all" || String(item.severity).toLowerCase() === severityFilter;
        return matchesKeyword && matchesSeverity;
      })
      .sort((a, b) => new Date(b.time || 0) - new Date(a.time || 0));
  }, [events, keyword, severityFilter]);

  useEffect(() => {
    if (!filteredEvents.length) {
      setSelectedId(null);
      return;
    }
    if (!filteredEvents.some((item) => item.id === selectedId)) {
      setSelectedId(filteredEvents[0].id);
    }
  }, [filteredEvents, selectedId]);

  const selected = useMemo(
    () => filteredEvents.find((item) => item.id === selectedId) || null,
    [filteredEvents, selectedId],
  );

  const summary = useMemo(() => {
    const info = data?.summary || {};
    return {
      strictMode: normalise(info.strictMode ?? "Bật"),
      bodyLimit: normalise(info.bodyLimit ?? "2mb"),
      trustProxy: normalise(info.trustProxy ?? "Tắt"),
      allowedOrigins: toNumber(info.allowedOrigins ?? 1),
      tempLocks: lockedAccounts.length,
      passwordFlags: toNumber(info.passwordFlags ?? 0),
      loginFailures: toNumber(info.loginFailures24h ?? 0),
      rateLimitHits: toNumber(info.rateLimitHits24h ?? 0),
      originBlocks: toNumber(info.originBlocks24h ?? 0),
      totalEvents: events.length,
    };
  }, [data, lockedAccounts, events]);

  const rateLimits = useMemo(() => {
    const source = data?.rateLimits || [];
    if (Array.isArray(source) && source.length) {
      return source.map((item, index) => ({
        id: item?.id || `limit-${index}`,
        name: normalise(item?.name || item?.route || item?.key, `Rule ${index + 1}`),
        quota: normalise(item?.quota || item?.limit || item?.value, "-"),
      }));
    }
    return FALLBACK_DATA.rateLimits;
  }, [data]);

  const checklist = useMemo(() => {
    const source = data?.checklist || [];
    if (Array.isArray(source) && source.length) return source;
    return [
      "JWT request phải đi kèm chữ ký hợp lệ.",
      "Account inactive hoặc locked_until bị chặn ở middleware.",
      "Origin lạ cho thao tác ghi sẽ bị reject.",
      "URL media phải được kiểm tra định dạng trước khi render.",
      "Log bảo mật lưu đủ chi tiết để rà soát lại luồng tấn công.",
    ];
  }, [data]);

  if (!data) return <LoadingState label="Đang tải dữ liệu bảo mật..." />;

  return (
    <div className="stack-list admin-page-stack admin-security-studio-page">
      <section className="dashboard-hero dashboard-hero-rich compact-dashboard-hero admin-hero-panel admin-security-studio-hero">
        <div className="admin-security-studio-copy">
          <span className="eyebrow">Security & hardening</span>
          <h2>Thiết kế lại khu bảo mật để nhìn gọn hơn nhưng vẫn đủ sâu cho brute-force, CORS, validate và log sự kiện</h2>
          <p>
            Màn hình này gom các chỉ số bảo mật quan trọng như tài khoản bị khóa tạm, login lỗi, rate limit, origin hợp lệ
            và nhật ký sự kiện để admin có thể nhìn nhanh, rà soát đúng chỗ và giữ được cảm giác chuyên nghiệp thay vì rời rạc.
          </p>

          <div className="admin-security-studio-chip-row">
            <span className="admin-security-studio-chip">Brute-force & account lock</span>
            <span className="admin-security-studio-chip">Origin / CORS</span>
            <span className="admin-security-studio-chip">Security log</span>
            {loadSource === "fallback" && <span className="admin-security-studio-chip">Đang dùng dữ liệu dự phòng</span>}
          </div>
        </div>

        <div className="admin-security-studio-policy-card">
          <div className="admin-security-studio-policy-block">
            <span className="eyebrow">Chính sách đang áp dụng</span>
            <ul>
              <li>Khóa tạm sau số lần đăng nhập sai.</li>
              <li>Thắt chặt body limit khi có rủi ro lạm dụng.</li>
              <li>Rate limit cho login / contact / booking.</li>
              <li>Siết URL media và origin hợp lệ trước khi xử lý.</li>
            </ul>
          </div>

          <div className="admin-security-studio-origin-box">
            <span className="eyebrow">Origin được phép</span>
            <strong>{normalise(data?.origin || "http://localhost:5173")}</strong>
          </div>
        </div>
      </section>

      <div className="stats-grid admin-kpi-grid admin-security-studio-stat-grid">
        <StatCard label="Tài khoản bị khóa tạm" value={summary.tempLocks} tone="danger" hint="Do đăng nhập sai nhiều lần" />
        <StatCard label="Cảnh báo mật khẩu" value={summary.passwordFlags} tone="warning" hint="User đang có dấu hiệu cần đổi mật khẩu" />
        <StatCard label="Đăng nhập lỗi 24h" value={summary.loginFailures} tone="warning" hint="Sai lần sai hoặc bị khóa trong 24 giờ" />
        <StatCard label="Rate limit chặn 24h" value={summary.rateLimitHits} tone="danger" hint="Các request bị chặn do quá ngưỡng" />
        <StatCard label="Origin bị chặn 24h" value={summary.originBlocks} hint="CORS hoặc write-origin không hợp lệ" />
        <StatCard label="Tổng event bảo mật" value={summary.totalEvents} hint="Toàn bộ security event gần nhất" />
      </div>

      <section className="admin-security-studio-main">
        <section className="card admin-security-studio-locks-card">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Tài khoản cần can thiệp</span>
              <h3>Danh sách đang bị khóa tạm</h3>
            </div>
            <span className="status-badge danger">{lockedAccounts.length} tài khoản</span>
          </div>

          {lockedAccounts.length ? (
            <div className="admin-security-studio-lock-list">
              {lockedAccounts.map((item) => (
                <article key={item.id} className="admin-security-studio-lock-item">
                  <div>
                    <h4>{item.account}</h4>
                    <p>{item.reason}</p>
                  </div>
                  <div className="admin-security-studio-lock-meta">
                    <span>{item.ip}</span>
                    <strong>{item.until ? formatDate(item.until) : "Chưa rõ thời điểm mở lại"}</strong>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="empty-state">Hiện chưa có tài khoản nào bị khóa tạm. Hệ thống sẽ tự động hiển thị khi có brute-force hoặc đăng nhập sai nhiều lần.</div>
          )}
        </section>

        <section className="admin-security-studio-side">
          <section className="card admin-security-studio-rate-card">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Rate limit đang bật</span>
                <h3>Các rule áp dụng</h3>
              </div>
            </div>

            <div className="admin-security-studio-rate-list">
              {rateLimits.map((item) => (
                <article key={item.id} className="admin-security-studio-rate-item">
                  <span>{item.name}</span>
                  <strong>{item.quota}</strong>
                </article>
              ))}
            </div>
          </section>

          <section className="card admin-security-studio-checklist-card">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Checklist hardening</span>
                <h3>Điểm cần giữ chặt</h3>
              </div>
            </div>

            <ul className="admin-security-studio-checklist">
              {checklist.map((item, index) => (
                <li key={index}>{item}</li>
              ))}
            </ul>
          </section>
        </section>
      </section>

      <section className="card admin-security-studio-events-card">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Security events</span>
            <h3>Nhật ký sự kiện bảo mật gần đây</h3>
          </div>
          <span className="status-badge neutral">{filteredEvents.length} bản ghi</span>
        </div>

        <div className="admin-security-studio-events-filter">
          <label>
            Tìm theo sự kiện, IP hoặc endpoint
            <input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Ví dụ: login, origin, /api/auth, 127.0.0.1..."
            />
          </label>

          <label>
            Mức độ
            <select value={severityFilter} onChange={(e) => setSeverityFilter(e.target.value)}>
              <option value="all">Tất cả</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low / info</option>
            </select>
          </label>
        </div>

        <div className="admin-security-studio-events-grid">
          <div className="admin-security-studio-event-list">
            {filteredEvents.length ? filteredEvents.map((item) => (
              <article
                key={item.id}
                className={`admin-security-studio-event-item ${item.id === selectedId ? "is-active" : ""}`}
                onClick={() => setSelectedId(item.id)}
              >
                <div className="admin-security-studio-event-head">
                  <span className={`status-badge ${getSeverityTone(item.severity)}`}>{item.severity}</span>
                  <strong>{item.time ? formatDate(item.time) : "Chưa có thời gian"}</strong>
                </div>
                <h4>{item.title}</h4>
                <p>{item.endpoint} · {item.ip}</p>
              </article>
            )) : <div className="empty-state">Khi có đăng nhập lỗi, brute-force, origin sai hoặc request bị chặn, log sự kiện sẽ hiện ở đây.</div>}
          </div>

          <div className="admin-security-studio-event-detail">
            {selected ? (
              <>
                <div className="section-heading">
                  <div>
                    <span className="eyebrow">Chi tiết event</span>
                    <h3>{selected.title}</h3>
                  </div>
                  <span className={`status-badge ${getSeverityTone(selected.severity)}`}>{selected.severity}</span>
                </div>

                <div className="admin-security-studio-detail-panels">
                  <div className="admin-security-studio-detail-panel">
                    <span className="eyebrow">Thông tin</span>
                    <ul>
                      <li><strong>Thời gian:</strong> {selected.time ? formatDate(selected.time) : "Chưa có"}</li>
                      <li><strong>IP:</strong> {selected.ip}</li>
                      <li><strong>Endpoint:</strong> {selected.endpoint}</li>
                      <li><strong>Mức độ:</strong> {selected.severity}</li>
                    </ul>
                  </div>

                  <div className="admin-security-studio-detail-panel">
                    <span className="eyebrow">Chi tiết</span>
                    <p>{selected.detail}</p>
                  </div>
                </div>
              </>
            ) : (
              <div className="empty-state">Chọn một security event để xem chi tiết.</div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
