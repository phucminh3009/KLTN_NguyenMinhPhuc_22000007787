import EmptyState from "./EmptyState";

function formatCellValue(value) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Có" : "Không";
  return value;
}

function renderStatusBadge(raw) {
  const value = String(raw || "").trim();
  if (!value) return <span className="status-badge">—</span>;

  const map = {
    pending: ["warning", "Chờ xử lý"],
    confirmed: ["success", "Đã xác nhận"],
    completed: ["success", "Hoàn tất"],
    cancelled: ["danger", "Đã hủy"],
    approved: ["success", "Đã duyệt"],
    rejected: ["danger", "Từ chối"],
    active: ["success", "Đang hoạt động"],
    hidden: ["warning", "Đang ẩn"],
    draft: ["warning", "Bản nháp"],
    published: ["success", "Đã phát hành"],
    new: ["warning", "Mới tiếp nhận"],
    open: ["warning", "Đang mở"],
    resolved: ["success", "Đã xử lý"],
    closed: ["default", "Đã đóng"],
    consulting: ["success", "Đang tư vấn"],
    done: ["default", "Hoàn tất"],
    in_progress: ["success", "Đang phục vụ"],
    customer: ["default", "Khách hàng"],
    partner: ["success", "Đối tác"],
    staff: ["default", "Nhân sự"],
    admin: ["danger", "Quản trị"],
  };

  const [tone, label] = map[value.toLowerCase()] || ["default", value];
  return <span className={`status-badge ${tone}`}>{label}</span>;
}

function renderCell(column, row) {
  if (column.render) return column.render(row);
  const value = row[column.key];

  if (["status", "role"].includes(column.key)) {
    return renderStatusBadge(value);
  }

  if (["featured"].includes(column.key)) {
    return <span className={`status-badge ${value ? "success" : "warning"}`}>{value ? "Có" : "Không"}</span>;
  }

  return formatCellValue(value);
}

export default function DataTable({ title, description, columns, rows, emptyText = "Chưa có dữ liệu.", action = null }) {
  const count = rows?.length || 0;

  return (
    <section className="data-card data-card-pro">
      {(title || description || action) ? (
        <div className="data-card-head data-card-head-pro">
          <div>
            {title ? <h3>{title}</h3> : null}
            {description ? <p>{description}</p> : null}
          </div>
          <div className="data-card-tools">
            <span className="table-count-pill">{count} bản ghi</span>
            {action ? <div>{action}</div> : null}
          </div>
        </div>
      ) : null}
      {!rows?.length ? (
        <EmptyState title="Không có dữ liệu" description={emptyText} />
      ) : (
        <div className="table-wrap table-wrap-pro">
          <table>
            <thead>
              <tr>{columns.map((column) => <th key={column.key}>{column.label}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((row, index) => (
                <tr key={row.id || index}>
                  {columns.map((column) => <td key={column.key}>{renderCell(column, row)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
