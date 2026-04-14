import { useEffect } from "react";
import { createPortal } from "react-dom";

export default function WorkspaceModal({
  open,
  onClose,
  title,
  subtitle,
  size = "lg",
  footer,
  children,
}) {
  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeyDown(event) {
      if (event.key === "Escape") onClose?.();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div className="workspace-modal-backdrop" onClick={onClose}>
      <div
        className={`workspace-modal workspace-modal--${size}`}
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="workspace-modal-header">
          <div>
            {title ? <h3>{title}</h3> : null}
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          <button type="button" className="workspace-modal-close" onClick={onClose} aria-label="Đóng popup">
            ×
          </button>
        </div>
        <div className="workspace-modal-body">{children}</div>
        {footer ? <div className="workspace-modal-footer">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}
