# Lịch Hẹn Số v19 - bản đã dọn và vá lỗi

Project gồm:
- `frontend`: React + Vite
- `backend`: Node.js + Express + SQLite

## Những gì đã chỉnh trong bản này
- Dọn project để nộp/chạy lại sạch hơn.
- Vá lệch giữa code v19 và database mẫu.
- Bổ sung sẵn `schema.sql` và `seed.sql` trong `backend/`.
- Bật sẵn database mẫu `backend/lichhenso.db` đã có đủ bảng mới của v19.
- Thêm tài khoản nhân sự nội bộ mẫu để test staff portal.
- Áp dụng thêm một phần cấu hình hệ thống vào luồng booking:
  - `maintenanceMode`
  - `bookingLeadHours`
  - `maxBookingsPerDay`
  - `autoConfirmBookings`
  - `allowCash`
  - `allowBankTransfer`
  - `vnpayEnabled`
- Cấu hình CORS/body limit theo `.env`.
- Tách project khỏi `node_modules`/`dist` để tránh lỗi máy-cụ-thể.

## Cách chạy lại project
### 1) Backend
```bash
cd backend
npm install
cp .env.example .env
npm run dev
```

### 2) Frontend
```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

## Tài khoản demo chính
- Admin: `admin@lichhenso.vn` / `123456`
- Đối tác: `partner@lichhenso.vn` / `123456`
- Khách hàng: `khachhang@lichhenso.vn` / `123456`

## Tài khoản staff demo
Project có thêm nhiều tài khoản staff mẫu trong DB. Bạn có thể xem nhanh ngay ở màn hình đăng nhập qua mục **Truy cập nhanh theo từng vai trò**.
Mật khẩu mặc định vẫn là:
- `123456`

## Ghi chú
- Không dùng `node_modules` trong file zip cũ. Hãy cài lại bằng `npm install` trên máy của bạn.
- File DB mẫu chính là `backend/lichhenso.db`.
- File `backend/lichhenso-legacy.db` không còn cần dùng trong bản đóng gói cuối.
