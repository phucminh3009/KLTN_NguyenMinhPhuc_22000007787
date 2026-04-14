import { useEffect, useMemo, useState } from "react";

export default function ConfirmDeletePartnerModal({
  open,
  businessName = "",
  loading = false,
  onClose,
  onConfirm,
}) {
  const [typedName, setTypedName] = useState("");

  useEffect(() => {
    if (!open) {
      setTypedName("");
      return;
    }

    function handleKeyDown(event) {
      if (event.key === "Escape" && !loading) {
        onClose?.();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, loading, onClose]);

  const isMatched = useMemo(() => {
    return typedName.trim() === String(businessName || "").trim();
  }, [typedName, businessName]);

  if (!open) return null;

  return (
    <div
      className="partner-delete-modal-backdrop"
      onClick={() => {
        if (!loading) onClose?.();
      }}
    >
      <div
        className="partner-delete-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="partner-delete-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="partner-delete-modal__glow" />

        <div className="partner-delete-modal__header">
          <div className="partner-delete-modal__icon-wrap">
            <div className="partner-delete-modal__icon">!</div>
          </div>

          <div className="partner-delete-modal__heading">
            <span className="partner-delete-modal__eyebrow">
              Xóa đối tác vĩnh viễn
            </span>
            <h3 id="partner-delete-modal-title">
              Xác nhận xóa đối tác khỏi hệ thống
            </h3>
            <p>
              Hành động này sẽ xóa toàn bộ dữ liệu liên quan và không thể hoàn
              tác sau khi xác nhận.
            </p>
          </div>
        </div>

        <div className="partner-delete-modal__business-card">
          <span className="partner-delete-modal__business-label">
            Đối tác sắp bị xóa
          </span>
          <strong>{businessName || "Chưa có tên đối tác"}</strong>
        </div>

        <div className="partner-delete-modal__warning-box">
          <strong>Dữ liệu sẽ bị xóa cùng lúc</strong>
          <div className="partner-delete-modal__warning-grid">
            <span>Dịch vụ</span>
            <span>Nhân sự</span>
            <span>Tài nguyên</span>
            <span>Booking</span>
            <span>Khuyến mãi</span>
            <span>Tài khoản staff liên quan</span>
          </div>
        </div>

        <div className="partner-delete-modal__confirm-area">
          <label
            htmlFor="partner-delete-confirm-name"
            className="partner-delete-modal__label"
          >
            Nhập chính xác tên đối tác để xác nhận xóa
          </label>

          <input
            id="partner-delete-confirm-name"
            className="partner-delete-modal__input"
            value={typedName}
            onChange={(event) => setTypedName(event.target.value)}
            placeholder={`Nhập: ${businessName}`}
            autoFocus
          />

          <div className="partner-delete-modal__hint-row">
            <span className={isMatched ? "ok" : "warn"}>
              {isMatched
                ? "Tên xác nhận đã khớp. Bạn có thể xóa."
                : "Tên xác nhận chưa khớp."}
            </span>
          </div>
        </div>

        <div className="partner-delete-modal__actions">
          <button
            type="button"
            className="partner-delete-modal__btn partner-delete-modal__btn--ghost"
            onClick={() => onClose?.()}
            disabled={loading}
          >
            Hủy
          </button>

          <button
            type="button"
            className="partner-delete-modal__btn partner-delete-modal__btn--danger"
            disabled={!isMatched || loading}
            onClick={() => onConfirm?.()}
          >
            {loading ? "Đang xóa..." : "Xóa đối tác"}
          </button>
        </div>
      </div>
    </div>
  );
}
