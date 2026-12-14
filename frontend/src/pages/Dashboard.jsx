import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import API_BASE_URL from "../services/api";
import AppLayout from "../components/AppLayout";
import "./Dashboard.css";
import DocumentPreviewModal from "../components/DocumentPreviewModal";
import AIAssistant from "./ai-assistant/AIAssistant";

function formatFileSize(bytes) {
  if (!bytes) return "0 KB";

  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(2)} MB`
    : `${(bytes / 1024).toFixed(2)} KB`;
}

function formatDate(dateValue) {
  if (!dateValue) return "Date unavailable";

  return new Date(dateValue).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function Dashboard() {
  const [user, setUser] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [departments, setDepartments] = useState([]);

  const [error, setError] = useState("");

  const [searchError, setSearchError] = useState("");

const [loadingDocuments, setLoadingDocuments] = useState(true);
const [searchLoading, setSearchLoading] = useState(false);
const [isSearchActive, setIsSearchActive] = useState(false);

// Load More pagination states
const [hasMore, setHasMore] = useState(false);
const [searchOffset, setSearchOffset] = useState(0);
const [loadingMore, setLoadingMore] = useState(false);

  const [downloadingId, setDownloadingId] = useState(null);
  const [downloadError, setDownloadError] = useState("");

  const [previewLoadingId, setPreviewLoadingId] = useState(null);
  const [previewError, setPreviewError] = useState("");

  const [previews, setPreviews] = useState([]);
  const [activePreviewId, setActivePreviewId] = useState(null);

  const [documentToDelete, setDocumentToDelete] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [toast, setToast] = useState(null);

  const [documentToUploadVersion, setDocumentToUploadVersion] = useState(null);
  const [versionFile, setVersionFile] = useState(null);
  const [versionUploadLoading, setVersionUploadLoading] = useState(false);
  const [versionUploadError, setVersionUploadError] = useState("");

  const [searchTerm, setSearchTerm] = useState("");
  const [activeFilter, setActiveFilter] = useState("All");

  const [question, setQuestion] = useState("");
const [isAssistantOpen, setIsAssistantOpen] = useState(false);
const [chatMessages, setChatMessages] = useState([]);

// AI Assistant Chat History states
const [isChatHistoryOpen, setIsChatHistoryOpen] = useState(true);
const [isRecentChatsOpen, setIsRecentChatsOpen] = useState(true);
const [visibleHistoryCount, setVisibleHistoryCount] = useState(15);

// Selected conversation
const [activeChatId, setActiveChatId] = useState(null);

const [openMenuId, setOpenMenuId] = useState(null);

  const navigate = useNavigate();

  const token = sessionStorage.getItem("access_token");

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
    async function loadDashboard() {
      if (!token) {
        navigate("/");
        return;
      }

      try {
        // Step 1: Load logged-in user
        const userResponse = await fetch(
          `${API_BASE_URL}/auth/me`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (!userResponse.ok) {
          sessionStorage.removeItem("access_token");
          navigate("/");
          return;
        }

        const userData = await userResponse.json();
        setUser(userData);

        // Step 2: Load authorized documents
        const documentResponse = await fetch(
          `${API_BASE_URL}/documents/`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (!documentResponse.ok) {
          const data = await documentResponse.json();

          throw new Error(
            data.detail || "Could not load documents."
          );
        }

        const documentData = await documentResponse.json();

        setDocuments(documentData);

        // Step 3: Load department information
        try {
          const departmentResponse = await fetch(
            `${API_BASE_URL}/departments/`,
            {
              headers: {
                Authorization: `Bearer ${token}`,
              },
            }
          );

          if (departmentResponse.ok) {
            const departmentData =
              await departmentResponse.json();

            setDepartments(departmentData);
          }
        } catch {
          console.warn("Could not load department information.");
        }

      } catch (err) {
        setError(
          err.message || "Could not connect to the server."
        );

      } finally {
        setLoadingDocuments(false);
      }
    }

    loadDashboard();
  }, [navigate, token]);
// Automatically refresh document processing status
async function refreshDocumentStatuses(signal) {
  if (!token) return;

  try {
    const response = await fetch(
      `${API_BASE_URL}/documents/`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
         signal: signal,
      }
    );

    if (!response.ok) {
      return;
    }

    const data = await response.json();

    setDocuments(data);

  } catch (err) {
    console.warn(
      "Could not refresh document processing status.",
      err
    );
  }
}
// Automatically check pending document processing


useEffect(() => {
  // Stop background refresh while search is active
  if (!token || isSearchActive) {
    return;
  }

  // Create controller to cancel ongoing refresh requests
  const controller = new AbortController();

  const intervalId = setInterval(() => {
    refreshDocumentStatuses(controller.signal);
  }, 5000);

  return () => {
    clearInterval(intervalId);

    // Cancel any ongoing background request
    controller.abort();
  };
}, [token, isSearchActive]);



  // Get department name
  function getDepartmentName(departmentId) {
    const department = departments.find(
  (item) => String(item.id) === String(departmentId)
);

    return department
      ? department.name
      : `Department ${departmentId}`;
  }


// Search API integration
async function handleSearch(event) {
  event.preventDefault();

  const query = searchTerm.trim();
  setIsSearchActive(Boolean(query));

  setSearchError("");

  // Reset pagination for a new search
  setSearchOffset(0);
  setHasMore(false);

  // Empty search: reload all authorized documents
  if (!query) {
    setIsSearchActive(false);
    try {
      setSearchLoading(true);

      const response = await fetch(
        `${API_BASE_URL}/documents/`,
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Could not load documents."
        );
      }

      setDocuments(data);

    } catch (err) {
      setSearchError(
        err.message || "Could not load documents."
      );

    } finally {
      setSearchLoading(false);
    }

    return;
  }

  // Keyword search: load first 20 matching documents
  try {
    setSearchLoading(true);

    const response = await fetch(
      `${API_BASE_URL}/documents/search?q=${encodeURIComponent(query)}&page_size=20&offset=0`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.detail || "Document search failed."
      );
    }

    // Backend returns { items, has_more }
    setDocuments(data.items || []);
    setHasMore(data.has_more || false);
    setSearchOffset((data.items || []).length);

  } catch (err) {
    setSearchError(
      err.message || "Could not search documents."
    );

  } finally {
    setSearchLoading(false);
  }
}


// Load the next batch of search results
async function handleLoadMore() {
  const query = searchTerm.trim();

  if (!query || !hasMore || loadingMore) {
    return;
  }

  try {
    setLoadingMore(true);
    setSearchError("");

    const response = await fetch(
      `${API_BASE_URL}/documents/search?q=${encodeURIComponent(query)}&page_size=20&offset=${searchOffset}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.detail || "Could not load more documents."
      );
    }

    // Append new documents without removing previous results
    setDocuments((previousDocuments) => [
      ...previousDocuments,
      ...data.items,
    ]);

    // Update pagination information
    setHasMore(data.has_more);
    setSearchOffset((previousOffset) =>
      previousOffset + data.items.length
    );

  } catch (err) {
    setSearchError(
      err.message || "Could not load more documents."
    );

  } finally {
    setLoadingMore(false);
  }
}

// Download an authorized document
async function handleDownload(doc) {
  setDownloadError("");
  setDownloadingId(doc.id);

  try {
    if (!token) {
      navigate("/");
      return;
    }

    // Call the protected FastAPI download endpoint
    const response = await fetch(
      `${API_BASE_URL}/documents/${doc.id}/download`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    // Handle backend errors
    if (!response.ok) {
      let errorMessage = "Could not download document.";

      try {
        const data = await response.json();
        errorMessage = data.detail || errorMessage;
      } catch {
        // Keep the default error message
      }

      throw new Error(errorMessage);
    }

    // Convert the response into a downloadable file
    const blob = await response.blob();

    // Create a temporary browser URL
    const downloadUrl = window.URL.createObjectURL(blob);

    // Create a temporary download link
    const link = document.createElement("a");

    link.href = downloadUrl;
    link.download = doc.original_filename;

    document.body.appendChild(link);

    // Start downloading
    link.click();

    // Clean up temporary elements
    link.remove();
    window.URL.revokeObjectURL(downloadUrl);

  } catch (err) {
    setDownloadError(
      err.message || "Could not download document."
    );

  } finally {
    setDownloadingId(null);
  }
}

// Preview an authorized PDF or DOCX document

async function handlePreview(doc) {
  setPreviewError("");
  setPreviewLoadingId(doc.id);

  const previewId = `document-${doc.id}-current`;

  // If this document is already open, restore it instead of fetching again
  const existingPreview = previews.find(
    (item) => item.id === previewId
  );

  if (existingPreview) {
    setActivePreviewId(previewId);
    setPreviewLoadingId(null);
    return;
  }

  try {
    if (!token) {
      navigate("/");
      return;
    }

    const response = await fetch(
      `${API_BASE_URL}/documents/${doc.id}/preview`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (!response.ok) {
      let errorMessage = "Could not preview document.";

      try {
        const data = await response.json();
        errorMessage = data.detail || errorMessage;
      } catch {
        // Keep default error message
      }

      throw new Error(errorMessage);
    }

    const extension = doc.original_filename
      .split(".")
      .pop()
      .toLowerCase();

    let newPreview;

    if (extension === "pdf") {
      const blob = await response.blob();
      const previewUrl = window.URL.createObjectURL(blob);

      newPreview = {
        id: previewId,
        type: "pdf",
        title: doc.title,
        url: previewUrl,
      };
    } else if (extension === "docx") {
      const html = await response.text();

      newPreview = {
        id: previewId,
        type: "docx",
        title: doc.title,
        html: html,
      };
    } else {
      throw new Error("Unsupported document format.");
    }

    setPreviews((previous) => [
      ...previous,
      newPreview,
    ]);

    setActivePreviewId(previewId);

  } catch (err) {
    setPreviewError(
      err.message || "Could not preview document."
    );
  } finally {
    setPreviewLoadingId(null);
  }
}


// Close document preview

function handleClosePreview(previewId) {
  setPreviews((previous) => {
    const closingPreview = previous.find(
      (item) => item.id === previewId
    );

    // Release PDF blob URL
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
}

// Delete an authorized document using FastAPI
async function handleDeleteDocument() {
  if (!documentToDelete) return;

  const doc = documentToDelete;

  setDeleteError("");
  setDeletingId(doc.id);

  try {
    if (!token) {
      navigate("/");
      return;
    }

    // Call FastAPI soft-delete endpoint
    const response = await fetch(
      `${API_BASE_URL}/documents/${doc.id}`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    // Handle API errors
    if (!response.ok) {
      let errorMessage = "Could not delete document.";

      try {
        const data = await response.json();
        errorMessage = data.detail || errorMessage;
      } catch {
        // Keep default error message
      }

      throw new Error(errorMessage);
    }

    // Remove deleted document from Dashboard list
    setDocuments((currentDocuments) =>
      currentDocuments.filter(
        (item) => item.id !== doc.id
      )
    );

    // Close confirmation dialog
    setDocumentToDelete(null);

    // Show success message
    setToast({
  type: "success",
  message: `"${doc.title}" was deleted successfully.`,
});
  } catch (err) {
    setDeleteError(
      err.message || "Could not delete document."
    );

  } finally {
    setDeletingId(null);
  }
}


// Upload a new document version
async function handleUploadNewVersion(event) {
  event.preventDefault();

  if (!documentToUploadVersion || !versionFile) {
    setVersionUploadError("Please select a PDF or DOCX file.");
    return;
  }

  setVersionUploadError("");
  setVersionUploadLoading(true);

  try {
    if (!token) {
      navigate("/");
      return;
    }

    const formData = new FormData();
    formData.append("file", versionFile);

    const response = await fetch(
      `${API_BASE_URL}/documents/${documentToUploadVersion.id}/versions`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.detail || "Could not upload new document version."
      );
    }

    // Update document information in Dashboard
    setDocuments((currentDocuments) =>
      currentDocuments.map((doc) =>
        doc.id === documentToUploadVersion.id
          ? {
              ...doc,
              current_version: data.version_number,
              original_filename: data.original_filename,
              file_size: data.file_size,
            }
          : doc
      )
    );

   setToast({
  type: "success",
  message: `New version ${data.version_number} uploaded successfully.`,
});

    // Close upload modal and clear selected file
    setDocumentToUploadVersion(null);
    setVersionFile(null);

  } catch (err) {
    setVersionUploadError(
      err.message || "Could not upload new document version."
    );
  } finally {
    setVersionUploadLoading(false);
  }
}

// Close More menu when clicking outside
useEffect(() => {
  if (openMenuId === null) return;

  function handleClickOutside(event) {
    if (!event.target.closest(".document-more-wrapper")) {
      setOpenMenuId(null);
    }
  }

  document.addEventListener("mousedown", handleClickOutside);

  return () => {
    document.removeEventListener("mousedown", handleClickOutside);
  };
}, [openMenuId]);

// Automatically hide toast notification
useEffect(() => {
  if (!toast) return;

  const timer = setTimeout(() => {
    setToast(null);
  }, 3500);

  return () => clearTimeout(timer);
}, [toast]);

  // AI Assistant placeholder

function handleAskQuestion(event) {
  event.preventDefault();

  const trimmedQuestion = question.trim();

  if (!trimmedQuestion) return;

  setChatMessages((previousMessages) => [
    ...previousMessages,
    {
      id: Date.now(),
      role: "user",
      content: trimmedQuestion,
    },
    {
      id: Date.now() + 1,
      role: "assistant",
      content:
        "Your question has been received. AI document answering is not connected yet. Please try again after the AI service is enabled.",
    },
  ]);

  setQuestion("");
}


  if (error) {
    return (
      <div className="dashboard-error">
        {error}
      </div>
    );
  }

  if (!user) {
    return (
      <div className="dashboard-loading">
        Loading your dashboard...
      </div>
    );
  }

  const roleName =
    typeof user.role === "string"
      ? user.role.trim().toLowerCase()
      : user.role?.name?.trim().toLowerCase() || "";


  const canUpload = [
    "admin",
    "manager",
    "finance & accounts",
  ].includes(roleName);


  // Department filters
const departmentFilters = [
  "All",
  "Public Documents",
  ...new Set(
    documents
      .filter((doc) => doc.visibility !== "public")
      .map((doc) => getDepartmentName(doc.department_id))
  ),
];

 // Filter documents by department or visibility
const filteredDocuments = documents.filter((doc) => {
  if (activeFilter === "All") {
    return true;
  }

  if (activeFilter === "Public Documents") {
    return doc.visibility === "public";
  }

  return (
    doc.visibility !== "public" &&
    getDepartmentName(doc.department_id) === activeFilter
  );
});
  return (
    <AppLayout
    user={user}
    isAIAssistantOpen={isAssistantOpen}
    assistantSidebar={
      isAssistantOpen ? (
        <aside className="chat-history-sidebar">
          {/* Chat History sidebar will be added here */}
        </aside>
      ) : null
    }
   assistantContent={
  isAssistantOpen ? (
    <AIAssistant
      onClose={() => setIsAssistantOpen(false)}
    />
  ) : null
}
  >

      {toast && (
  <div className={`toast-notification toast-${toast.type}`}>
    <span>{toast.message}</span>

    <button
      type="button"
      onClick={() => setToast(null)}
      aria-label="Close notification"
    >
      ×
    </button>
  </div>
)}

<>
  {/* DOCUMENT SEARCH SECTION */}
  <section className="document-search-section">

    {/* FIXED TOOLBAR */}
    <div className="dashboard-fixed-toolbar">

      {/* SEARCH FORM */}
      <form className="search-box" onSubmit={handleSearch}>
        <span>⌕</span>

        <input
          type="text"
          placeholder="Search title, filename, or document content..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />

        <button type="submit" disabled={searchLoading}>
          {searchLoading ? "Searching..." : "Search"}
        </button>
      </form>

      {searchError && (
        <div className="search-error">{searchError}</div>
      )}

      {downloadError && (
        <div className="download-error">{downloadError}</div>
      )}

      {previewError && (
        <div className="preview-error">{previewError}</div>
      )}

      {/* DEPARTMENT FILTERS */}
      <div className="document-filters">
        <span className="filter-label">Department</span>

        {departmentFilters.map((filter) => (
          <button
            type="button"
            key={filter}
            className={`filter-button ${
              activeFilter === filter ? "selected" : ""
            }`}
            onClick={() => setActiveFilter(filter)}
          >
            {filter}
          </button>
        ))}
      </div>

      {/* DOCUMENT HEADING */}
      <div className="document-section-heading">
        <h2>Company Documents</h2>

        <span>
          {loadingDocuments || searchLoading
            ? "Loading..."
            : `${filteredDocuments.length} documents`}
        </span>
      </div>

    </div>

    {/* SCROLLABLE DOCUMENT LIST */}
    <div className="document-list-scroll">

      {loadingDocuments ? (
        <div className="dashboard-loading">
          Loading authorized documents...
        </div>

      ) : searchLoading ? (
        <div className="dashboard-loading">
          Searching documents...
        </div>

      ) : filteredDocuments.length > 0 ? (
        <>
        <div className="document-grid">
          {filteredDocuments.map((doc) => (
            <article className="document-card" key={doc.id}>


<div className="document-card-top">

  <div className="document-icon">▤</div>

  <div className="document-card-badges">

    <span className="document-category">
      {getDepartmentName(doc.department_id)}
    </span>

    <span className="document-status-badge">
      {doc.extraction_status || "Processing"}
    </span>

  </div>

</div>


              <h3>{doc.title}</h3>

              <p>{doc.original_filename}</p>


<div className="document-card-footer">

  <span>
    {doc.original_filename?.split(".").pop()?.toUpperCase() || "FILE"}
  </span>

  <span>{formatFileSize(doc.file_size)}</span>

  <span>Version {doc.current_version ?? 1}</span>

  <span>{formatDate(doc.created_at)}</span>

</div>


<div className="document-card-actions">

  {/* QUICK ACTION: PREVIEW */}
  <button
    type="button"
    className="preview-button"
    onClick={() => handlePreview(doc)}
    disabled={previewLoadingId === doc.id}
  >
    {previewLoadingId === doc.id
      ? "Loading..."
      : "👁 Preview"}
  </button>

  {/* QUICK ACTION: DOWNLOAD */}
  <button
    type="button"
    className="download-button"
    onClick={() => handleDownload(doc)}
    disabled={downloadingId === doc.id}
  >
    {downloadingId === doc.id
      ? "Downloading..."
      : "↓ Download"}
  </button>

  {/* MORE MENU */}
  <div className="document-more-wrapper">

    <button
      type="button"
      className={`more-button ${
  openMenuId === doc.id ? "active" : ""
}`}
      onClick={() =>
        setOpenMenuId(
          openMenuId === doc.id ? null : doc.id
        )
      }
      aria-expanded={openMenuId === doc.id}
    >
      ••• More
    </button>

    {openMenuId === doc.id && (
  <>
    <div
      className="document-menu-backdrop"
      onClick={() => setOpenMenuId(null)}
    />

    <div className="document-more-menu">

        {canUpload && (
          <button
            type="button"
            onClick={() => {
              setOpenMenuId(null);
              setVersionUploadError("");
              setVersionFile(null);
              setDocumentToUploadVersion(doc);
            }}
          >
            ↑ Upload New Version
          </button>
        )}

        <button
            type="button"
            onClick={() => {
              setOpenMenuId(null);
              navigate(`/documents/${doc.id}/versions`);
            }}
          >
            🕘 Version History
          </button>
        <button
          type="button"
          className="more-delete-button"
          onClick={() => {
            setOpenMenuId(null);
            setDeleteError("");
            setDocumentToDelete(doc);
          }}
        >
          🗑 Delete Document
        </button>

          </div>
  </>
)}
  </div>

</div>


            </article>
          ))}
        </div>

        {/* LOAD MORE BUTTON */}
        {hasMore && searchTerm.trim() && (
          <div className="load-more-container">
            <button
              type="button"
              className="load-more-button"
              onClick={handleLoadMore}
              disabled={loadingMore}
            >
              {loadingMore ? "Loading more..." : "Load More"}
            </button>
          </div>
        )}

         </>

      ) : (

        <div className="no-documents">
          {documents.length === 0
            ? "No documents available or no matching documents found."
            : "No matching documents found."}
        </div>

      )}

    </div>

  </section>



      {/* DOCUMENT VERSION UPLOAD MODAL */}
{documentToUploadVersion && (
  <div
    className="version-upload-modal-overlay"
    onClick={() => {
      if (!versionUploadLoading) {
        setDocumentToUploadVersion(null);
        setVersionFile(null);
        setVersionUploadError("");
      }
    }}
  >
    <div
      className="version-upload-modal"
      onClick={(event) => event.stopPropagation()}
    >
      <div className="version-upload-modal-header">
        <div>
          <h2>Upload New Version</h2>
          <p>{documentToUploadVersion.title}</p>
        </div>

        <button
          type="button"
          onClick={() => {
            setDocumentToUploadVersion(null);
            setVersionFile(null);
            setVersionUploadError("");
          }}
          disabled={versionUploadLoading}
        >
          ×
        </button>
      </div>

      <form onSubmit={handleUploadNewVersion}>
        <label htmlFor="version-file">
          Select New PDF or DOCX File
        </label>

        <input
          id="version-file"
          type="file"
          accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          onChange={(event) => {
            setVersionFile(event.target.files?.[0] || null);
            setVersionUploadError("");
          }}
          disabled={versionUploadLoading}
          required
        />

        {versionFile && (
          <div className="selected-version-file">
            <strong>Selected file:</strong>
            <p>{versionFile.name}</p>
            <small>{formatFileSize(versionFile.size)}</small>
          </div>
        )}

        <p className="version-upload-hint">
          Only PDF and DOCX files are supported. The backend will
          validate the file type and size.
        </p>

        {versionUploadError && (
          <div className="version-upload-error">
            {versionUploadError}
          </div>
        )}

        <div className="version-upload-modal-actions">
          <button
            type="button"
            className="cancel-version-upload-button"
            onClick={() => {
              setDocumentToUploadVersion(null);
              setVersionFile(null);
              setVersionUploadError("");
            }}
            disabled={versionUploadLoading}
          >
            Cancel
          </button>

          <button
            type="submit"
            className="confirm-version-upload-button"
            disabled={!versionFile || versionUploadLoading}
          >
            {versionUploadLoading
              ? "Uploading..."
              : "Upload New Version"}
          </button>
        </div>
      </form>
    </div>
  </div>
)}

{/* DOCUMENT PREVIEW MODAL */}

<DocumentPreviewModal
  previews={previews}
  activePreviewId={activePreviewId}
  onClose={handleClosePreview}
  onRestore={(id) => setActivePreviewId(id)}
  onMinimize={() => setActivePreviewId(null)}
/>

{/* DOCUMENT DELETE CONFIRMATION MODAL */}
{documentToDelete && (
  <div
    className="delete-modal-overlay"
    onClick={() => {
      if (!deletingId) {
        setDocumentToDelete(null);
        setDeleteError("");
      }
    }}
  >
    <div
      className="delete-modal"
      onClick={(event) => event.stopPropagation()}
    >
      <h2>Delete Document?</h2>

      <p>
        Are you sure you want to delete
        <strong> {documentToDelete.title}</strong>?
      </p>

      <p>
        This document will be moved to deleted status.
      </p>

      {deleteError && (
        <div className="delete-error">
          {deleteError}
        </div>
      )}

      <div className="delete-modal-actions">

        <button
          type="button"
          className="cancel-delete-button"
          onClick={() => {
            setDocumentToDelete(null);
            setDeleteError("");
          }}
          disabled={deletingId === documentToDelete.id}
        >
          Cancel
        </button>

        <button
          type="button"
          className="confirm-delete-button"
          onClick={handleDeleteDocument}
          disabled={deletingId === documentToDelete.id}
        >
          {deletingId === documentToDelete.id
            ? "Deleting..."
            : "Yes, Delete"}
        </button>

      </div>
    </div>
  </div>
)}


{/* FLOATING AI ASSISTANT BUTTON */}

<button
  type="button"
  className="ai-floating-button"
  onClick={() => setIsAssistantOpen((previous) => !previous)}
>
  <span className="ai-button-icon">✦</span>
 Ask AI
</button>
      </>
    </AppLayout>
  );
}

export default Dashboard;
