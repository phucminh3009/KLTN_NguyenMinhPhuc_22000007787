import { useState } from "react";
import { http } from "../../api/http";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [previewCode, setPreviewCode] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [message, setMessage] = useState("");
  const [resetForm, setResetForm] = useState({ reset_code: "", new_password: "" });
  const [loadingRequest, setLoadingRequest] = useState(false);
  const [loadingReset, setLoadingReset] = useState(false);

  async function handleRequest(event) {
    event.preventDefault();
    setLoadingRequest(true);
    setMessage("");
    try {
      const response = await http.post("/auth/forgot-password", { email });
      setMessage(response.data.message || "Đã tạo mã khôi phục.");
      setPreviewCode(response.data.preview_code || "");
      setExpiresAt(response.data.expires_at || "");
      if (response.data.preview_code) {
        setResetForm((prev) => ({ ...prev, reset_code: response.data.preview_code }));
      }
    } catch (error) {
      setMessage(error.response?.data?.message || "Không thể tạo mã khôi phục.");
    } finally {
      setLoadingRequest(false);
    }
  }

  async function handleReset(event) {
    event.preventDefault();
    setLoadingReset(true);
    setMessage("");
    try {
      const response = await http.post("/auth/reset-password", {
        email,
        reset_code: resetForm.reset_code,
        new_password: resetForm.new_password,
      });
      setMessage(response.data.message || "Đặt lại mật khẩu thành công.");
      setPreviewCode("");
      setExpiresAt("");
      setResetForm({ reset_code: "", new_password: "" });
    } catch (error) {
      setMessage(error.response?.data?.message || "Không thể đặt lại mật khẩu.");
    } finally {
      setLoadingReset(false);
    }
  }

  return (
    <div className="auth-form booking-form auth-form-pro stack-list">
      <div>
        <h2>Khôi phục mật khẩu</h2>
        <p>
          Nhập email đã đăng ký để tạo mã khôi phục. Trong môi trường đồ án, hệ thống sẽ hiển thị mã ngay trên màn hình để bạn kiểm thử toàn bộ luồng reset mà không cần tích hợp email thật.
        </p>
      </div>

      <form onSubmit={handleRequest} className="stack-list">
        <label>Email đăng ký<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <button className="button primary wide" disabled={loadingRequest}>{loadingRequest ? "Đang tạo mã..." : "Tạo mã khôi phục"}</button>
      </form>

      {previewCode ? (
        <div className="credential-box">
          <strong>Mã khôi phục dùng để kiểm thử</strong>
          <div className="credential-row"><span>Mã</span><code>{previewCode}</code></div>
          {expiresAt ? <small>Có hiệu lực đến: {new Date(expiresAt).toLocaleString("vi-VN")}</small> : null}
        </div>
      ) : null}

      <form onSubmit={handleReset} className="stack-list">
        <label>Mã khôi phục<input value={resetForm.reset_code} onChange={(e) => setResetForm((prev) => ({ ...prev, reset_code: e.target.value }))} required /></label>
        <label>Mật khẩu mới<input type="password" value={resetForm.new_password} onChange={(e) => setResetForm((prev) => ({ ...prev, new_password: e.target.value }))} required /></label>
        <button className="button secondary wide" disabled={loadingReset}>{loadingReset ? "Đang đặt lại..." : "Đặt lại mật khẩu"}</button>
      </form>

      {message ? <div className={`inline-message ${message.includes("Không thể") || message.includes("không hợp lệ") ? "error" : "success"}`}>{message}</div> : null}
    </div>
  );
}
