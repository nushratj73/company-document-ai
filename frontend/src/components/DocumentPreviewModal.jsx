import { useState, useEffect } from "react";
import "./DocumentPreviewModal.css";
//import AppLayout from "../components/AppLayout";

function DocumentPreviewModal({
  previews,
  activePreviewId,
  onClose,
  onRestore,
  onMinimize,
}) {
  const [isMaximized, setIsMaximized] = useState(false);
  const [isFrameLoading, setIsFrameLoading] = useState(true); // নতুন স্টেট

  const previewList = previews || [];

  const preview = previewList.find(
    (item) => item.id === activePreviewId
  );

  useEffect(() => {
    setIsMaximized(false);
    setIsFrameLoading(true); 
  }, [activePreviewId]);

  const handleClose = () => {
    if (preview) {
      onClose(preview.id);
    }
  };

  const handleMaximize = () => {
    setIsMaximized((previous) => !previous);
  };

  return (
    //<AppLayout user={user}>
    <>
      {/* Active Preview Modal */}
      {preview && (
        <div
          className={`preview-modal-overlay ${
            isMaximized ? "preview-modal-overlay-maximized" : ""
          }`}
          onClick={handleClose}
        >
          <div
            className={`preview-modal ${
              isMaximized ? "preview-modal-maximized" : ""
            }`}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="preview-modal-header">
              <h2>{preview.title}</h2>

              <div className="preview-modal-controls">
                <button
                  type="button"
                  className="preview-control-button"
                  onClick={onMinimize}
                  title="Minimize"
                >
                  −
                </button>

                <button
                  type="button"
                  className="preview-control-button"
                  onClick={handleMaximize}
                  title={isMaximized ? "Restore Size" : "Maximize"}
                >
                  {isMaximized ? "❐" : "□"}
                </button>

                <button
                  type="button"
                  className="preview-close-button"
                  onClick={handleClose}
                  title="Close"
                  aria-label="Close preview"
                >
                  ×
                </button>
              </div>
            </div>

            <div className="preview-modal-content">

              {/*This text will be displayed until loading is complete.*/}
              {isFrameLoading && (
                <div className="preview-loading-state">
                  Loading document...
                </div>
              )}

              {preview.type === "pdf" && (
                <iframe
                  src={preview.url}
                  title={`${preview.title} PDF Preview`}
                  className={`preview-frame ${isFrameLoading ? "is-loading" : ""}`}
                  onLoad={() => setIsFrameLoading(false)}
                />
              )}

              {preview.type === "docx" && (
                <iframe
                  srcDoc={preview.html}
                  title={`${preview.title} DOCX Preview`}
                  className={`preview-frame ${isFrameLoading ? "is-loading" : ""}`}
                  sandbox=""
                  onLoad={() => setIsFrameLoading(false)}
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* Minimized Files List */}
      {previewList.length > 0 && (
        <div className="preview-minimized-list">
          {previewList
            .filter((item) => item.id !== activePreviewId)
            .map((item) => (
              <div className="preview-minimized-bar" key={item.id}>
                <div className="preview-minimized-title">
                  <span>▤</span>
                  <span>{item.title}</span>
                </div>

                <div className="preview-minimized-actions">
                  <button
                    type="button"
                    onClick={() => onRestore(item.id)}
                    title="Restore Preview"
                  >
                    □
                  </button>

                  <button
                    type="button"
                    onClick={() => onClose(item.id)}
                    title="Close Preview"
                  >
                    ×
                  </button>
                </div>
              </div>
            ))}
        </div>
      )}
    </>
    //</AppLayout>
  );

}

export default DocumentPreviewModal;
