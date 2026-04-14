import { useEffect, useMemo, useState } from "react";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import { resolveAssetUrl, uploadImageFile } from "../../utils/uploads";

const defaultForm = {
  title: "",
  slug: "",
  excerpt: "",
  content: "",
  cover_image_url: "",
  reading_minutes: 4,
  status: "draft",
};

const statusOptions = [
  { value: "all", label: "Tất cả trạng thái" },
  { value: "published", label: "Đã xuất bản" },
  { value: "draft", label: "Nháp" },
  { value: "hidden", label: "Đã ẩn" },
];

function formatDate(value) {
  if (!value) return "Chưa có ngày";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function formatStatus(status) {
  if (status === "published") return "Đã xuất bản";
  if (status === "hidden") return "Đã ẩn";
  return "Nháp";
}

function createSlugFromTitle(title) {
  return String(title || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

export default function AdminContentPage() {
  const [items, setItems] = useState(null);
  const [form, setForm] = useState(defaultForm);
  const [editingId, setEditingId] = useState(null);
  const [notice, setNotice] = useState("");
  const [uploadingCover, setUploadingCover] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selectedId, setSelectedId] = useState(null);

  async function load() {
    const response = await http.get("/admin/blog-posts");
    const nextItems = response.data?.items || [];
    setItems(nextItems);
    setSelectedId((current) => current || nextItems[0]?.id || null);
  }

  useEffect(() => {
    load().catch((error) => setNotice(error.response?.data?.message || "Không thể tải nội dung blog."));
  }, []);

  const filteredItems = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return (items || []).filter((item) => {
      const matchesKeyword = !keyword || [item.title, item.slug, item.excerpt]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(keyword));
      const matchesStatus = statusFilter === "all" || item.status === statusFilter;
      return matchesKeyword && matchesStatus;
    });
  }, [items, search, statusFilter]);

  const stats = useMemo(() => {
    const source = items || [];
    return {
      total: source.length,
      published: source.filter((item) => item.status === "published").length,
      draft: source.filter((item) => item.status === "draft").length,
      hidden: source.filter((item) => item.status === "hidden").length,
    };
  }, [items]);

  const selectedItem = useMemo(() => {
    return filteredItems.find((item) => item.id === selectedId) || filteredItems[0] || null;
  }, [filteredItems, selectedId]);

  function fillFormFromItem(item) {
    setEditingId(item.id);
    setSelectedId(item.id);
    setForm({
      title: item.title || "",
      slug: item.slug || "",
      excerpt: item.excerpt || "",
      content: item.content || "",
      cover_image_url: item.cover_image_url || "",
      reading_minutes: item.reading_minutes || 4,
      status: item.status || "draft",
    });
  }

  function resetForm() {
    setEditingId(null);
    setForm(defaultForm);
  }

  async function handleCoverUpload(file) {
    if (!file) return;
    setUploadingCover(true);
    try {
      const uploaded = await uploadImageFile(file, "content");
      const nextUrl = uploaded.url || uploaded.relative_url || "";
      const nextForm = { ...form, cover_image_url: nextUrl };
      setForm(nextForm);
      if (editingId) {
        const response = await http.put(`/admin/blog-posts/${editingId}`, {
          ...nextForm,
          reading_minutes: Number(nextForm.reading_minutes || 1),
        });
        setNotice(response.data?.message || "Đã tải và lưu ảnh bìa bài viết.");
        await load();
      } else {
        setNotice("Đã tải ảnh bìa lên. Tiếp tục hoàn thiện bài viết rồi lưu.");
      }
    } catch (error) {
      setNotice(error.response?.data?.message || error.message || "Không thể tải ảnh bìa.");
    } finally {
      setUploadingCover(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    try {
      const payload = {
        ...form,
        slug: form.slug || createSlugFromTitle(form.title),
        reading_minutes: Number(form.reading_minutes || 1),
      };
      const response = editingId
        ? await http.put(`/admin/blog-posts/${editingId}`, payload)
        : await http.post("/admin/blog-posts", payload);
      setNotice(response.data?.message || "Đã lưu bài viết.");
      resetForm();
      await load();
    } catch (error) {
      setNotice(error.response?.data?.message || "Không thể lưu bài viết.");
    }
  }

  async function remove(id) {
    const target = (items || []).find((item) => item.id === id);
    const confirmed = window.confirm(`Xóa bài viết \"${target?.title || "này"}\"?`);
    if (!confirmed) return;
    try {
      const response = await http.delete(`/admin/blog-posts/${id}`);
      setNotice(response.data?.message || "Đã xóa bài viết.");
      if (editingId === id) resetForm();
      if (selectedId === id) setSelectedId(null);
      await load();
    } catch (error) {
      setNotice(error.response?.data?.message || "Không thể xóa bài viết.");
    }
  }

  if (!items && !notice) return <LoadingState />;

  return (
    <div className="admin-content-page stack-list">
      {notice ? (
        <div className={`inline-message ${notice.includes("Không thể") ? "error" : "success"}`}>
          {notice}
        </div>
      ) : null}

      <section className="card admin-content-hero">
        <div className="admin-content-hero__copy">
          <span className="admin-content-eyebrow">BLOG & NỘI DUNG</span>
          <h1>Quản lý bài viết public theo cách gọn hơn, rõ nhịp xuất bản và dễ thao tác hơn.</h1>
          <p>
            Tập trung bài viết, ảnh bìa, trạng thái xuất bản và phần xem trước vào một bố cục sạch hơn để
            admin cập nhật nội dung nhanh mà vẫn nhìn rõ nội dung nào đang là nháp, nội dung nào đã lên live.
          </p>
          <div className="admin-content-hero__actions">
            <button type="button" className="button primary" onClick={() => resetForm()}>
              Tạo bài viết mới
            </button>
            <button type="button" className="button secondary" onClick={() => load().catch(() => null)}>
              Làm mới danh sách
            </button>
          </div>
        </div>

        <aside className="admin-content-hero__panel">
          <div className="admin-content-panel__card">
            <span className="admin-content-panel__label">Nhịp nội dung</span>
            <strong>{stats.published} bài đang hiển thị công khai</strong>
            <p>
              Theo dõi bài đã xuất bản, số bài còn nháp và nội dung đang ẩn để giữ public site luôn mới và đồng bộ.
            </p>
          </div>
          <div className="admin-content-panel__rows">
            <div>
              <span>Tổng bài viết</span>
              <strong>{stats.total}</strong>
            </div>
            <div>
              <span>Đã xuất bản</span>
              <strong>{stats.published}</strong>
            </div>
            <div>
              <span>Bài nháp</span>
              <strong>{stats.draft}</strong>
            </div>
            <div>
              <span>Đang ẩn</span>
              <strong>{stats.hidden}</strong>
            </div>
          </div>
        </aside>
      </section>

      <section className="admin-content-stats-grid">
        <article className="card admin-content-stat-card">
          <span className="admin-content-stat-card__label">Tổng bài viết</span>
          <strong>{stats.total}</strong>
          <p>Toàn bộ nội dung đang được lưu trong hệ thống.</p>
        </article>
        <article className="card admin-content-stat-card">
          <span className="admin-content-stat-card__label">Đã xuất bản</span>
          <strong>{stats.published}</strong>
          <p>Nội dung đang hiển thị ở khu public cho khách xem.</p>
        </article>
        <article className="card admin-content-stat-card">
          <span className="admin-content-stat-card__label">Bản nháp</span>
          <strong>{stats.draft}</strong>
          <p>Bài đang viết hoặc chờ rà soát trước khi lên live.</p>
        </article>
        <article className="card admin-content-stat-card">
          <span className="admin-content-stat-card__label">Đang ẩn</span>
          <strong>{stats.hidden}</strong>
          <p>Nội dung tạm dừng hiển thị nhưng vẫn giữ trong kho.</p>
        </article>
      </section>

      <section className="admin-content-toolbar card">
        <div className="admin-content-toolbar__filters">
          <input
            className="portal-input"
            placeholder="Tìm theo tiêu đề, slug hoặc tóm tắt"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <select className="portal-input" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            {statusOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div className="admin-content-toolbar__meta">
          <span>{filteredItems.length} bài đang hiển thị</span>
        </div>
      </section>

      <section className="admin-content-workspace">
        <article className="card admin-content-list-card">
          <div className="admin-content-list-card__header">
            <div>
              <h3>Kho bài viết</h3>
              <p>Chọn một bài để xem nhanh hoặc bấm sửa để mở vào form biên tập.</p>
            </div>
          </div>

          <div className="admin-content-list">
            {filteredItems.length ? (
              filteredItems.map((item) => {
                const active = selectedItem?.id === item.id;
                return (
                  <button
                    type="button"
                    key={item.id}
                    className={`admin-content-list__item ${active ? "is-active" : ""}`}
                    onClick={() => setSelectedId(item.id)}
                  >
                    <img src={resolveAssetUrl(item.cover_image_url)} alt={item.title || "Bài viết"} />
                    <div className="admin-content-list__body">
                      <div className="admin-content-list__topline">
                        <strong>{item.title || "Chưa có tiêu đề"}</strong>
                        <span className={`admin-content-status status-${item.status || "draft"}`}>{formatStatus(item.status)}</span>
                      </div>
                      <p>{item.excerpt || "Chưa có tóm tắt cho bài viết này."}</p>
                      <div className="admin-content-list__meta">
                        <span>{item.slug || "Chưa có slug"}</span>
                        <span>{item.reading_minutes || 4} phút đọc</span>
                        <span>{formatDate(item.created_at)}</span>
                      </div>
                      <div className="admin-content-list__actions">
                        <span
                          className="admin-content-link"
                          onClick={(event) => {
                            event.stopPropagation();
                            fillFormFromItem(item);
                          }}
                        >
                          Sửa
                        </span>
                        <span
                          className="admin-content-link danger"
                          onClick={(event) => {
                            event.stopPropagation();
                            remove(item.id);
                          }}
                        >
                          Xóa
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="admin-content-empty">Chưa có bài phù hợp với bộ lọc hiện tại.</div>
            )}
          </div>
        </article>

        <div className="admin-content-editor-column">
          <article className="card admin-content-editor-card">
            <div className="admin-content-editor-card__header">
              <div>
                <h3>{editingId ? "Chỉnh sửa bài viết" : "Tạo bài viết mới"}</h3>
                <p>Hoàn thiện đủ nội dung, ảnh bìa và trạng thái trước khi lưu.</p>
              </div>
              {editingId ? (
                <button type="button" className="button secondary" onClick={resetForm}>
                  Tạo mới
                </button>
              ) : null}
            </div>

            <form className="admin-content-form" onSubmit={submit}>
              <div className="admin-content-form__grid admin-content-form__grid--2">
                <label>
                  <span>Tiêu đề bài viết</span>
                  <input
                    className="portal-input"
                    placeholder="Ví dụ: Cách tăng tỉ lệ khách quay lại"
                    value={form.title}
                    onChange={(event) => {
                      const nextTitle = event.target.value;
                      setForm((prev) => ({
                        ...prev,
                        title: nextTitle,
                        slug: prev.slug === createSlugFromTitle(prev.title) || !prev.slug ? createSlugFromTitle(nextTitle) : prev.slug,
                      }));
                    }}
                  />
                </label>
                <label>
                  <span>Slug</span>
                  <input
                    className="portal-input"
                    placeholder="cach-tang-ti-le-khach-quay-lai"
                    value={form.slug}
                    onChange={(event) => setForm((prev) => ({ ...prev, slug: event.target.value }))}
                  />
                </label>
              </div>

              <div className="admin-content-form__grid admin-content-form__grid--3">
                <label>
                  <span>Thời lượng đọc</span>
                  <input
                    className="portal-input"
                    type="number"
                    min="1"
                    value={form.reading_minutes}
                    onChange={(event) => setForm((prev) => ({ ...prev, reading_minutes: event.target.value }))}
                  />
                </label>
                <label>
                  <span>Trạng thái</span>
                  <select
                    className="portal-input"
                    value={form.status}
                    onChange={(event) => setForm((prev) => ({ ...prev, status: event.target.value }))}
                  >
                    <option value="draft">Nháp</option>
                    <option value="published">Xuất bản</option>
                    <option value="hidden">Ẩn</option>
                  </select>
                </label>
                <label>
                  <span>Ảnh bìa qua link</span>
                  <input
                    className="portal-input"
                    placeholder="Dán link ảnh bìa nếu đã có"
                    value={form.cover_image_url}
                    onChange={(event) => setForm((prev) => ({ ...prev, cover_image_url: event.target.value }))}
                  />
                </label>
              </div>

              <label>
                <span>Tải ảnh bìa từ máy</span>
                <input
                  className="portal-input"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={(event) => handleCoverUpload(event.target.files?.[0])}
                />
                <small>{uploadingCover ? "Đang tải ảnh bìa..." : "Ảnh tải lên sẽ được lưu thật trên máy chủ."}</small>
              </label>

              <label>
                <span>Tóm tắt ngắn</span>
                <textarea
                  className="portal-input"
                  rows="3"
                  placeholder="Mô tả ngắn giúp hiển thị đẹp trên trang blog"
                  value={form.excerpt}
                  onChange={(event) => setForm((prev) => ({ ...prev, excerpt: event.target.value }))}
                />
              </label>

              <label>
                <span>Nội dung bài viết</span>
                <textarea
                  className="portal-input"
                  rows="12"
                  placeholder="Nhập toàn bộ nội dung bài viết tại đây"
                  value={form.content}
                  onChange={(event) => setForm((prev) => ({ ...prev, content: event.target.value }))}
                />
              </label>

              <div className="admin-content-form__actions">
                <button type="submit" className="button primary">
                  {editingId ? "Lưu thay đổi" : "Tạo bài viết"}
                </button>
                <button type="button" className="button secondary" onClick={resetForm}>
                  Làm mới form
                </button>
              </div>
            </form>
          </article>

          <article className="card admin-content-preview-card">
            <div className="admin-content-preview-card__header">
              <div>
                <h3>Xem nhanh bài đang chọn</h3>
                <p>Preview cách nội dung sẽ hiển thị ở public site.</p>
              </div>
            </div>

            {selectedItem ? (
              <div className="admin-content-preview">
                <img src={resolveAssetUrl(selectedItem.cover_image_url)} alt={selectedItem.title || "Bài viết"} />
                <div className="admin-content-preview__body">
                  <div className="admin-content-preview__badges">
                    <span className={`admin-content-status status-${selectedItem.status || "draft"}`}>{formatStatus(selectedItem.status)}</span>
                    <span>{selectedItem.reading_minutes || 4} phút đọc</span>
                    <span>{formatDate(selectedItem.created_at)}</span>
                  </div>
                  <h4>{selectedItem.title || "Chưa có tiêu đề"}</h4>
                  <p>{selectedItem.excerpt || "Bài viết này chưa có phần tóm tắt hiển thị."}</p>
                  <div className="admin-content-preview__content">
                    {(selectedItem.content || "Chưa có nội dung chi tiết.").slice(0, 420)}
                    {selectedItem.content && selectedItem.content.length > 420 ? "..." : ""}
                  </div>
                </div>
              </div>
            ) : (
              <div className="admin-content-empty">Chưa có bài viết nào để xem trước.</div>
            )}
          </article>
        </div>
      </section>
    </div>
  );
}
