
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import API_BASE_URL from "../services/api";
import AppLayout from "../components/AppLayout";
import "./DocumentUpload.css";

function getRoleName(user) {
  const role = user?.role;

  if (typeof role === "string") {
    return role.trim().toLowerCase();
  }

  return (role?.name || user?.role_name || "")
    .trim()
    .toLowerCase();
}

function formatApiError(data) {
  const detail = data?.detail ?? data?.message ?? data;

  if (typeof detail === "string") {
    return detail;
  }

  if (Array.isArray(detail)) {
    return detail
      .map((item) => item.msg || JSON.stringify(item))
      .join(", ");
  }

  return "Something went wrong. Please try again.";
}

function DocumentUpload() {
  const navigate = useNavigate();

  const [user, setUser] = useState(null);
  const [departments, setDepartments] = useState([]);

  const [title, setTitle] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [departmentId, setDepartmentId] = useState("");
  const [visibility, setVisibility] = useState("private");

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const token = sessionStorage.getItem("access_token");

  const roleName = getRoleName(user);
  const isAdmin = roleName === "admin";

  const canUpload = [
    "admin",
    "manager",
    "finance & accounts",
  ].includes(roleName);

  useEffect(() => {
    async function loadPageData() {
      if (!token) {
        navigate("/");
        return;
      }

      try {
        // Load logged-in user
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

        const currentRole = getRoleName(userData);

        // Check upload permission at frontend level
        const allowedRoles = [
          "admin",
          "manager",
          "finance & accounts",
        ];

        if (!allowedRoles.includes(currentRole)) {
          setError(
            "You do not have permission to upload documents."
          );
          return;
        }

        // Only Admin needs the department list
        if (currentRole === "admin") {
          const departmentResponse = await fetch(
            `${API_BASE_URL}/departments/`,
            {
              headers: {
                Authorization: `Bearer ${token}`,
              },
            }
          );

          if (!departmentResponse.ok) {
            const data = await departmentResponse.json();
            throw new Error(formatApiError(data));
          }

          const departmentData = await departmentResponse.json();
          setDepartments(departmentData);
        }

      } catch (err) {
        setError(
          err.message || "Could not connect to the server."
        );
      } finally {
        setLoading(false);
      }
    }

    loadPageData();
  }, [navigate, token]);

  function handleFileChange(event) {
    setError("");
    setSuccess("");

    const file = event.target.files?.[0];

    if (!file) {
      setSelectedFile(null);
      return;
    }

    const extension = file.name
      .split(".")
      .pop()
      .toLowerCase();

    if (!["pdf", "docx"].includes(extension)) {
      setError("Only PDF and DOCX files are allowed.");
      event.target.value = "";
      setSelectedFile(null);
      return;
    }

    if (file.size > 30 * 1024 * 1024) {
      setError("File size cannot exceed 30 MB.");
      event.target.value = "";
      setSelectedFile(null);
      return;
    }

    if (file.size === 0) {
      setError("Empty files are not allowed.");
      event.target.value = "";
      setSelectedFile(null);
      return;
    }

    setSelectedFile(file);
  }

  async function handleUpload(event) {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!selectedFile) {
      setError("Please select a document.");
      return;
    }

    if (isAdmin && !departmentId) {
      setError("Please select a department.");
      return;
    }

    const formData = new FormData();

    formData.append("file", selectedFile);
    formData.append("visibility", visibility);

    if (title.trim()) {
      formData.append("title", title.trim());
    }

    // Admin selects a target department
    if (isAdmin) {
      formData.append("department_id", departmentId);
    }

    try {
      setUploading(true);

      const response = await fetch(
        `${API_BASE_URL}/documents/upload`,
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
        throw new Error(formatApiError(data));
      }

      setSuccess(
        `Document "${data.title}" uploaded successfully!`
      );

      setTitle("");
      setSelectedFile(null);
      setDepartmentId("");
      setVisibility("private");

      const fileInput = document.getElementById(
        "document-file"
      );

      if (fileInput) {
        fileInput.value = "";
      }

    } catch (err) {
      setError(
        err.message || "Document upload failed."
      );
    } finally {
      setUploading(false);
    }
  }

  function handleLogout() {
    sessionStorage.removeItem("access_token");
    navigate("/");
  }

    if (loading) {
    return (
      <AppLayout user={user}>
        <div className="upload-page">
          <div className="upload-loading" style={{ color: "#94a3b8", padding: "40px" }}>
            Loading upload page...
          </div>
        </div>
      </AppLayout>
    );
  }
  if (!canUpload) {
    return (
      <AppLayout user={user}>
        <div className="upload-page">
          <div className="upload-access-denied">
            <h2>Access Denied</h2>
            <p>
        {error ||
                "You do not have permission to upload documents."}
            </p>

            <button onClick={() => navigate("/dashboard")}>
              Back to Dashboard
            </button>
          </div>
        </div>
      </AppLayout>
    );
  }

    return (
  <AppLayout user={user}>
    <div className="upload-page">
      <main className="upload-content">

        <div className="upload-card">

          <div className="upload-card-heading">
            <h2>Document Information</h2>
            <p>
              Select a document and provide its information.
            </p>
          </div>

          <form onSubmit={handleUpload}>

            <div className="upload-form-group">
              <label htmlFor="document-title">
                Document Title
                <span className="optional-label">
                  (Optional)
                </span>
              </label>

              <input
                id="document-title"
                type="text"
                placeholder="Enter document title"
                value={title}
                maxLength={255}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            {isAdmin && (
              <div className="upload-form-group">
                <label htmlFor="department">
                  Select Department
                  <span className="required-mark">*</span>
                </label>

                <select
                  id="department"
                  value={departmentId}
                  onChange={(e) =>
                    setDepartmentId(e.target.value)
                  }
                  required
                >
                  <option value="">
                    Choose a department
                  </option>

                  {departments.map((department) => (
                    <option
                      key={department.id}
                      value={department.id}
                    >
                      {department.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {!isAdmin && (
              <div className="upload-department-notice">
                <strong>Department assignment</strong>
                <p>
                  Your documents will automatically be assigned
                  to your department.
                </p>
              </div>
            )}
              <div className="upload-form-group">
                <label htmlFor="document-visibility">
                  Document Visibility
                  <span className="required-mark">*</span>
                </label>

                <select
                  id="document-visibility"
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value)}
                  required
                >
                  <option value="private">
                    Private — Only your department
                  </option>

                  <option value="public">
                    Public — Everyone in the company
                  </option>
                </select>

                <small>
                  Public documents can be viewed by all authorized company users.
                </small>
              </div>
            <div className="upload-form-group">
              <label htmlFor="document-file">
                Select Document
                <span className="required-mark">*</span>
              </label>

              <div className="upload-file-box">
                <div className="upload-file-icon">
                  ⇧
                </div>

                <h3>Choose a document to upload</h3>

                <p>
                  PDF or DOCX files only. Maximum file size: 30 MB.
                </p>

                <input
                  id="document-file"
                  type="file"
                  accept=".pdf,.docx"
                  onChange={handleFileChange}
                  required
                />

                <label
                  htmlFor="document-file"
                  className="browse-file-button"
                >
                  Browse Files
                </label>

                {selectedFile && (
                  <div className="selected-file">
                    <strong>{selectedFile.name}</strong>
                    <span>
                      {(selectedFile.size / (1024 * 1024)).toFixed(2)}
                      {" "}MB
                    </span>
                  </div>
                )}
              </div>
            </div>

            {error && (
              <div className="upload-error">
                {error}
              </div>
            )}

            {success && (
              <div className="upload-success">
                {success}
              </div>
            )}

            <div className="upload-actions">
              <button
                type="button"
                className="upload-cancel-button"
                onClick={() => navigate("/dashboard")}
                disabled={uploading}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="upload-submit-button"
                disabled={uploading || !selectedFile}
              >
                {uploading
                  ? "Uploading..."
                  : "Upload Document"}
              </button>
            </div>

          </form>
        </div>

      </main>
    </div>   
  </AppLayout>
  );
}

export default DocumentUpload;
