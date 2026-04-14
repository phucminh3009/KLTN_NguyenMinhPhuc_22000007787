import { useEffect, useState } from "react";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import DataTable from "../../components/DataTable";
import SectionIntro from "../../components/SectionIntro";

const defaultForm = { title: "", message: "", target_role: "ALL", status: "draft" };

export default function AdminAnnouncementsPage() {
  const [items, setItems] = useState(null);
  const [form, setForm] = useState(defaultForm);
  const [editingId, setEditingId] = useState(null);
  const [notice, setNotice] = useState("");

  async function load() {
    const response = await http.get("/admin/announcements");
    setItems(response.data?.items || []);
  }

  useEffect(() => {
    load().catch((error) => setNotice(error.response?.data?.message || "Không thể tải thông báo hệ thống."));
  }, []);

  async function submit(event) {
    event.preventDefault();
    try {
      const response = editingId
        ? await http.put(`/admin/announcements/${editingId}`, form)
        : await http.post("/admin/announcements", form);
      setNotice(response.data?.message || "Đã lưu thông báo hệ thống.");
      setEditingId(null);
      setForm(defaultForm);
      await load();
    } catch (error) {
      setNotice(error.response?.data?.message || "Không thể lưu thông báo hệ thống.");
    }
  }

  function edit(item) {
    setEditingId(item.id);
    setForm({
      title: item.title || "",
      message: item.message || "",
      target_role: item.target_role || "ALL",
      status: item.status || "draft",
    });
  }

  if (!items && !notice) return <LoadingState />;

  return (
    <div className="stack-list portal-simple-page">
      {notice ? <div className={`inline-message ${notice.includes("Không thể") ? "error" : "success"}`}>{notice}</div> : null}
      <section className="card">
        <SectionIntro eyebrow="Announcements" title="Thông báo hệ thống" description="Admin có thể soạn thông báo chung cho từng vai trò hoặc toàn nền tảng và phát đi thẳng vào trung tâm notifications của người dùng." />
      </section>
      <div className="portal-dual-grid">
        <article className="card">
          <h3>{editingId ? "Cập nhật thông báo" : "Tạo thông báo mới"}</h3>
          <form className="stack-list" onSubmit={submit}>
            <input className="portal-input" placeholder="Tiêu đề" value={form.title} onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))} />
            <div className="portal-inline-fields">
              <select className="portal-input" value={form.target_role} onChange={(event) => setForm((prev) => ({ ...prev, target_role: event.target.value }))}>
                <option value="ALL">Tất cả</option>
                <option value="CUSTOMER">Khách hàng</option>
                <option value="PARTNER">Đối tác</option>
                <option value="STAFF">Nhân sự</option>
                <option value="ADMIN">Quản trị viên</option>
              </select>
              <select className="portal-input" value={form.status} onChange={(event) => setForm((prev) => ({ ...prev, status: event.target.value }))}>
                <option value="draft">Nháp</option>
                <option value="published">Phát hành</option>
              </select>
            </div>
            <textarea className="portal-input" rows="7" placeholder="Nội dung thông báo" value={form.message} onChange={(event) => setForm((prev) => ({ ...prev, message: event.target.value }))} />
            <div className="portal-inline-actions">
              <button type="submit" className="button primary">{editingId ? "Lưu thay đổi" : "Tạo thông báo"}</button>
              <button type="button" className="button secondary" onClick={() => { setEditingId(null); setForm(defaultForm); }}>Làm mới</button>
            </div>
          </form>
        </article>
        <DataTable
          title="Lịch sử thông báo"
          description="Thông báo ở trạng thái phát hành sẽ gửi thẳng tới notification center của người dùng theo đúng vai trò đã chọn."
          rows={items || []}
          emptyText="Chưa có thông báo hệ thống nào."
          columns={[
            { key: "title", label: "Tiêu đề" },
            { key: "target_role", label: "Nhóm nhận" },
            { key: "status", label: "Trạng thái" },
            { key: "created_by_name", label: "Người tạo" },
            { key: "published_at", label: "Ngày phát hành" },
            { key: "actions", label: "Thao tác", render: (row) => <button type="button" className="button secondary" onClick={() => edit(row)}>Sửa</button> },
          ]}
        />
      </div>
    </div>
  );
}
