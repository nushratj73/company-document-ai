import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import API_BASE_URL from "../services/api";
import "../App.css";
import AppLayout from "../components/AppLayout";
import "./DepartmentManagement.css";
import Pagination from "../components/Pagination";


function DepartmentManagement() {
  const [departments, setDepartments] = useState([]);
  // Department Table Pagination
const [departmentsPerPage, setDepartmentsPerPage] = useState(10);
const [currentPage, setCurrentPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");
  const [currentUser, setCurrentUser] = useState(null);
// Check whether the current user can manage departments
const canManageDepartments =
  currentUser?.permissions?.includes("user_manage") || false;
  
const [newDepartment, setNewDepartment] = useState({
  name: "",
  description: "",
});
const [editingDepartmentId, setEditingDepartmentId] = useState(null);

const [editDepartment, setEditDepartment] = useState({
  name: "",
  description: "",
});

const [updating, setUpdating] = useState(false);

  const navigate = useNavigate();

  // Load logged-in user information
useEffect(() => {
  async function fetchCurrentUser() {
    const token = sessionStorage.getItem("access_token");

    if (!token) {
      navigate("/");
      return;
    }

    try {
      const response = await fetch(`${API_BASE_URL}/auth/me`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json();

      if (response.status === 401) {
        sessionStorage.removeItem("access_token");
        navigate("/");
        return;
      }

      if (!response.ok) {
        throw new Error(data.detail || "Failed to load user information.");
      }

      setCurrentUser(data);
    } catch (err) {
      setError(err.message);
    }
  }

  fetchCurrentUser();
}, [navigate]);

  // Create a new department
async function handleCreateDepartment(event) {
  event.preventDefault();

  setFormError("");
  setFormSuccess("");

  const token = sessionStorage.getItem("access_token");

  if (!token) {
    navigate("/");
    return;
  }

  setCreating(true);

  try {
    const response = await fetch(
      `${API_BASE_URL}/departments/`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(newDepartment),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.detail || "Failed to create department."
      );
    }

    setDepartments((previous) => [...previous, data]);

    setFormSuccess("Department created successfully!");

    setNewDepartment({
      name: "",
      description: "",
    });
  } catch (error) {
    setFormError(error.message);
  } finally {
    setCreating(false);
  }
}
// Update an existing department
async function handleUpdateDepartment(event) {
  event.preventDefault();

  setFormError("");
  setFormSuccess("");

  const token = sessionStorage.getItem("access_token");

  if (!token) {
    navigate("/");
    return;
  }

  setUpdating(true);

  try {
    const response = await fetch(
      `${API_BASE_URL}/departments/${editingDepartmentId}`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(editDepartment),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.detail || "Failed to update department."
      );
    }

    setDepartments((previous) =>
      previous.map((department) =>
        department.id === editingDepartmentId
          ? data
          : department
      )
    );

    setFormSuccess("Department updated successfully!");
    setEditingDepartmentId(null);
  } catch (error) {
    setFormError(error.message);
  } finally {
    setUpdating(false);
  }
}
// Open the edit form for a department
function startEditingDepartment(department) {
  setEditingDepartmentId(department.id);

  setEditDepartment({
    name: department.name,
    description: department.description || "",
  });

  setFormError("");
  setFormSuccess("");
  setShowCreateForm(false);
}

// Delete a department
async function handleDeleteDepartment(departmentId) {
  const confirmed = window.confirm(
    "Are you sure you want to delete this department?"
  );

  if (!confirmed) {
    return;
  }

  const token = sessionStorage.getItem("access_token");

  if (!token) {
    navigate("/");
    return;
  }

  try {
    const response = await fetch(
      `${API_BASE_URL}/departments/${departmentId}`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.detail || "Failed to delete department."
      );
    }

    setDepartments((previous) =>
      previous.filter(
        (department) => department.id !== departmentId
      )
    );

    setFormSuccess("Department deleted successfully!");
  } catch (error) {
    setFormError(error.message);
  }
}

  // Load departments from the backend
useEffect(() => {
  async function loadDepartments() {
    const token = sessionStorage.getItem("access_token");

    if (!token) {
      navigate("/");
      return;
    }
    
    try {
      const response = await fetch(
        `${API_BASE_URL}/departments/`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (response.status === 401) {
        sessionStorage.removeItem("access_token");
        navigate("/");
        return;
      }

      if (!response.ok) {
        throw new Error(
          response.status === 403
            ? "You are not authorized to manage departments."
            : "Failed to load departments."
        );
      }

      const data = await response.json();
      setDepartments(data);
    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  }

  loadDepartments();
}, [navigate]);
useEffect(() => {
  if (!showCreateForm && editingDepartmentId === null) return;

  const handleEscape = (event) => {
    if (event.key === "Escape") {
      setShowCreateForm(false);
      setEditingDepartmentId(null);
      setFormError("");
    }
  };

  window.addEventListener("keydown", handleEscape);

  return () => {
    window.removeEventListener("keydown", handleEscape);
  };
}, [showCreateForm, editingDepartmentId]);

// Department Pagination Calculation
const totalPages = Math.max(
  1,
  Math.ceil(departments.length / departmentsPerPage)
);

const startIndex = (currentPage - 1) * departmentsPerPage;

const currentDepartments = departments.slice(
  startIndex,
  startIndex + departmentsPerPage
);

// Keep current page valid after department deletion
useEffect(() => {
  const maxPage = Math.max(
    1,
    Math.ceil(departments.length / departmentsPerPage)
  );

  if (currentPage > maxPage) {
    setCurrentPage(maxPage);
  }
}, [departments.length, departmentsPerPage, currentPage]);


return (
  <AppLayout user={currentUser}>
    <div className="department-page">
    <div className="department-container">
        <div className="department-top-row">
                  <div className="department-summary">
            <div>
              <span>Total Departments</span>
              <h2>{departments.length}</h2>
            </div>
          </div>
{canManageDepartments && (
  <div className="department-toolbar">
    
<button
  type="button"
  onClick={() => {
    setShowCreateForm(true);
    setFormError("");
    setFormSuccess("");
    setEditingDepartmentId(null);
  }}
>
  + Create Department
</button>

  </div>
)}
         
          </div>
                      {/* Loading message */}
                      {loading && <p>Loading departments...</p>}
  
{/* Create Department Popup Modal */}

{canManageDepartments && showCreateForm && (
  <div
    className="department-modal-overlay"
    onClick={() => setShowCreateForm(false)}
  >
    <div
      className="department-form-card department-create-modal"
      onClick={(event) => event.stopPropagation()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-department-title"
    >
      <div className="department-modal-header">
        <h2 id="create-department-title">
          Create New Department
        </h2>

        <button
          type="button"
          className="department-modal-close"
          onClick={() => setShowCreateForm(false)}
          aria-label="Close"
        >
          &times;
        </button>
      </div>

      <form onSubmit={handleCreateDepartment}>
        <div className="department-form-group">
          <label>Department Name</label>

          <input
            type="text"
            value={newDepartment.name}
            onChange={(event) =>
              setNewDepartment({
                ...newDepartment,
                name: event.target.value,
              })
            }
            placeholder="Enter department name"
            minLength={2}
            maxLength={100}
            required
          />
        </div>

        <div className="department-form-group">
          <label>Description</label>

          <textarea
            value={newDepartment.description}
            onChange={(event) =>
              setNewDepartment({
                ...newDepartment,
                description: event.target.value,
              })
            }
            placeholder="Enter department description"
            rows={3}
          />
        </div>

        {formError && (
          <p className="department-error">
            {formError}
          </p>
        )}

        {formSuccess && (
          <p className="department-success">
            {formSuccess}
          </p>
        )}

        <div className="department-modal-actions">
          <button
            type="button"
            className="department-modal-cancel"
            onClick={() => setShowCreateForm(false)}
            disabled={creating}
          >
            Cancel
          </button>

          <button type="submit" disabled={creating}>
            {creating ? "Creating..." : "Create Department"}
          </button>
        </div>
      </form>
    </div>
  </div>
)}

{/* Edit Department Popup Modal */}

{canManageDepartments && editingDepartmentId !== null && (
  <div
    className="department-modal-overlay"
    onClick={() => {
      setEditingDepartmentId(null);
      setFormError("");
    }}
  >
    <div
      className="department-form-card department-create-modal"
      onClick={(event) => event.stopPropagation()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-department-title"
    >
      <div className="department-modal-header">
        <h2 id="edit-department-title">
          Edit Department
        </h2>

        <button
          type="button"
          className="department-modal-close"
          onClick={() => {
            setEditingDepartmentId(null);
            setFormError("");
          }}
          aria-label="Close"
        >
          &times;
        </button>
      </div>

      <form onSubmit={handleUpdateDepartment}>
        <div className="department-form-group">
          <label>Department Name</label>

          <input
            type="text"
            value={editDepartment.name}
            onChange={(event) =>
              setEditDepartment({
                ...editDepartment,
                name: event.target.value,
              })
            }
            minLength={2}
            maxLength={100}
            required
          />
        </div>

        <div className="department-form-group">
          <label>Description</label>

          <textarea
            value={editDepartment.description}
            onChange={(event) =>
              setEditDepartment({
                ...editDepartment,
                description: event.target.value,
              })
            }
            rows={3}
          />
        </div>

        {formError && (
          <p className="department-error">
            {formError}
          </p>
        )}

        {formSuccess && (
          <p className="department-success">
            {formSuccess}
          </p>
        )}

        <div className="department-modal-actions">
          <button
            type="button"
            className="department-modal-cancel"
            onClick={() => {
              setEditingDepartmentId(null);
              setFormError("");
            }}
            disabled={updating}
          >
            Cancel
          </button>

          <button type="submit" disabled={updating}>
            {updating ? "Updating..." : "Update Department"}
          </button>
        </div>
      </form>
    </div>
  </div>
)}
 
             {/* Error message */}
             {error && (
                 <p className="	department-error">{error}</p>
                )}

           {/* Department table */}
           <Pagination
            totalItems={departments.length}
            currentPage={currentPage}
            itemsPerPage={departmentsPerPage}
            onPageChange={setCurrentPage}
            onItemsPerPageChange={(value) => {
              setDepartmentsPerPage(value);
              setCurrentPage(1);
            }}
            position="top"
          />
            {!loading && !error && (
     
     
  <div className="department-table-wrapper">
    <table className="department-table">
      <thead>
        <tr>
          <th>ID</th>
          <th>Department Name</th>
          <th>Description</th>
          <th>Actions</th>
        </tr>
      </thead>

      <tbody>
        {currentDepartments.map((department) => (
          <tr key={department.id}>
            <td>{department.id}</td>
            <td className="department-name">
              {department.name}
            </td>
            <td>
              {department.description || "—"}
            </td>
           <td>

             {canManageDepartments && (
              <>
        <button
          onClick={() => startEditingDepartment(department)}
        >
          Edit
        </button>

        <button
          onClick={() => handleDeleteDepartment(department.id)}
        >
          Delete
        </button>
      </> 
     )} 
      </td>
                </tr>
        ))}
      </tbody>
    </table>
  </div>
  
)}
<Pagination
  totalItems={departments.length}
  currentPage={currentPage}
  itemsPerPage={departmentsPerPage}
  onPageChange={setCurrentPage}
  onItemsPerPageChange={(value) => {
    setDepartmentsPerPage(value);
    setCurrentPage(1);
  }}
  position="bottom"
/>

        </div>
      </div>
    </AppLayout>
  );
}

export default DepartmentManagement;