# Lịch Hẹn Số Backend

API cho website quản lý đặt lịch dịch vụ trực tuyến hỗ trợ chuyển đổi số cho hộ kinh doanh nhỏ.

## Chạy backend
```bash
npm install
cp .env.example .env
npm run dev
```

## File quan trọng
- `server.js`: backend chính
- `lichhenso.db`: database mẫu đã migrate sẵn
- `schema.sql`: schema SQLite
- `seed.sql`: dữ liệu mẫu xuất từ DB hiện tại

## Tài khoản mẫu
- Admin: `admin@lichhenso.vn` / `123456`
- Đối tác: `partner@lichhenso.vn` / `123456`
- Khách hàng: `khachhang@lichhenso.vn` / `123456`

## Staff demo
Xem nhanh trong màn hình đăng nhập frontend ở mục **Truy cập nhanh theo từng vai trò**.
