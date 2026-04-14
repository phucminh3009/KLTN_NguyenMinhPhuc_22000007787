import WorkspaceModal from "./WorkspaceModal";

export default function ConfirmModal({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmText = "Xác nhận",
  cancelText = "Đóng",
  tone = "danger",
}) {
  return (
    <WorkspaceModal
      open={open}
      onClose={onClose}
      size="sm"
      title={title}
      subtitle="Hãy kiểm tra lại thao tác trước khi tiếp tục"
      footer={
        <>
          <button type="button" className="button secondary" onClick={onClose}>
            {cancelText}
          </button>
          <button
            type="button"
            className={tone === "danger" ? "button ghost-danger" : "button primary"}
            onClick={onConfirm}
          >
            {confirmText}
          </button>
        </>
      }
    >
      <div className="workspace-confirm-body">
        <p>{description}</p>
      </div>
    </WorkspaceModal>
  );
}
