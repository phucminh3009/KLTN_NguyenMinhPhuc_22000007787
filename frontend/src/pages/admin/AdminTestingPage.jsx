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

function getStatusTone(status) {
  const value = String(status || "").toLowerCase();
  if (["passed", "pass", "success", "ok"].includes(value)) return "success";
  if (["failed", "error", "critical"].includes(value)) return "danger";
  if (["warning", "flaky", "partial"].includes(value)) return "warning";
  if (["queued", "running", "pending"].includes(value)) return "primary";
  return "neutral";
}

function formatDuration(ms) {
  const value = toNumber(ms, 0);
  if (value < 1000) return `${value} ms`;
  const sec = value / 1000;
  if (sec < 60) return `${sec.toFixed(1)} s`;
  return `${(sec / 60).toFixed(1)} phút`;
}

function buildCases(source) {
  if (!Array.isArray(source)) return [];
  return source.map((item, index) => ({
    id: item?.id || `case-${index}`,
    name: normalise(item?.name || item?.title || item?.caseName, `Test case ${index + 1}`),
    group: normalise(item?.group || item?.suite || item?.category, "Nhóm mặc định"),
    status: normalise(item?.status, "pending"),
    duration: toNumber(item?.duration ?? item?.duration_ms ?? item?.time, 0),
    note: normalise(item?.note || item?.message, "Chưa có ghi chú"),
  }));
}

function buildRuns(source) {
  if (!Array.isArray(source)) return [];
  return source.map((item, index) => ({
    id: item?.id || `run-${index}`,
    name: normalise(item?.name || item?.title || item?.label, `Lần chạy ${index + 1}`),
    startedAt: item?.startedAt || item?.created_at || item?.executed_at || "",
    status: normalise(item?.status, "pending"),
    duration: toNumber(item?.duration ?? item?.duration_ms ?? item?.time, 0),
    passed: toNumber(item?.passed ?? item?.ok, 0),
    failed: toNumber(item?.failed ?? item?.error, 0),
  }));
}

const FALLBACK_DATA = {
  cases: [
    { id: "t1", name: "Đăng nhập admin hợp lệ", group: "Auth", status: "passed", duration: 420, note: "Kiểm tra login với admin@uphcshop.vn" },
    { id: "t2", name: "Đăng ký khách hàng mới", group: "Auth", status: "passed", duration: 630, note: "Tạo tài khoản mới và nhận token hợp lệ" },
    { id: "t3", name: "Khách hàng không được đặt trùng giờ", group: "Booking", status: "failed", duration: 710, note: "Cần rà soát validate khung giờ ở backend" },
    { id: "t4", name: "Gửi thông báo sau khi tạo lịch", group: "Notifications", status: "warning", duration: 560, note: "Luồng tạo notification có lúc về chậm" },
    { id: "t5", name: "Admin cập nhật trạng thái booking", group: "Admin", status: "passed", duration: 480, note: "Confirm, complete và cancel hoạt động đúng" },
    { id: "t6", name: "Đồng bộ thanh toán đặt cọc", group: "Payments", status: "passed", duration: 670, note: "Cập nhật payment_status và deposit_amount đúng" },
  ],
  recentRuns: [
    { id: "r1", name: "Smoke test sau khi sửa booking", startedAt: "2026-04-03T12:12:00", status: "warning", duration: 3240, passed: 5, failed: 1 },
    { id: "r2", name: "Regression auth + customer", startedAt: "2026-04-03T09:05:00", status: "passed", duration: 2910, passed: 4, failed: 0 },
  ],
  snapshot: {
    activeServices: 14,
    bookings: 31,
    notifications: 6,
    exportedAt: "2026-04-03T12:15:00",
  },
};

export default function AdminTestingPage() {
  const [data, setData] = useState(null);
  const [keyword, setKeyword] = useState("");
  const [groupFilter, setGroupFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedId, setSelectedId] = useState(null);
  const [runLabel, setRunLabel] = useState("");
  const [loadSource, setLoadSource] = useState("api");

  useEffect(() => {
    let mounted = true;

    async function load() {
      try {
        const response = await Promise.race([
          http.get("/admin/testing"),
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error("timeout")), 2500),
          ),
        ]);

        if (!mounted) return;
        const payload = response?.data || {};
        setData({
          cases: payload.cases || payload.testCases || payload.items || FALLBACK_DATA.cases,
          recentRuns: payload.recentRuns || payload.runs || payload.history || FALLBACK_DATA.recentRuns,
          snapshot: payload.snapshot || payload.environment || FALLBACK_DATA.snapshot,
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

  const cases = useMemo(() => buildCases(data?.cases || []), [data]);
  const recentRuns = useMemo(() => buildRuns(data?.recentRuns || []), [data]);

  const groups = useMemo(
    () => Array.from(new Set(cases.map((item) => item.group).filter(Boolean))),
    [cases],
  );

  const filteredCases = useMemo(() => {
    return cases
      .filter((item) => {
        const haystack = [item.name, item.group, item.note].join(" ").toLowerCase();
        const matchesKeyword = !keyword || haystack.includes(keyword.toLowerCase());
        const matchesGroup = groupFilter === "all" || item.group === groupFilter;
        const matchesStatus = statusFilter === "all" || String(item.status).toLowerCase() === statusFilter;
        return matchesKeyword && matchesGroup && matchesStatus;
      })
      .sort((a, b) => {
        const statusOrder = { failed: 0, warning: 1, flaky: 1, running: 2, pending: 3, passed: 4 };
        const aRank = statusOrder[String(a.status).toLowerCase()] ?? 9;
        const bRank = statusOrder[String(b.status).toLowerCase()] ?? 9;
        if (aRank !== bRank) return aRank - bRank;
        return b.duration - a.duration;
      });
  }, [cases, keyword, groupFilter, statusFilter]);

  useEffect(() => {
    if (!filteredCases.length) {
      setSelectedId(null);
      return;
    }
    if (!filteredCases.some((item) => item.id === selectedId)) {
      setSelectedId(filteredCases[0].id);
    }
  }, [filteredCases, selectedId]);

  const selected = useMemo(
    () => filteredCases.find((item) => item.id === selectedId) || null,
    [filteredCases, selectedId],
  );

  const stats = useMemo(() => {
    const total = cases.length;
    const passed = cases.filter((item) => ["passed", "pass", "success", "ok"].includes(String(item.status).toLowerCase())).length;
    const failed = cases.filter((item) => ["failed", "error", "critical"].includes(String(item.status).toLowerCase())).length;
    const warnings = cases.filter((item) => ["warning", "flaky", "partial"].includes(String(item.status).toLowerCase())).length;
    const avgDuration =
      total > 0 ? Math.round(cases.reduce((sum, item) => sum + toNumber(item.duration, 0), 0) / total) : 0;
    const suiteStatus = failed > 0 ? "Cần rà soát" : total ? "Ổn định" : "Chưa chạy";
    return { total, passed, failed, warnings, avgDuration, suiteStatus };
  }, [cases]);

  const grouped = useMemo(() => {
    const map = new Map();
    filteredCases.forEach((item) => {
      const key = item.group;
      const existing = map.get(key) || [];
      existing.push(item);
      map.set(key, existing);
    });
    return Array.from(map.entries()).map(([name, items]) => ({
      name,
      items,
      total: items.length,
      failed: items.filter((item) => ["failed", "error", "critical"].includes(String(item.status).toLowerCase())).length,
      passed: items.filter((item) => ["passed", "pass", "success", "ok"].includes(String(item.status).toLowerCase())).length,
    }));
  }, [filteredCases]);

  const snapshot = data?.snapshot || {};

  if (!data) return <LoadingState label="Đang tải dữ liệu kiểm thử..." />;

  return (
    <div className="stack-list admin-page-stack admin-testing-studio-page">
      <section className="dashboard-hero dashboard-hero-rich compact-dashboard-hero admin-hero-panel admin-testing-studio-hero">
        <div className="admin-testing-studio-copy">
          <span className="eyebrow">Quality & verification</span>
          <h2>Trung tâm QA để chạy test case, nhìn trạng thái nhanh và xuất minh chứng phục vụ đồ án</h2>
          <p>
            Màn hình này gom danh sách case, lịch sử chạy, snapshot môi trường và những điểm fail cần sửa vào một bố cục
            gọn, dễ đọc và phù hợp khi cần chụp minh chứng kiểm thử cho khóa luận.
          </p>

          <div className="admin-testing-studio-chip-row">
            <span className="admin-testing-studio-chip">Test case theo nhóm</span>
            <span className="admin-testing-studio-chip">Recent runs</span>
            <span className="admin-testing-studio-chip">Snapshot môi trường</span>
            {loadSource === "fallback" && <span className="admin-testing-studio-chip">Đang dùng dữ liệu dự phòng</span>}
          </div>
        </div>

        <div className="admin-testing-studio-run-card">
          <div className="admin-testing-studio-run-head">
            <strong>Thao tác nhanh</strong>
            <span className="admin-testing-studio-pill">{stats.failed} case lỗi</span>
          </div>

          <label className="admin-testing-studio-run-label">
            Nhãn lần chạy / ghi chú
            <textarea
              value={runLabel}
              onChange={(e) => setRunLabel(e.target.value)}
              placeholder="Ví dụ: Smoke test sau khi sửa booking, xác minh login admin, kiểm tra API tạo lịch..."
            />
          </label>

          <div className="admin-testing-studio-run-actions">
            <button type="button" className="button secondary">Xuất minh chứng JSON</button>
            <button type="button" className="button primary">Chạy lại toàn bộ test</button>
          </div>
        </div>
      </section>

      <div className="stats-grid admin-kpi-grid admin-testing-studio-stat-grid">
        <StatCard label="Tổng test case" value={stats.total} hint="Số kịch bản đang trong suite hiện tại" />
        <StatCard label="Đạt" value={stats.passed} tone="success" hint="Case pass hoàn toàn" />
        <StatCard label="Lỗi" value={stats.failed} tone="danger" hint="Case fail cần sửa tiếp" />
        <StatCard label="Cảnh báo" value={stats.warnings} tone="warning" hint="Case chưa đủ ổn định hoặc cần bổ sung" />
        <StatCard label="Phản hồi TB" value={formatDuration(stats.avgDuration)} hint="Trung bình một test hoàn thành" />
        <StatCard label="Trạng thái suite" value={stats.suiteStatus} hint="Tổng hợp toàn bộ lần chạy" />
      </div>

      <section className="admin-testing-studio-main">
        <div className="admin-testing-studio-left">
          <section className="card admin-testing-studio-filter-card">
            <div className="admin-testing-studio-filter-grid">
              <label>
                Tìm case theo tên hoặc mô tả
                <input
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="Ví dụ: login, booking, thanh toán, tạo lịch..."
                />
              </label>

              <label>
                Nhóm
                <select value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)}>
                  <option value="all">Tất cả nhóm</option>
                  {groups.map((group) => (
                    <option key={group} value={group}>
                      {group}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Trạng thái
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="all">Tất cả</option>
                  <option value="passed">Đạt</option>
                  <option value="failed">Lỗi</option>
                  <option value="warning">Cảnh báo</option>
                  <option value="pending">Chưa chạy</option>
                </select>
              </label>
            </div>

            <div className="admin-testing-studio-filter-pills">
              <button type="button" className={`button ${statusFilter === "all" ? "primary" : "secondary"} button-small`} onClick={() => setStatusFilter("all")}>Tất cả</button>
              <button type="button" className={`button ${statusFilter === "passed" ? "primary" : "secondary"} button-small`} onClick={() => setStatusFilter("passed")}>Đạt</button>
              <button type="button" className={`button ${statusFilter === "failed" ? "primary" : "secondary"} button-small`} onClick={() => setStatusFilter("failed")}>Lỗi</button>
              <button type="button" className={`button ${statusFilter === "warning" ? "primary" : "secondary"} button-small`} onClick={() => setStatusFilter("warning")}>Cảnh báo</button>
            </div>
          </section>

          <section className="card admin-testing-studio-groups-card">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Kết quả theo nhóm</span>
                <h3>Nhìn nhanh nhóm pass / fail trước khi đi sâu vào từng case</h3>
              </div>
              <span className="status-badge neutral">{grouped.length} nhóm</span>
            </div>

            {grouped.length ? (
              <div className="admin-testing-studio-group-list">
                {grouped.map((group) => (
                  <article key={group.name} className="admin-testing-studio-group-item">
                    <div className="admin-testing-studio-group-head">
                      <h4>{group.name}</h4>
                      <span className="status-badge neutral">{group.total} case</span>
                    </div>
                    <div className="admin-testing-studio-group-metrics">
                      <span className="status-badge success">{group.passed} đạt</span>
                      <span className="status-badge danger">{group.failed} lỗi</span>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty-state">Chưa có case phù hợp với bộ lọc hiện tại.</div>
            )}
          </section>

          <section className="card admin-testing-studio-cases-card">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Danh sách test case</span>
                <h3>Case đang được theo dõi</h3>
              </div>
              <span className="status-badge neutral">{filteredCases.length} case</span>
            </div>

            {filteredCases.length ? (
              <div className="admin-testing-studio-case-list">
                {filteredCases.map((item) => (
                  <article
                    key={item.id}
                    className={`admin-testing-studio-case-item ${item.id === selectedId ? "is-active" : ""}`}
                    onClick={() => setSelectedId(item.id)}
                  >
                    <div className="admin-testing-studio-case-head">
                      <div>
                        <span className={`status-badge ${getStatusTone(item.status)}`}>
                          {normalise(item.status)}
                        </span>
                        <h4>{item.name}</h4>
                      </div>
                      <strong>{formatDuration(item.duration)}</strong>
                    </div>
                    <p>{item.note}</p>
                    <div className="admin-testing-studio-case-meta">
                      <span>{item.group}</span>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty-state">Không có test case nào khớp với bộ lọc hiện tại.</div>
            )}
          </section>
        </div>

        <div className="admin-testing-studio-right">
          <section className="card admin-testing-studio-detail-card">
            {selected ? (
              <>
                <div className="section-heading">
                  <div>
                    <span className="eyebrow">Case đang xem</span>
                    <h3>{selected.name}</h3>
                  </div>
                  <span className={`status-badge ${getStatusTone(selected.status)}`}>
                    {selected.status}
                  </span>
                </div>

                <p className="admin-testing-studio-detail-note">{selected.note}</p>

                <div className="admin-testing-studio-detail-grid">
                  <div className="admin-testing-studio-detail-panel">
                    <span className="eyebrow">Thông tin case</span>
                    <ul>
                      <li><strong>Nhóm:</strong> {selected.group}</li>
                      <li><strong>Thời gian chạy:</strong> {formatDuration(selected.duration)}</li>
                      <li><strong>Trạng thái:</strong> {selected.status}</li>
                    </ul>
                  </div>

                  <div className="admin-testing-studio-detail-panel">
                    <span className="eyebrow">Gợi ý kiểm tra</span>
                    <ul>
                      <li>Chụp màn hình run gần nhất nếu case đang fail.</li>
                      <li>Xuất file JSON nếu cần minh chứng kết quả.</li>
                      <li>So sánh với snapshot môi trường hiện tại trước khi sửa tiếp.</li>
                    </ul>
                  </div>
                </div>
              </>
            ) : (
              <div className="empty-state">Chọn một test case để xem chi tiết.</div>
            )}
          </section>

          <section className="card admin-testing-studio-runs-card">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Recent runs</span>
                <h3>Lịch sử chạy gần đây</h3>
              </div>
            </div>

            <div className="admin-testing-studio-run-list">
              {recentRuns.length ? recentRuns.map((run) => (
                <article key={run.id} className="admin-testing-studio-run-item">
                  <div>
                    <h4>{run.name}</h4>
                    <p>{run.startedAt ? formatDate(run.startedAt) : "Chưa có thời gian"}</p>
                  </div>
                  <div className="admin-testing-studio-run-meta">
                    <span className={`status-badge ${getStatusTone(run.status)}`}>{run.status}</span>
                    <span>{run.passed}/{run.failed}</span>
                    <strong>{formatDuration(run.duration)}</strong>
                  </div>
                </article>
              )) : <div className="empty-state small">Chưa có lịch sử chạy gần đây.</div>}
            </div>
          </section>

          <section className="card admin-testing-studio-snapshot-card">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Environment snapshot</span>
                <h3>Snapshot môi trường hiện tại</h3>
              </div>
            </div>

            <ul className="admin-testing-studio-snapshot-list">
              <li><strong>Dịch vụ active:</strong> {normalise(snapshot.activeServices, "0")}</li>
              <li><strong>Booking:</strong> {normalise(snapshot.bookings, "0")}</li>
              <li><strong>Thông báo:</strong> {normalise(snapshot.notifications, "0")}</li>
              <li><strong>Lần xuất gần nhất:</strong> {snapshot.exportedAt ? formatDate(snapshot.exportedAt) : "Chưa có"}</li>
            </ul>
          </section>
        </div>
      </section>
    </div>
  );
}
