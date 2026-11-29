
import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";

import API_BASE_URL from "../services/api";
import AppLayout from "../components/AppLayout";
import "./VersionHistory.css";
import DocumentPreviewModal from "../components/DocumentPreviewModal";

function VersionHistory() {
  const { documentId } = useParams();
  const navigate = useNavigate();

  const token = sessionStorage.getItem("access_token");

  const [user, setUser] = useState(null);
  const [document, setDocument] = useState(null);
  const [versionHistory, setVersionHistory] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [users, setUsers] = useState([]);
  const [restoringVersionId, setRestoringVersionId] = useState(null);
  
const [previews, setPreviews] = useState([]);
const [activePreviewId, setActivePreviewId] = useState(null);
const [previewLoadingId, setPreviewLoadingId] = useState(null);
const [previewError, setPreviewError] = useState("");


const previewsRef = useRef(previews);

useEffect(() => {
  previewsRef.current = previews;
}, [previews]);

useEffect(() => {
  return () => {
    previewsRef.current.forEach((item) => {
      if (item.url) {
        window.URL.revokeObjectURL(item.url);
      }
    });
  };
}, []);

useEffect(() => {
  async function loadVersionHistory() {
    if (!token) {
      navigate("/");
      return;
    }

    try {
      setLoading(true);
      setError("");

      const headers = {
        Authorization: `Bearer ${token}`,
      };

      // Load logged-in user
      const userResponse = await fetch(
        `${API_BASE_URL}/auth/me`,
        { headers }
      );

      if (!userResponse.ok) {
        throw new Error("Could not load user information.");
      }

      const userData = await userResponse.json();
      setUser(userData);

      // Load authorized documents
      const documentsResponse = await fetch(
        `${API_BASE_URL}/documents/`,
        { headers }
      );

      if (!documentsResponse.ok) {
        throw new Error("Could not load document information.");
      }

      const documentsData = await documentsResponse.json();

      const currentDocument = documentsData.find(
        (doc) => String(doc.id) === String(documentId)
      );

      if (!currentDocument) {
        throw new Error("Document not found or access denied.");
      }

      setDocument(currentDocument);

      // Load document versions
      const versionsResponse = await fetch(
        `${API_BASE_URL}/documents/${documentId}/versions`,
        { headers }
      );

      if (!versionsResponse.ok) {
        throw new Error("Could not load version history.");
      }

      const versionsData = await versionsResponse.json();

      console.log("API Versions:", versionsData);
      console.log("API Version Count:", versionsData.length);

      setVersionHistory(versionsData);

      // Load users for uploader information
      const usersResponse = await fetch(
        `${API_BASE_URL}/users/`,
        { headers }
      );

      if (usersResponse.ok) {
        const usersData = await usersResponse.json();
        setUsers(usersData);
      }

    } catch (err) {
      setError(
        err.message || "Something went wrong."
      );

    } finally {
      setLoading(false);
    }
  }

  loadVersionHistory();
}, [documentId, token, navigate]);

const handlePreviewVersion = async (version) => {
  try {
    setPreviewError("");
    setPreviewLoadingId(version.id);

    const previewId = `document-${documentId}-version-${version.id}`;

    // Already opened? Restore the existing preview.
    const existingPreview = previews.find(
      (item) => item.id === previewId
    );

    if (existingPreview) {
      setActivePreviewId(previewId);
      return;
    }

    if (!token) {
      navigate("/");
      return;
    }

    const response = await fetch(
      `${API_BASE_URL}/documents/${documentId}/versions/${version.id}/preview`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (!response.ok) {
      let errorMessage = "Failed to preview document.";

      try {
        const errorData = await response.json();
        errorMessage = errorData.detail || errorMessage;
      } catch {}

      throw new Error(errorMessage);
    }

    const extension = version.original_filename
      .split(".")
      .pop()
      .toLowerCase();

    const previewTitle = `${document.title} - Version ${version.version_number}`;

    let newPreview;

    if (extension === "pdf") {
      const blob = await response.blob();
      const previewUrl = window.URL.createObjectURL(blob);

      newPreview = {
        id: previewId,
        type: "pdf",
        title: previewTitle,
        url: previewUrl,
      };
    } else if (extension === "docx") {
      const html = await response.text();

      newPreview = {
        id: previewId,
        type: "docx",
        title: previewTitle,
        html,
      };
    } else {
      throw new Error("Preview is not supported for this file type.");
    }

    setPreviews((previous) => [...previous, newPreview]);
    setActivePreviewId(previewId);

  } catch (error) {
    setPreviewError(error.message || "Could not preview document.");
  } finally {
    setPreviewLoadingId(null);
  }
};

const handleClosePreview = (previewId) => {
  setPreviews((previous) => {
    const closingPreview = previous.find(
      (item) => item.id === previewId
    );

    if (closingPreview?.url) {
      window.URL.revokeObjectURL(closingPreview.url);
    }

    return previous.filter(
      (item) => item.id !== previewId
    );
  });

  setActivePreviewId((current) =>
    current === previewId ? null : current
  );

  setPreviewError("");
};

async function handleRestoreVersion(version) {
  if (!document) return;

  const confirmed = window.confirm(
    `Are you sure you want to restore Version ${version.version_number}?`
  );

  if (!confirmed) return;

  setError("");
  setRestoringVersionId(version.id);

  try {
    if (!token) {
      navigate("/");
      return;
    }

    const response = await fetch(
      `${API_BASE_URL}/documents/${document.id}/versions/${version.id}/restore`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.detail || "Could not restore document version."
      );
    }

    // Update current document information
    setDocument((current) => ({
      ...current,
      current_version: data.version_number,
      original_filename: data.original_filename,
      file_size: data.file_size,
    }));

    // Reload version history
    const historyResponse = await fetch(
      `${API_BASE_URL}/documents/${document.id}/versions`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (!historyResponse.ok) {
      throw new Error(
        "Restored successfully, but could not refresh version history."
      );
    }

    const historyData = await historyResponse.json();
    setVersionHistory(historyData);

  } catch (err) {
    setError(
      err.message || "Could not restore document version."
    );

  } finally {
    setRestoringVersionId(null);
  }
}


// Format file size into KB, MB or GB
function formatFileSize(bytes) {
  if (!bytes) return "0 KB";

  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  return `${(bytes / 1024).toFixed(2)} KB`;
}

// Format upload date and time
function formatDate(dateString) {
  if (!dateString) return "Unknown";

  return new Date(dateString).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Find uploader information using uploaded_by ID


return (
  <AppLayout user={user}>
    <div className="version-history-page">

      {/* PAGE HEADER */}
    <div className="version-history-heading">
        <button
            type="button"
            onClick={() => navigate("/dashboard")}
            className="back-dashboard-button"
        >
            ← Back to Dashboard
        </button>
        </div>

      {loading ? (
        <div className="version-page-loading">
          Loading version history...
        </div>

      ) : error ? (
        <div className="version-page-error">
          {error}
        </div>

      ) : document ? (
        <>
          {/* DOCUMENT INFORMATION */}
          <div className="version-document-info">

            <div className="version-document-title">
              <div className="version-document-icon">
                ▤
              </div>

              <div>
                  <h3>{document.title}</h3>

                  <p>{document.original_filename}</p>

                  <span
                    className={`document-visibility-badge ${
                      document.visibility === "public"
                        ? "visibility-public"
                        : "visibility-private"
                    }`}
                  >
                    {document.visibility === "public" ? "Public" : "Private"}
                  </span>
                </div>
            </div>

            <div className="version-summary-grid">

              <div className="version-summary-card">
                <span>Total Versions</span>
                <strong>{versionHistory.length}</strong>
              </div>

              <div className="version-summary-card">
                <span>Current Version</span>
                <strong>
                  {document.current_version ?? 1}
                </strong>
              </div>

              <div className="version-summary-card">
                <span>Current File Size</span>
                <strong>
                  {formatFileSize(document.file_size)}
                </strong>
              </div>

              <div className="version-summary-card">
                <span>Total Storage</span>
                <strong>
                  {formatFileSize(
                    versionHistory.reduce(
                      (total, version) =>
                        total + (version.file_size || 0),
                      0
                    )
                  )}
                </strong>
              </div>

            </div>
          </div>

          {/* VERSION LIST */}
          <div className="version-history-section">

            <div className="version-section-heading">
              <div>
                <h3>All Versions</h3>
                <p>Upload history and document information</p>
              </div>

              <span>
                {versionHistory.length} versions
              </span>
            </div>

            {versionHistory.length > 0 ? (
              <div className="version-history-list">

                {versionHistory.map((version) => {
                  

                  const isCurrent =
                    version.version_number ===
                    document.current_version;

                  return (
                    <article
                      className="version-history-card"
                      key={version.id}
                    >

                      <div className="version-card-header">
                        <div>
                          <h4>
                            Version {version.version_number}
                          </h4>

                          <p>{version.original_filename}</p>
                        </div>

                        {isCurrent && (
                          <span className="current-version-badge">
                            Current Version
                          </span>
                        )}
                      </div>

                      <div className="version-information-grid">

                        <div className="version-information-item">
                          <span>Uploaded By</span>
                          <strong>{version.uploader_name}</strong>
                          <small>{version.uploader_email}</small>
                        </div>

                        <div className="version-information-item">
                          <span>Upload Date & Time</span>
                          <strong>
                            {formatDate(version.created_at)}
                          </strong>
                        </div>

                        <div className="version-information-item">
                          <span>File Size</span>
                          <strong>
                            {formatFileSize(version.file_size)}
                          </strong>
                        </div>

                        <div className="version-information-item">
                          <span>Extraction Status</span>
                          <strong>
                            {version.extraction_status || "Unknown"}
                          </strong>
                        </div>

                      </div>

                     <div className="version-card-actions">

                  {/* Preview Version Button */}
                  <button
                    type="button"
                    className="preview-version-button"
                    onClick={() => handlePreviewVersion(version)}
                    disabled={previewLoadingId === version.id}
                  >
                    {previewLoadingId === version.id ? "Loading..." : "👁 Preview"}
                  </button>

                {/* Restore Version Button */}
                {!isCurrent && (
                  <button
                    type="button"
                    className="restore-version-button"
                    onClick={() =>
                      handleRestoreVersion(version)
                    }
                    disabled={restoringVersionId !== null}
                  >
                    {restoringVersionId === version.id
                      ? "Restoring..."
                      : "↶ Restore This Version"}
                  </button>
                )}

              </div>

                    </article>
                  );
                })}

              </div>
            ) : (
              <p>No version history found.</p>
            )}

          </div>
        </>
      ) : null}

    </div>
          {previewError && (
        <div className="preview-error">
          {previewError}
        </div>
      )}

     <DocumentPreviewModal
  previews={previews}
  activePreviewId={activePreviewId}
  onClose={handleClosePreview}
  onRestore={(id) => setActivePreviewId(id)}
  onMinimize={() => setActivePreviewId(null)}
/>
  </AppLayout>
);

}

export default VersionHistory;
