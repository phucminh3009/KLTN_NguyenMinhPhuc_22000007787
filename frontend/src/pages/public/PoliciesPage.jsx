import SectionIntro from "../../components/SectionIntro";

const sections = [
  ["Chính sách đặt lịch", "Khách hàng có thể gửi yêu cầu đặt lịch trực tuyến theo từng dịch vụ. Hệ thống ghi nhận thời gian, thông tin liên hệ, ghi chú và trạng thái xử lý để đối tác xác nhận."],
  ["Chính sách đổi và hủy lịch", "Yêu cầu đổi hoặc hủy lịch cần được gửi trước thời điểm phục vụ để đối tác chủ động sắp xếp. Hệ thống lưu lịch sử thay đổi nhằm minh bạch quy trình."],
  ["Chính sách bảo mật dữ liệu", "Thông tin tài khoản, booking, dịch vụ, leads và nội dung quản trị chỉ hiển thị theo đúng phạm vi vai trò được cấp quyền."],
  ["Chính sách duyệt đối tác", "Hồ sơ hợp tác cần được admin xem xét trước khi xuất hiện công khai trên nền tảng nhằm bảo đảm độ tin cậy của dữ liệu dịch vụ."],
];

export default function PoliciesPage() {
  return (
    <div className="container page-space">
      <SectionIntro
        eyebrow="Chính sách sử dụng"
        title="Bộ nguyên tắc nền tảng giúp hệ thống vận hành như một sản phẩm có quy chuẩn"
        description="Chính sách là lớp nội dung quan trọng giúp website minh bạch hơn với khách hàng và đối tác, đồng thời làm rõ quy tắc sử dụng nền tảng."
      />
      <div className="stack-list">
        {sections.map(([heading, content]) => (
          <article key={heading} className="card">
            <h3>{heading}</h3>
            <p>{content}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
