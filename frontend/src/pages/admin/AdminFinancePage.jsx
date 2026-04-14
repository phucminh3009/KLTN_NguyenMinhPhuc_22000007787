import { useEffect, useMemo, useState } from "react";
import { http } from "../../api/http";
import LoadingState from "../../components/LoadingState";
import DataTable from "../../components/DataTable";
import StatCard from "../../components/StatCard";
import SectionIntro from "../../components/SectionIntro";

function formatMoney(value) {
  return `${new Intl.NumberFormat("vi-VN").format(Number(value || 0))}₫`;
}

export default function AdminFinancePage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    http.get("/admin/finance")
      .then((response) => setData(response.data))
      .catch((err) => setError(err.response?.data?.message || "Không thể tải trung tâm tài chính."));
  }, []);

  const stats = useMemo(() => {
    const summary = data?.summary || {};
    return [
      { label: "Tổng giao dịch", value: summary.transactions || 0, hint: "Theo toàn nền tảng", tone: "default" },
      { label: "Đã thanh toán", value: formatMoney(summary.paid || 0), hint: "Doanh thu đã ghi nhận", tone: "success" },
      { label: "Đang chờ", value: formatMoney(summary.pending || 0), hint: "Cần theo dõi đối soát", tone: "warning" },
      { label: "Hoàn tiền", value: formatMoney(summary.refunded || 0), hint: "Giao dịch refund", tone: "default" },
    ];
  }, [data]);

  if (!data && !error) return <LoadingState />;

  return (
    <div className="stack-list portal-simple-page">
      {error ? <div className="inline-message error">{error}</div> : null}
      <section className="card">
        <SectionIntro eyebrow="System finance" title="Trung tâm tài chính toàn hệ thống" description="Màn này gom nhanh giao dịch từ tất cả cửa hàng để admin kiểm soát được dòng tiền và phương thức thanh toán đang dùng nhiều nhất." />
        <div className="stats-grid compact">{stats.map((item) => <StatCard key={item.label} {...item} />)}</div>
      </section>
      <div className="portal-dual-grid">
        <DataTable
          title="Phương thức thanh toán"
          description="Giúp nhìn ra phương thức đang được khách hàng dùng nhiều nhất."
          rows={data?.byMethod || []}
          emptyText="Chưa có dữ liệu phương thức."
          columns={[
            { key: "label", label: "Phương thức" },
            { key: "total", label: "Số giao dịch" },
            { key: "amount", label: "Giá trị", render: (row) => formatMoney(row.amount) },
          ]}
        />
        <DataTable
          title="Giao dịch gần đây"
          description="Theo dõi các giao dịch mới nhất để đối soát nhanh giữa khách, đối tác và booking."
          rows={data?.items || []}
          emptyText="Chưa có giao dịch nào."
          columns={[
            { key: "business_name", label: "Đối tác" },
            { key: "customer_name", label: "Khách hàng" },
            { key: "service_title", label: "Dịch vụ" },
            { key: "amount", label: "Số tiền", render: (row) => formatMoney(row.amount) },
            { key: "payment_status", label: "Trạng thái" },
          ]}
        />
      </div>
    </div>
  );
}
