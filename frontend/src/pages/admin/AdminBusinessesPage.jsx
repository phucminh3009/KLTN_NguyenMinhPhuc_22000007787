import { useEffect, useMemo, useState } from "react";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import StatCard from "../../components/StatCard";
import ConfirmDeletePartnerModal from "../../components/admin/ConfirmDeletePartnerModal";
import WorkspaceModal from "../../components/WorkspaceModal";
import {
  formatDate,
  formatStatusLabel,
  getBusinessLogo,
  getBusinessVisual,
} from "../../utils/adminPresentation";

function text(value, fallback = "Chưa cập nhật") {
  return String(value || "").trim() || fallback;
}

function numberValue(value) {
  return Number(value || 0);
}

function getScope(item) {
  const district = String(item?.district || "").trim();
  const city = String(item?.city || "").trim();
  if (district && city) return `${district}, ${city}`;
  return district || city || "Chưa rõ khu vực";
}

function getReadiness(item) {
  const checks = [
    item?.name,
    item?.category,
    item?.city,
    item?.address,
    item?.phone,
    item?.email,
    item?.website,
    item?.short_description,
    numberValue(item?.service_count) > 0,
    numberValue(item?.staff_count) > 0,
    numberValue(item?.resource_count) > 0,
  ];

  const done = checks.filter(Boolean).length;
  const score = Math.round((done / checks.length) * 100);

  if (score >= 90) return { score, tone: "success", label: "Hoàn chỉnh" };
  if (score >= 70) return { score, tone: "warning", label: "Khá đầy đủ" };
  return { score, tone: "danger", label: "Cần bổ sung" };
}

function getStatusTone(status) {
  const value = String(status || "").toLowerCase();
  if (value === "active") return "success";
  if (value === "suspended") return "danger";
  if (value === "draft" || value === "inactive") return "warning";
  return "default";
}

function getIntro(item) {
  if (item?.short_description) return item.short_description;
  return `${text(item?.name, "Đối tác")} đang vận hành nhóm dịch vụ ${String(
    item?.category || "dịch vụ"
  ).toLowerCase()} tại ${getScope(item)}.`;
}

function getLeadTone(status) {
  const value = String(status || "").toLowerCase();
  if (value === "consulting") return "success";
  if (value === "done") return "default";
  return "warning";
}

function getLeadTopic(item) {
  const source = `${item?.subject || ""} ${item?.message || ""}`.toLowerCase();
  if (/đối tác|hợp tác|onboard|triển khai|cửa hàng|salon|spa|studio|chi nhánh|mở gian hàng/.test(source)) {
    return "Quan tâm hợp tác";
  }
  if (/báo giá|chi phí|pricing|gói/.test(source)) return "Hỏi giá & gói triển khai";
  if (/booking|lịch|dịch vụ/.test(source)) return "Hỏi vận hành dịch vụ";
  return "Liên hệ thủ công";
}

function getDraftBusinessName(lead) {
  const subject = String(lead?.subject || "").trim();
  if (subject && subject.length >= 6 && subject.length <= 80 && !/liên hệ|hỗ trợ|tư vấn|báo giá/i.test(subject)) {
    return subject;
  }
  return "";
}

function getDraftBusinessCategory(lead) {
  const source = `${lead?.subject || ""} ${lead?.message || ""}`.toLowerCase();
  if (/spa|làm đẹp|nails|salon|phun xăm/.test(source)) return "Làm đẹp";
  if (/sức khỏe|nha khoa|khám|wellness|trị liệu/.test(source)) return "Sức khỏe & wellness";
  if (/gia sư|trung tâm|khóa học|giáo dục|kỹ năng/.test(source)) return "Giáo dục & kỹ năng";
  if (/điện|nước|vệ sinh|lắp đặt|sửa chữa|tại nhà/.test(source)) return "Dịch vụ tại nhà";
  if (/chụp ảnh|studio|sự kiện/.test(source)) return "Chụp ảnh & sự kiện";
  return "";
}

function buildPartnerDraftFromLead(lead) {
  return {
    ...emptyPartnerForm,
    owner_name: String(lead?.full_name || "").trim(),
    owner_email: String(lead?.email || "").trim(),
    owner_phone: String(lead?.phone || "").trim(),
    business_name: getDraftBusinessName(lead),
    business_category: getDraftBusinessCategory(lead),
    business_email: String(lead?.email || "").trim(),
    short_description: String(lead?.subject || "").trim(),
    description: String(lead?.message || "").trim(),
    source_lead_id: String(lead?.id || ""),
  };
}

const emptyPartnerForm = {
  owner_name: "",
  owner_email: "",
  owner_phone: "",
  business_name: "",
  business_category: "",
  business_city: "TP. Hồ Chí Minh",
  business_district: "",
  business_address: "",
  business_email: "",
  business_website: "",
  opening_hours: "08:00 - 20:00",
  short_description: "",
  description: "",
  logo_url: "",
  cover_image_url: "",
  source_lead_id: "",
};

const emptyServiceForm = {
  title: "",
  category_id: "",
  summary: "",
  description: "",
  duration_minutes: 60,
  price_min: "",
  price_max: "",
  location_type: "tai-cua-hang",
  booking_notes: "",
  target_customers: "",
  service_area: "",
  cover_image_url: "",
  featured: false,
};

export default function AdminBusinessesPage() {
  const [items, setItems] = useState(null);
  const [serviceCategories, setServiceCategories] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [keyword, setKeyword] = useState("");
  const [cityFilter, setCityFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [actionNotice, setActionNotice] = useState(null);
  const [actionBusyId, setActionBusyId] = useState(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [partnerModalOpen, setPartnerModalOpen] = useState(false);
  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [partnerForm, setPartnerForm] = useState(emptyPartnerForm);
  const [serviceForm, setServiceForm] = useState(emptyServiceForm);
  const [leadItems, setLeadItems] = useState([]);
  const [leadActionBusyId, setLeadActionBusyId] = useState(null);
  const [submittingPartner, setSubmittingPartner] = useState(false);
  const [submittingService, setSubmittingService] = useState(false);

  async function load() {
    const [businessesResponse, leadsResponse] = await Promise.all([
      http.get("/admin/businesses"),
      http.get("/admin/leads"),
    ]);
    setItems(businessesResponse.data.items || []);
    setServiceCategories(businessesResponse.data.serviceCategories || []);
    setLeadItems(leadsResponse.data.items || []);
  }

  useEffect(() => {
    load();
  }, []);

  const cities = useMemo(
    () => Array.from(new Set((items || []).map((item) => item.city).filter(Boolean))),
    [items]
  );

  const categories = useMemo(
    () => Array.from(new Set((items || []).map((item) => item.category).filter(Boolean))),
    [items]
  );

  const manualLeadRows = useMemo(() => {
    return (leadItems || [])
      .filter((item) => ["new", "consulting"].includes(String(item?.status || "").toLowerCase()))
      .sort(
        (a, b) =>
          new Date(b?.created_at || 0).getTime() - new Date(a?.created_at || 0).getTime()
      )
      .slice(0, 6);
  }, [leadItems]);

  const filteredRows = useMemo(() => {
    const priority = { active: 0, suspended: 1, draft: 2, inactive: 3 };

    return (items || [])
      .filter((item) => {
        const haystack = [
          item?.name,
          item?.category,
          item?.city,
          item?.district,
          item?.owner_name,
          item?.owner_email,
          item?.email,
          item?.phone,
          item?.short_description,
        ]
          .join(" ")
          .toLowerCase();

        const matchKeyword = !keyword || haystack.includes(String(keyword).toLowerCase());
        const matchCity = cityFilter === "all" || item?.city === cityFilter;
        const matchCategory = categoryFilter === "all" || item?.category === categoryFilter;
        const matchStatus =
          statusFilter === "all" || String(item?.status || "").toLowerCase() === statusFilter;

        return matchKeyword && matchCity && matchCategory && matchStatus;
      })
      .sort((a, b) => {
        const statusDiff =
          (priority[String(a?.status || "").toLowerCase()] ?? 9) -
          (priority[String(b?.status || "").toLowerCase()] ?? 9);
        if (statusDiff !== 0) return statusDiff;
        const serviceDiff = numberValue(b?.service_count) - numberValue(a?.service_count);
        if (serviceDiff !== 0) return serviceDiff;
        return String(a?.name || "").localeCompare(String(b?.name || ""), "vi");
      });
  }, [items, keyword, cityFilter, categoryFilter, statusFilter]);

  useEffect(() => {
    if (!filteredRows.length) {
      setSelectedId(null);
      return;
    }
    if (!filteredRows.some((item) => item.id === selectedId)) {
      setSelectedId(filteredRows[0].id);
    }
  }, [filteredRows, selectedId]);

  const selected = useMemo(
    () => filteredRows.find((item) => item.id === selectedId) || null,
    [filteredRows, selectedId]
  );

  const selectedLead = useMemo(
    () => leadItems.find((item) => Number(item.id) === Number(partnerForm.source_lead_id)) || null,
    [leadItems, partnerForm.source_lead_id]
  );

  const stats = useMemo(() => {
    const source = items || [];
    const active = source.filter((item) => String(item?.status || "").toLowerCase() === "active").length;
    const suspended = source.filter((item) => String(item?.status || "").toLowerCase() === "suspended").length;
    const totalServices = source.reduce((sum, item) => sum + numberValue(item?.service_count), 0);
    const totalStaff = source.reduce((sum, item) => sum + numberValue(item?.staff_count), 0);
    const totalResources = source.reduce((sum, item) => sum + numberValue(item?.resource_count), 0);
    const citiesCount = new Set(source.map((item) => item?.city).filter(Boolean)).size;
    const avgReadiness = source.length
      ? Math.round(source.reduce((sum, item) => sum + getReadiness(item).score, 0) / source.length)
      : 0;

    return {
      total: source.length,
      active,
      suspended,
      services: totalServices,
      staff: totalStaff,
      resources: totalResources,
      citiesCount,
      avgReadiness,
    };
  }, [items]);

  const topCities = useMemo(() => {
    const map = new Map();
    (items || []).forEach((item) => {
      const key = item?.city || "Chưa rõ";
      map.set(key, (map.get(key) || 0) + 1);
    });

    const list = Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);

    const max = list[0]?.count || 1;
    return list.map((item) => ({
      ...item,
      width: Math.max(16, Math.round((item.count / max) * 100)),
    }));
  }, [items]);

  const topCategories = useMemo(() => {
    const map = new Map();
    (items || []).forEach((item) => {
      const key = item?.category || "Chưa phân loại";
      map.set(key, (map.get(key) || 0) + 1);
    });
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);
  }, [items]);

  function showNotice(payload) {
    setActionNotice(payload);
  }

  async function handleBusinessStatusToggle(item) {
    if (!item?.id || actionBusyId === item.id) return;

    const currentStatus = String(item?.status || "").toLowerCase();
    const nextStatus = currentStatus === "suspended" ? "active" : "suspended";

    setActionBusyId(item.id);
    setActionNotice(null);

    try {
      const response = await http.post(`/admin/businesses/${item.id}/status`, {
        status: nextStatus,
        reason:
          nextStatus === "suspended"
            ? "Tạm ngưng từ giao diện quản trị đối tác"
            : "Khôi phục hoạt động từ giao diện quản trị đối tác",
      });

      const updatedItem = response.data?.item;
      if (updatedItem) {
        setItems((current) =>
          (current || []).map((entry) =>
            entry.id === item.id ? { ...entry, ...updatedItem } : entry
          )
        );
      } else {
        await load();
      }

      showNotice({ tone: "success", title: "Đã cập nhật trạng thái", lines: [response.data?.message || "Đã cập nhật trạng thái đối tác."] });
    } catch (error) {
      showNotice({ tone: "error", title: "Không thể cập nhật trạng thái", lines: [error.response?.data?.message || "Không thể cập nhật trạng thái đối tác."] });
    } finally {
      setActionBusyId(null);
    }
  }

  function openDeleteModal(item) {
    if (!item?.id) return;
    setDeleteTarget(item);
    setDeleteModalOpen(true);
  }

  function closeDeleteModal() {
    if (deletingId) return;
    setDeleteModalOpen(false);
    setDeleteTarget(null);
  }

  async function confirmDeleteBusiness() {
    if (!deleteTarget?.id) return;

    setDeletingId(deleteTarget.id);
    setActionNotice(null);

    try {
      const response = await http.delete(`/admin/businesses/${deleteTarget.id}`);

      setItems((current) => {
        const next = (current || []).filter((entry) => entry.id !== deleteTarget.id);
        setSelectedId(next[0]?.id || null);
        return next;
      });

      setDeleteModalOpen(false);
      setDeleteTarget(null);
      showNotice({ tone: "success", title: "Đã xóa đối tác", lines: [response.data?.message || "Đã xóa đối tác thành công."] });
    } catch (error) {
      showNotice({ tone: "error", title: "Không thể xóa đối tác", lines: [error.response?.data?.message || "Không thể xóa đối tác này."] });
    } finally {
      setDeletingId(null);
    }
  }

  function handlePartnerChange(field, value) {
    setPartnerForm((current) => ({
      ...current,
      [field]: value,
      business_city: "TP. Hồ Chí Minh",
      ...(field === "owner_email" && !current.business_email ? { business_email: value } : {}),
    }));
  }

  function openManualPartnerModalFromLead(lead) {
    setPartnerForm(buildPartnerDraftFromLead(lead));
    setPartnerModalOpen(true);
  }

  async function updateLeadStatus(id, status, successMessage) {
    if (!id) return;
    setLeadActionBusyId(id);
    try {
      await http.put(`/admin/leads/${id}`, { status });
      setLeadItems((current) =>
        (current || []).map((entry) =>
          Number(entry.id) === Number(id) ? { ...entry, status } : entry
        )
      );
      showNotice({
        tone: "success",
        title: "Đã cập nhật lead liên hệ",
        lines: [successMessage || "Đã cập nhật trạng thái lead liên hệ."],
      });
    } catch (error) {
      showNotice({
        tone: "error",
        title: "Không thể cập nhật lead liên hệ",
        lines: [error.response?.data?.message || "Không thể cập nhật trạng thái lead."],
      });
    } finally {
      setLeadActionBusyId(null);
    }
  }

  async function handleCreatePartner(event) {
    event?.preventDefault?.();
    setSubmittingPartner(true);
    setActionNotice(null);
    const sourceLeadId = partnerForm.source_lead_id;
    try {
      const response = await http.post("/admin/businesses", partnerForm);
      const createdItem = response.data?.item;
      if (createdItem) {
        setItems((current) => [createdItem, ...(current || [])]);
        setSelectedId(createdItem.id);
      } else {
        await load();
      }

      if (sourceLeadId) {
        try {
          await http.put(`/admin/leads/${sourceLeadId}`, { status: "done" });
          setLeadItems((current) =>
            (current || []).map((entry) =>
              Number(entry.id) === Number(sourceLeadId) ? { ...entry, status: "done" } : entry
            )
          );
        } catch (leadError) {
          console.error("Không thể đồng bộ trạng thái lead sau khi tạo đối tác", leadError);
        }
      }

      setPartnerModalOpen(false);
      setPartnerForm(emptyPartnerForm);
      const credentials = response.data?.credentials || {};
      showNotice({
        tone: "success",
        title: "Đã tạo đối tác mới",
        lines: [
          response.data?.message || "Đối tác đã được tạo từ cổng admin.",
          sourceLeadId ? "Lead liên hệ thủ công đã được chuyển thành đối tác và đánh dấu hoàn tất." : null,
          credentials.email ? `Email đăng nhập: ${credentials.email}` : null,
          credentials.password ? `Mật khẩu mặc định: ${credentials.password}` : null,
          credentials.login_path ? `Cổng đăng nhập: ${credentials.login_path}` : null,
        ].filter(Boolean),
      });
    } catch (error) {
      showNotice({ tone: "error", title: "Không thể tạo đối tác", lines: [error.response?.data?.message || "Không thể tạo đối tác mới."] });
    } finally {
      setSubmittingPartner(false);
    }
  }

  function openCreateServiceModal() {
    if (!selected?.id) return;
    setServiceForm({ ...emptyServiceForm, category_id: String(serviceCategories[0]?.id || "") });
    setServiceModalOpen(true);
  }

  async function handleCreateService(event) {
    event?.preventDefault?.();
    if (!selected?.id) return;
    setSubmittingService(true);
    setActionNotice(null);
    try {
      const payload = {
        ...serviceForm,
        category_id: serviceForm.category_id ? Number(serviceForm.category_id) : null,
        duration_minutes: Number(serviceForm.duration_minutes || 60),
        price_min: Number(serviceForm.price_min || 0),
        price_max: Number(serviceForm.price_max || 0),
        featured: Boolean(serviceForm.featured),
      };
      const response = await http.post(`/admin/businesses/${selected.id}/services`, payload);
      const updatedBusiness = response.data?.business;
      if (updatedBusiness) {
        setItems((current) =>
          (current || []).map((entry) => (entry.id === updatedBusiness.id ? { ...entry, ...updatedBusiness } : entry))
        );
        setSelectedId(updatedBusiness.id);
      } else {
        await load();
      }
      setServiceModalOpen(false);
      setServiceForm(emptyServiceForm);
      showNotice({ tone: "success", title: "Đã thêm dịch vụ", lines: [response.data?.message || "Đã thêm dịch vụ cho đối tác.", `${payload.title} đã được gắn vào hồ sơ ${selected.name}.`] });
    } catch (error) {
      showNotice({ tone: "error", title: "Không thể thêm dịch vụ", lines: [error.response?.data?.message || "Không thể thêm dịch vụ cho đối tác."] });
    } finally {
      setSubmittingService(false);
    }
  }

  if (!items) return <LoadingState label="Đang tải danh sách đối tác..." />;

  return (
    <>
      <div className="stack-list admin-page-stack admin-partners-redesign-page">
        {actionNotice ? (
          <div className={`card admin-businesses-action-notice ${actionNotice.tone === "error" ? "error" : "success"}`}>
            <div>
              <strong>{actionNotice.title}</strong>
              <div className="admin-businesses-action-notice-lines">
                {actionNotice.lines?.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
            </div>
            <button type="button" className="button secondary button-small" onClick={() => setActionNotice(null)}>
              Ẩn thông báo
            </button>
          </div>
        ) : null}

        <section className="card admin-partners-redesign-hero">
          <div className="admin-partners-redesign-hero-copy">
            <span className="eyebrow">Đối tác trên nền tảng</span>
            <h2>Không gian quản trị đối tác gọn gàng hơn, rõ trạng thái hơn và cho phép admin tạo đối tác, thêm dịch vụ ngay khi khách liên hệ thủ công.</h2>
            <p>
              Theo dõi hồ sơ vận hành, độ đầy đủ thông tin, quy mô dịch vụ, nhân sự và
              tài nguyên ngay trong một màn hình sạch, hiện đại và dễ rà soát mỗi ngày.
            </p>
            <div className="admin-partners-redesign-hero-tags">
              <span className="soft-chip">Tạo đối tác từ admin</span>
              <span className="soft-chip">Thêm dịch vụ nhanh</span>
              <span className="soft-chip">Mức phủ khu vực</span>
            </div>
            <div className="admin-partners-redesign-hero-actions">
              <button type="button" className="button primary" onClick={() => setPartnerModalOpen(true)}>
                Thêm đối tác mới
              </button>
              <button
                type="button"
                className="button secondary"
                onClick={openCreateServiceModal}
                disabled={!selected}
              >
                Thêm dịch vụ cho đối tác đang chọn
              </button>
            </div>
          </div>

          <div className="admin-partners-redesign-hero-panel">
            <div className="admin-partners-redesign-hero-panel-head">
              <strong>Độ phủ theo thành phố</strong>
              <span className="status-badge success">{stats.active} đang hoạt động</span>
            </div>

            <div className="admin-partners-redesign-city-list">
              {topCities.map((item) => (
                <div key={item.name} className="admin-partners-redesign-city-item">
                  <div className="admin-partners-redesign-city-meta">
                    <span>{item.name}</span>
                    <strong>{item.count}</strong>
                  </div>
                  <div className="admin-partners-redesign-city-bar">
                    <span style={{ width: `${item.width}%` }} />
                  </div>
                </div>
              ))}
            </div>

            <div className="admin-partners-redesign-category-row">
              {topCategories.map((item) => (
                <div key={item.name} className="admin-partners-redesign-category-chip">
                  <span>{item.name}</span>
                  <strong>{item.count}</strong>
                </div>
              ))}
            </div>
          </div>
        </section>

        <div className="stats-grid admin-partners-redesign-kpis">
          <StatCard label="Tổng đối tác" value={stats.total} hint="Toàn bộ doanh nghiệp đã có hồ sơ" />
          <StatCard label="Đang hoạt động" value={stats.active} tone="success" hint="Có thể nhận lịch" />
          <StatCard label="Tạm ngưng" value={stats.suspended} tone="warning" hint="Cần rà soát thêm" />
          <StatCard label="Dịch vụ" value={stats.services} hint="Tổng dịch vụ đã khai báo" />
          <StatCard label="Nhân sự" value={stats.staff} hint="Tổng staff hiện có" />
          <StatCard label="Tài nguyên" value={stats.resources} hint="Phòng, giường, khu phục vụ" />
        </div>

        <section className="card admin-partners-redesign-toolbar">
          <div className="admin-partners-redesign-toolbar-grid">
            <label>
              Tìm theo tên cửa hàng, lĩnh vực, email, chủ tài khoản hoặc khu vực
              <input
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
                placeholder="Ví dụ: salon, wellness, Hà Nội, Nguyễn Văn A..."
              />
            </label>

            <label>
              Thành phố
              <select value={cityFilter} onChange={(event) => setCityFilter(event.target.value)}>
                <option value="all">Tất cả</option>
                {cities.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Lĩnh vực
              <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
                <option value="all">Tất cả</option>
                {categories.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Trạng thái
              <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
                <option value="all">Tất cả</option>
                <option value="active">Đang hoạt động</option>
                <option value="suspended">Tạm ngưng</option>
                <option value="draft">Nháp</option>
                <option value="inactive">Chưa hoạt động</option>
              </select>
            </label>
          </div>
        </section>

        <section className="card admin-partners-manual-onboarding-panel">
          <div className="admin-partners-manual-onboarding-head">
            <div>
              <span className="eyebrow">Liên hệ thủ công → tạo đối tác</span>
              <h3>Khách chưa biết đăng ký đối tác vẫn có thể để lại liên hệ để admin tự tạo hồ sơ giúp</h3>
              <p>
                Khu này dành cho các trường hợp khách nhắn form liên hệ, gọi điện hoặc để lại email.
                Admin có thể lấy nhanh thông tin liên hệ, đổ sẵn vào form và tự thêm họ thành đối tác ngay trong màn hình này.
              </p>
            </div>

            <div className="admin-partners-manual-onboarding-actions">
              <span className="table-count-pill">{manualLeadRows.length} lead cần theo dõi</span>
              <button type="button" className="button secondary" onClick={() => setPartnerModalOpen(true)}>
                Tự nhập đối tác mới
              </button>
            </div>
          </div>

          <div className="admin-partners-manual-onboarding-grid">
            <article className="admin-partners-manual-onboarding-story">
              <strong>Khi nào dùng phần này?</strong>
              <ul>
                <li>Khách chỉ để lại form liên hệ nhưng chưa biết quy trình đăng ký đối tác.</li>
                <li>Admin đã gọi xác nhận và muốn tự tạo tài khoản/cửa hàng giúp họ.</li>
                <li>Muốn onboard nhanh đối tác mới rồi bổ sung dịch vụ sau.</li>
              </ul>

              <div className="admin-partners-manual-onboarding-story-tags">
                <span className="soft-chip">Lead từ form liên hệ</span>
                <span className="soft-chip">Onboarding thủ công</span>
                <span className="soft-chip">Chuyển nhanh sang đối tác</span>
              </div>
            </article>

            <div className="admin-partners-manual-onboarding-list">
              {manualLeadRows.length ? (
                manualLeadRows.map((lead) => (
                  <article key={lead.id} className="admin-partners-manual-onboarding-item">
                    <div className="admin-partners-manual-onboarding-item-head">
                      <div>
                        <strong>{text(lead.full_name, "Khách liên hệ")}</strong>
                        <p>{getLeadTopic(lead)}</p>
                      </div>
                      <span className={`status-badge ${getLeadTone(lead.status)}`}>
                        {formatStatusLabel(lead.status)}
                      </span>
                    </div>

                    <div className="admin-partners-manual-onboarding-item-meta">
                      <span>{text(lead.email, "Chưa có email")}</span>
                      <span>{text(lead.phone, "Chưa có số điện thoại")}</span>
                      <span>{formatDate(lead.created_at)}</span>
                    </div>

                    <p className="admin-partners-manual-onboarding-item-message">
                      {text(lead.subject || lead.message, "Chưa có ghi chú chi tiết")}
                    </p>

                    <div className="admin-partners-manual-onboarding-item-actions">
                      <button
                        type="button"
                        className="button primary button-small"
                        onClick={() => openManualPartnerModalFromLead(lead)}
                      >
                        Tạo đối tác từ liên hệ này
                      </button>

                      <button
                        type="button"
                        className="button secondary button-small"
                        onClick={() =>
                          updateLeadStatus(
                            lead.id,
                            "consulting",
                            "Lead đã được đánh dấu đang tư vấn để tiện theo dõi."
                          )
                        }
                        disabled={leadActionBusyId === lead.id || String(lead.status) === "consulting"}
                      >
                        {leadActionBusyId === lead.id
                          ? "Đang lưu..."
                          : String(lead.status) === "consulting"
                          ? "Đang tư vấn"
                          : "Đánh dấu đang tư vấn"}
                      </button>
                    </div>
                  </article>
                ))
              ) : (
                <div className="empty-inline-note">
                  Chưa có lead liên hệ mới. Admin vẫn có thể tự bấm “Tự nhập đối tác mới” để tạo thủ công.
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="admin-partners-redesign-workspace">
          <aside className="card admin-partners-redesign-sidebar admin-partners-redesign-sidebar--long">
            <div className="admin-partners-redesign-pane-head">
              <div>
                <span className="eyebrow">Danh sách đối tác</span>
                <h3>Hàng đợi theo dõi</h3>
              </div>
              <span className="table-count-pill">{filteredRows.length} hồ sơ</span>
              <span className="admin-partners-redesign-pane-note">Kéo xuống để xem thêm danh sách đối tác</span>
            </div>

            <div className="admin-partners-redesign-list admin-partners-redesign-list--long">
              {filteredRows.length ? (
                filteredRows.map((item) => {
                  const readiness = getReadiness(item);
                  const isActive = selected?.id === item.id;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`admin-partners-redesign-item ${isActive ? "active" : ""}`}
                      onClick={() => setSelectedId(item.id)}
                    >
                      <div className="admin-partners-redesign-item-top">
                        <img
                          src={getBusinessLogo(item)}
                          alt={item.name}
                          className="admin-partners-redesign-item-logo"
                        />

                        <div className="admin-partners-redesign-item-copy">
                          <strong>{item.name}</strong>
                          <p>{text(item.category)}</p>
                        </div>

                        <span className={`status-badge ${getStatusTone(item.status)}`}>
                          {formatStatusLabel(item.status)}
                        </span>
                      </div>

                      <div className="admin-partners-redesign-item-meta">
                        <span>{getScope(item)}</span>
                        <span>{text(item.owner_name || item.owner_email)}</span>
                      </div>

                      <div className="admin-partners-redesign-item-stats">
                        <span>{numberValue(item.service_count)} dịch vụ</span>
                        <span>{numberValue(item.staff_count)} nhân sự</span>
                        <span>{numberValue(item.resource_count)} tài nguyên</span>
                      </div>

                      <div className="admin-partners-redesign-item-progress">
                        <div className="admin-partners-redesign-item-progress-head">
                          <small>Hoàn thiện hồ sơ</small>
                          <strong>{readiness.score}%</strong>
                        </div>
                        <div className="admin-partners-redesign-progress">
                          <span style={{ width: `${readiness.score}%` }} />
                        </div>
                      </div>
                    </button>
                  );
                })
              ) : (
                <div className="empty-inline-note">Không có đối tác nào khớp bộ lọc hiện tại.</div>
              )}
            </div>
          </aside>

          <section className="card admin-partners-redesign-detail">
            {selected ? (
              <>
                <div
                  className="admin-partners-redesign-cover"
                  style={{
                    backgroundImage: `linear-gradient(180deg, rgba(15, 23, 42, 0.12), rgba(15, 23, 42, 0.78)), url(${getBusinessVisual(
                      selected
                    )})`,
                  }}
                >
                  <div className="admin-partners-redesign-cover-content">
                    <img
                      src={getBusinessLogo(selected)}
                      alt={selected.name}
                      className="admin-partners-redesign-cover-logo"
                    />

                    <div className="admin-partners-redesign-cover-copy">
                      <span className="status-badge default">
                        {selected.store_code || `LHS-${String(selected.id).padStart(4, "0")}`}
                      </span>
                      <h3>{selected.name}</h3>
                      <p>
                        {text(selected.category)} · {getScope(selected)}
                      </p>
                    </div>

                    <span className={`status-badge ${getStatusTone(selected.status)}`}>
                      {formatStatusLabel(selected.status)}
                    </span>
                  </div>
                </div>

                <div className="admin-partners-redesign-detail-body">
                  <div className="admin-partners-redesign-overview-grid">
                    <article className="admin-partners-redesign-story-card">
                      <span className="eyebrow">Tổng quan đối tác</span>
                      <p>{getIntro(selected)}</p>
                      <div className="admin-partners-redesign-story-tags">
                        <span className="soft-chip">{text(selected.category)}</span>
                        <span className="soft-chip">{getScope(selected)}</span>
                        <span className="soft-chip">Tạo hồ sơ {formatDate(selected.created_at)}</span>
                      </div>
                    </article>

                    <article className="admin-partners-redesign-readiness-card">
                      <div className="admin-partners-redesign-readiness-head">
                        <strong>Mức độ hoàn thiện</strong>
                        <span className={`status-badge ${getReadiness(selected).tone}`}>
                          {getReadiness(selected).label}
                        </span>
                      </div>
                      <div className="admin-partners-redesign-progress large">
                        <span style={{ width: `${getReadiness(selected).score}%` }} />
                      </div>
                      <p>{getReadiness(selected).score}% thông tin cốt lõi đã được khai báo.</p>
                    </article>
                  </div>

                  <div className="admin-partners-redesign-info-grid">
                    <article className="admin-partners-redesign-info-card">
                      <small>Chủ tài khoản</small>
                      <strong>{text(selected.owner_name || selected.owner_email)}</strong>
                      <span>{text(selected.owner_email, "Chưa có email quản trị")}</span>
                    </article>

                    <article className="admin-partners-redesign-info-card">
                      <small>Liên hệ doanh nghiệp</small>
                      <strong>{text(selected.phone, "Chưa có số điện thoại")}</strong>
                      <span>{text(selected.email, "Chưa có email doanh nghiệp")}</span>
                    </article>

                    <article className="admin-partners-redesign-info-card">
                      <small>Địa chỉ</small>
                      <strong>{getScope(selected)}</strong>
                      <span>{text(selected.address, "Chưa cập nhật địa chỉ cụ thể")}</span>
                    </article>

                    <article className="admin-partners-redesign-info-card">
                      <small>Website</small>
                      <strong>{selected.website ? "Đã khai báo" : "Chưa khai báo"}</strong>
                      <span>{text(selected.website, "Chưa cập nhật website")}</span>
                    </article>
                  </div>

                  <div className="admin-partners-redesign-metrics-grid">
                    <article>
                      <small>Dịch vụ</small>
                      <strong>{numberValue(selected.service_count)}</strong>
                      <span>Nhóm dịch vụ đang mở</span>
                    </article>
                    <article>
                      <small>Nhân sự</small>
                      <strong>{numberValue(selected.staff_count)}</strong>
                      <span>Nhân sự thuộc doanh nghiệp</span>
                    </article>
                    <article>
                      <small>Tài nguyên</small>
                      <strong>{numberValue(selected.resource_count)}</strong>
                      <span>Phòng, giường, khu phục vụ</span>
                    </article>
                  </div>

                  <div className="admin-partners-redesign-actions">
                    <button type="button" className="button primary button-small" onClick={openCreateServiceModal}>
                      Thêm dịch vụ cho đối tác này
                    </button>

                    {selected.website ? (
                      <a
                        className="button secondary button-small"
                        href={selected.website}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Xem website
                      </a>
                    ) : null}

                    {selected.email ? (
                      <a className="button secondary button-small" href={`mailto:${selected.email}`}>
                        Gửi email
                      </a>
                    ) : null}

                    {selected.phone ? (
                      <a className="button secondary button-small" href={`tel:${selected.phone}`}>
                        Gọi nhanh
                      </a>
                    ) : null}

                    <button
                      type="button"
                      className={`button button-small ${
                        String(selected.status || "").toLowerCase() === "suspended"
                          ? "primary"
                          : "secondary"
                      }`}
                      onClick={() => handleBusinessStatusToggle(selected)}
                      disabled={actionBusyId === selected.id || deletingId === selected.id}
                    >
                      {actionBusyId === selected.id
                        ? "Đang cập nhật..."
                        : String(selected.status || "").toLowerCase() === "suspended"
                        ? "Bật lại đối tác"
                        : "Tạm ngưng đối tác"}
                    </button>

                    <button
                      type="button"
                      className="button secondary button-small admin-business-directory-delete-button"
                      onClick={() => openDeleteModal(selected)}
                      disabled={deletingId === selected.id || actionBusyId === selected.id}
                    >
                      {deletingId === selected.id ? "Đang xóa..." : "Xóa đối tác"}
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="empty-inline-note">Chọn một đối tác ở cột trái để xem chi tiết.</div>
            )}
          </section>
        </section>
      </div>

      <WorkspaceModal
        open={partnerModalOpen}
        onClose={() => !submittingPartner && setPartnerModalOpen(false)}
        title={
          selectedLead
            ? `Tạo đối tác từ liên hệ của ${text(selectedLead.full_name, "khách liên hệ")}`
            : "Thêm đối tác mới từ cổng admin"
        }
        subtitle={
          selectedLead
            ? "Thông tin liên hệ đã được đổ sẵn. Admin chỉ cần bổ sung tên cửa hàng, quận/huyện và các thông tin còn thiếu để tạo đối tác."
            : "Dùng khi đối tác liên hệ trực tiếp và admin cần tạo tài khoản, hồ sơ kinh doanh giúp họ."
        }
        size="lg"
        footer={
          <>
            <button type="button" className="button secondary" onClick={() => setPartnerModalOpen(false)} disabled={submittingPartner}>
              Hủy
            </button>
            <button type="button" className="button primary" onClick={handleCreatePartner} disabled={submittingPartner}>
              {submittingPartner ? "Đang tạo..." : "Tạo đối tác"}
            </button>
          </>
        }
      >
        <form className="admin-businesses-modal-grid" onSubmit={handleCreatePartner}>
          {selectedLead ? (
            <div className="admin-businesses-modal-source full">
              <strong>Nguồn liên hệ thủ công</strong>
              <p>
                Lead #{selectedLead.id} · {text(selectedLead.subject, "Không có tiêu đề")} ·{" "}
                {formatDate(selectedLead.created_at)}
              </p>
              <span>
                Sau khi tạo đối tác thành công, lead này sẽ tự được đánh dấu hoàn tất để admin không phải xử lý lại.
              </span>
            </div>
          ) : null}
          <label>
            Người đại diện
            <input value={partnerForm.owner_name} onChange={(e) => handlePartnerChange("owner_name", e.target.value)} placeholder="Nguyễn Văn A" />
          </label>
          <label>
            Email đăng nhập đối tác
            <input value={partnerForm.owner_email} onChange={(e) => handlePartnerChange("owner_email", e.target.value)} placeholder="partner@example.com" />
          </label>
          <label>
            Số điện thoại
            <input value={partnerForm.owner_phone} onChange={(e) => handlePartnerChange("owner_phone", e.target.value)} placeholder="0901..." />
          </label>
          <label>
            Tên cửa hàng / doanh nghiệp
            <input value={partnerForm.business_name} onChange={(e) => handlePartnerChange("business_name", e.target.value)} placeholder="Bloom Beauty Clinic" />
          </label>
          <label>
            Lĩnh vực hoạt động
            <input value={partnerForm.business_category} onChange={(e) => handlePartnerChange("business_category", e.target.value)} placeholder="Làm đẹp, Spa, Sửa chữa..." />
          </label>
          <label>
            Quận / Huyện hoạt động
            <input value={partnerForm.business_district} onChange={(e) => handlePartnerChange("business_district", e.target.value)} placeholder="Ví dụ: Gò Vấp" required />
          </label>
          <label>
            Thành phố
            <input value={partnerForm.business_city} readOnly className="is-readonly" placeholder="TP. Hồ Chí Minh" />
          </label>
          <label>
            Địa chỉ
            <input value={partnerForm.business_address} onChange={(e) => handlePartnerChange("business_address", e.target.value)} placeholder="Số nhà, đường, phường/xã" />
          </label>
          <label>
            Website / fanpage
            <input value={partnerForm.business_website} onChange={(e) => handlePartnerChange("business_website", e.target.value)} placeholder="Facebook, website hoặc link tham khảo" />
          </label>
          <label className="full compact-textarea">
            Giới thiệu ngắn
            <textarea rows="3" value={partnerForm.short_description} onChange={(e) => handlePartnerChange("short_description", e.target.value)} placeholder="Tóm tắt nhanh để hiện lên hồ sơ công khai." />
          </label>
          <label className="full compact-textarea">
            Mô tả chi tiết
            <textarea rows="4" value={partnerForm.description} onChange={(e) => handlePartnerChange("description", e.target.value)} placeholder="Mô tả thêm về dịch vụ, thế mạnh hoặc nhu cầu triển khai." />
          </label>
        </form>
      </WorkspaceModal>

      <WorkspaceModal
        open={serviceModalOpen}
        onClose={() => !submittingService && setServiceModalOpen(false)}
        title={selected ? `Thêm dịch vụ cho ${selected.name}` : "Thêm dịch vụ"}
        subtitle="Admin có thể khai báo dịch vụ giúp đối tác khi onboarding thủ công hoặc hỗ trợ khởi tạo danh mục ban đầu."
        size="lg"
        footer={
          <>
            <button type="button" className="button secondary" onClick={() => setServiceModalOpen(false)} disabled={submittingService}>
              Hủy
            </button>
            <button type="button" className="button primary" onClick={handleCreateService} disabled={submittingService || !selected}>
              {submittingService ? "Đang thêm..." : "Thêm dịch vụ"}
            </button>
          </>
        }
      >
        <form className="admin-businesses-modal-grid" onSubmit={handleCreateService}>
          <label>
            Tên dịch vụ
            <input value={serviceForm.title} onChange={(e) => setServiceForm((current) => ({ ...current, title: e.target.value }))} placeholder="Spa chăm sóc da" />
          </label>
          <label>
            Danh mục
            <select value={serviceForm.category_id} onChange={(e) => setServiceForm((current) => ({ ...current, category_id: e.target.value }))} required>
              <option value="">Chọn danh mục</option>
              {serviceCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Giá tối thiểu
            <input type="number" min="0" value={serviceForm.price_min} onChange={(e) => setServiceForm((current) => ({ ...current, price_min: e.target.value }))} placeholder="200000" />
          </label>
          <label>
            Giá tối đa
            <input type="number" min="0" value={serviceForm.price_max} onChange={(e) => setServiceForm((current) => ({ ...current, price_max: e.target.value }))} placeholder="500000" />
          </label>
          <label>
            Thời lượng (phút)
            <input type="number" min="30" step="15" value={serviceForm.duration_minutes} onChange={(e) => setServiceForm((current) => ({ ...current, duration_minutes: e.target.value }))} />
          </label>
          <label>
            Hình thức phục vụ
            <select value={serviceForm.location_type} onChange={(e) => setServiceForm((current) => ({ ...current, location_type: e.target.value }))}>
              <option value="tai-cua-hang">Tại cửa hàng</option>
              <option value="tai-nha">Tại nhà</option>
              <option value="hybrid">Kết hợp</option>
            </select>
          </label>
          <label className="full">
            Tóm tắt ngắn
            <textarea value={serviceForm.summary} onChange={(e) => setServiceForm((current) => ({ ...current, summary: e.target.value }))} placeholder="Một câu mô tả ngắn cho dịch vụ." />
          </label>
          <label className="full">
            Mô tả chi tiết
            <textarea value={serviceForm.description} onChange={(e) => setServiceForm((current) => ({ ...current, description: e.target.value }))} placeholder="Giải thích quy trình, lợi ích, phạm vi phục vụ..." />
          </label>
          <label>
            Nhóm khách hàng mục tiêu
            <input value={serviceForm.target_customers} onChange={(e) => setServiceForm((current) => ({ ...current, target_customers: e.target.value }))} placeholder="Khách nữ, dân văn phòng..." />
          </label>
          <label>
            Khu vực phục vụ
            <input value={serviceForm.service_area} onChange={(e) => setServiceForm((current) => ({ ...current, service_area: e.target.value }))} placeholder="Quận 1, Quận 3..." />
          </label>
          <label className="full">
            Ghi chú booking
            <textarea value={serviceForm.booking_notes} onChange={(e) => setServiceForm((current) => ({ ...current, booking_notes: e.target.value }))} placeholder="Lưu ý khách cần biết trước khi đặt." />
          </label>
          <label className="full">
            Ảnh cover URL
            <input value={serviceForm.cover_image_url} onChange={(e) => setServiceForm((current) => ({ ...current, cover_image_url: e.target.value }))} placeholder="https://..." />
          </label>
        </form>
      </WorkspaceModal>

      <ConfirmDeletePartnerModal
        open={deleteModalOpen}
        businessName={deleteTarget?.name || ""}
        loading={deletingId === deleteTarget?.id}
        onClose={closeDeleteModal}
        onConfirm={confirmDeleteBusiness}
      />
    </>
  );
}
