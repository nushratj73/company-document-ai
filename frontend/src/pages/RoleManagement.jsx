
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import API_BASE_URL from "../services/api";
import AppLayout from "../components/AppLayout";
import "./RoleManagement.css";
import "../App.css";
import Pagination from "../components/Pagination";

function RoleManagement() {
  const [roles, setRoles] = useState([]);

    // Role Table Pagination
  const [rolesPerPage, setRolesPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [showCreateForm, setShowCreateForm] = useState(false);

  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");

  const [creating, setCreating] = useState(false);
  const [updating, setUpdating] = useState(false);

  const [editingRoleId, setEditingRoleId] = useState(null);

  const [editRole, setEditRole] = useState({
    description: "",
    permissions: [],
  });

  const [newRole, setNewRole] = useState({
    name: "",
    description: "",
    permissions: [],
  });
  const [currentUser, setCurrentUser] = useState(null);
  const canManageRoles =
  currentUser?.permissions?.includes("role_manage") || false;

  const navigate = useNavigate();

  // Create a new role
  async function handleCreateRole(event) {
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
      const response = await fetch(`${API_BASE_URL}/roles/`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...newRole,
          name: newRole.name.trim(),
          description: newRole.description.trim() || null,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Failed to create role.");
      }

      setRoles((previousRoles) => [...previousRoles, data]);

      setFormSuccess("Role created successfully!");

      setNewRole({
        name: "",
        description: "",
        permissions: [],
      });
    } catch (error) {
      setFormError(error.message);
    } finally {
      setCreating(false);
    }
  }

  // Load existing role information into the edit form
  function handleEditClick(role) {
    setEditingRoleId(role.id);

    setEditRole({
      description: role.description || "",
      permissions: [...role.permissions],
    });

    setFormError("");
    setFormSuccess("");
    setShowCreateForm(false);
  }

  // Update an existing role
  async function handleUpdateRole(event) {
    event.preventDefault();

    setUpdating(true);
    setFormError("");
    setFormSuccess("");

    try {
      const token = sessionStorage.getItem("access_token");

      if (!token) {
        navigate("/");
        return;
      }

      const response = await fetch(
        `${API_BASE_URL}/roles/${editingRoleId}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(editRole),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        setFormError(data.detail || "Could not update the role.");
        return;
      }

      setRoles((currentRoles) =>
        currentRoles.map((role) =>
          role.id === editingRoleId ? data : role
        )
      );

      setEditingRoleId(null);
      setFormSuccess("Role updated successfully.");
    } catch (error) {
      setFormError("Could not connect to the server.");
    } finally {
      setUpdating(false);
    }
  }

async function handleDeleteRole(role) {
  const confirmed = window.confirm(
    `Are you sure you want to delete the "${role.name}" role?`
  );

  if (!confirmed) {
    return;
  }

  setError("");
  setFormError("");
  setFormSuccess("");

  try {
    const token = sessionStorage.getItem("access_token");

    if (!token) {
      navigate("/");
      return;
    }

    const response = await fetch(
      `${API_BASE_URL}/roles/${role.id}`,
      {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(
        data.detail || "Could not delete the role."
      );
    }

    setRoles((currentRoles) =>
      currentRoles.filter((item) => item.id !== role.id)
    );

    setFormSuccess("Role deleted successfully.");
  } catch (error) {
    setFormError(error.message);
  }
}

  // Load roles when the page opens
  useEffect(() => {
    async function loadRoles() {
      const token = sessionStorage.getItem("access_token");

      if (!token) {
        navigate("/");
        return;
      }

      try {
        const userResponse = await fetch(`${API_BASE_URL}/auth/me`, {
  headers: {
    Authorization: `Bearer ${token}`,
  },
});

if (userResponse.ok) {
  const userData = await userResponse.json();
  setCurrentUser(userData);
}
        const response = await fetch(`${API_BASE_URL}/roles/`, {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (response.status === 401) {
          sessionStorage.removeItem("access_token");
          navigate("/");
          return;
        }

        if (!response.ok) {
          throw new Error(
            response.status === 403
              ? "You are not authorized to manage roles."
              : "Failed to load roles."
          );
        }

        const data = await response.json();
        setRoles(data);
      } catch (error) {
        setError(error.message);
      } finally {
        setLoading(false);
      }
    }

    loadRoles();
  }, [navigate]);
 useEffect(() => {
  if (!showCreateForm && editingRoleId === null) return;

  const handleEscape = (event) => {
    if (event.key === "Escape") {
      setShowCreateForm(false);
      setEditingRoleId(null);
      setFormError("");
    }
  };

  window.addEventListener("keydown", handleEscape);

  return () => {
    window.removeEventListener("keydown", handleEscape);
  };
}, [showCreateForm, editingRoleId]);

// Keep current page valid after role deletion
useEffect(() => {
  const maxPage = Math.max(
    1,
    Math.ceil(roles.length / rolesPerPage)
  );

  if (currentPage > maxPage) {
    setCurrentPage(maxPage);
  }
}, [roles.length, rolesPerPage, currentPage]);
    // Role Pagination Calculation
  const totalPages = Math.max(
    1,
    Math.ceil(roles.length / rolesPerPage)
  );

  const startIndex = (currentPage - 1) * rolesPerPage;

  const currentRoles = roles.slice(
    startIndex,
    startIndex + rolesPerPage
  );
  

  return (
  <AppLayout user={currentUser}>
    <div className="users-page">
      <div className="users-container">

        {loading && <p>Loading roles...</p>}

        {error && (
          <p className="error-message">{error}</p>
        )}
        {formError && (
  <p className="error-message">{formError}</p>
)}

{formSuccess && (
  <p className="success-message">{formSuccess}</p>
)}

        {!loading && !error && (
          <>

          {/* Role Management Toolbar */}

          <div className="role-top-row">

            {/* Role Count */}
            <div className="users-summary">
              <div>
                <span>Total Roles</span>
                <h2>{roles.length}</h2>
              </div>
            </div>

            {/* Create Role Button */}
           {canManageRoles && (
  <div className="role-toolbar">
    <button
      type="button"
      onClick={() => {
        setShowCreateForm(true);
        setEditingRoleId(null);
        setFormError("");
        setFormSuccess("");
      }}
    >
      + Create Role
    </button>
  </div>
)}

          </div>

            
      {/* Create Role Popup Modal */}

{canManageRoles && showCreateForm && (
  <div
    className="role-modal-overlay"
    onClick={() => setShowCreateForm(false)}
  >
    <div
      className="create-user-card role-create-modal"
      onClick={(event) => event.stopPropagation()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-role-title"
    >
      <div className="role-modal-header">
        <h2 id="create-role-title">Create New Role</h2>

        <button
          type="button"
          className="role-modal-close"
          onClick={() => setShowCreateForm(false)}
          aria-label="Close"
        >
          &times;
        </button>
      </div>

      {formError && (
        <p className="error-message">{formError}</p>
      )}

      {formSuccess && (
        <p className="success-message">{formSuccess}</p>
      )}

      <form onSubmit={handleCreateRole}>
        <div className="role-form-group">
          <label>Role Name</label>
          <input
            type="text"
            value={newRole.name}
            onChange={(e) =>
              setNewRole({
                ...newRole,
                name: e.target.value,
              })
            }
            required
          />
        </div>

        <div className="role-form-group">
          <label>Description</label>
          <input
            type="text"
            value={newRole.description}
            onChange={(e) =>
              setNewRole({
                ...newRole,
                description: e.target.value,
              })
            }
          />
        </div>
        <div className="role-permissions-section">
  <div className="role-permissions-heading">
    <div>
      <h3>Select Permissions</h3>
      <p>Choose what users with this role can do.</p>
    </div>

    <span className="role-permission-count">
      {newRole.permissions.length} Selected
    </span>
  </div>

  <div className="role-permissions-grid">
    {[
      {
        value: "document_read",
        label: "Read Documents",
        description: "View company documents",
      },
      {
        value: "document_create",
        label: "Create Documents",
        description: "Upload new documents",
      },
      {
        value: "document_update",
        label: "Update Documents",
        description: "Edit existing documents",
      },
      {
        value: "document_delete",
        label: "Delete Documents",
        description: "Remove documents",
      },
    ].map((permission) => (
      <label
        className="role-permission-card"
        key={permission.value}
      >
        <input
          type="checkbox"
          checked={newRole.permissions.includes(
            permission.value
          )}
          onChange={(e) => {
            setNewRole({
              ...newRole,
              permissions: e.target.checked
                ? [
                    ...newRole.permissions,
                    permission.value,
                  ]
                : newRole.permissions.filter(
                    (p) => p !== permission.value
                  ),
            });
          }}
        />

        <span className="role-permission-content">
          <strong>{permission.label}</strong>
          <small>{permission.description}</small>
        </span>
      </label>
    ))}
  </div>
</div>

        <div className="role-modal-actions">
          <button
            type="button"
            className="role-modal-cancel"
            onClick={() => setShowCreateForm(false)}
            disabled={creating}
          >
            Cancel
          </button>

          <button type="submit" disabled={creating}>
            {creating ? "Creating..." : "Create Role"}
          </button>
        </div>
      </form>
    </div>
  </div>
)}
           {/* Edit Role Popup Modal */}

{canManageRoles && editingRoleId !== null && (
  <div
    className="role-modal-overlay"
    onClick={() => {
      setEditingRoleId(null);
      setFormError("");
    }}
  >
    <div
      className="create-user-card role-create-modal"
      onClick={(event) => event.stopPropagation()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-role-title"
    >
      <div className="role-modal-header">
        <h2 id="edit-role-title">Edit Role</h2>

        <button
          type="button"
          className="role-modal-close"
          onClick={() => {
            setEditingRoleId(null);
            setFormError("");
          }}
          aria-label="Close"
          disabled={updating}
        >
          &times;
        </button>
      </div>

      {formError && (
        <p className="error-message">{formError}</p>
      )}

      <form onSubmit={handleUpdateRole}>
        <div className="role-form-group">
          <label>Description</label>

          <input
            type="text"
            value={editRole.description}
            onChange={(event) =>
              setEditRole({
                ...editRole,
                description: event.target.value,
              })
            }
            placeholder="Enter role description"
          />
        </div>

        <div className="role-permissions-section">
          <div className="role-permissions-heading">
            <div>
              <h3>Select Permissions</h3>
              <p>Choose what users with this role can do.</p>
            </div>

            <span className="role-permission-count">
              {editRole.permissions.length} Selected
            </span>
          </div>

          <div className="role-permissions-grid">
            {[
              {
                value: "document_read",
                label: "Read Documents",
                description: "View company documents",
              },
              {
                value: "document_create",
                label: "Create Documents",
                description: "Upload new documents",
              },
              {
                value: "document_update",
                label: "Update Documents",
                description: "Edit existing documents",
              },
              {
                value: "document_delete",
                label: "Delete Documents",
                description: "Remove documents",
              },
            ].map((permission) => (
              <label
                className="role-permission-card"
                key={permission.value}
              >
                <input
                  type="checkbox"
                  checked={editRole.permissions.includes(
                    permission.value
                  )}
                  onChange={(e) => {
                    setEditRole({
                      ...editRole,
                      permissions: e.target.checked
                        ? [
                            ...editRole.permissions,
                            permission.value,
                          ]
                        : editRole.permissions.filter(
                            (p) => p !== permission.value
                          ),
                    });
                  }}
                />

                <span className="role-permission-content">
                  <strong>{permission.label}</strong>
                  <small>{permission.description}</small>
                </span>
              </label>
            ))}
          </div>
        </div>

        <div className="role-modal-actions">
          <button
            type="button"
            className="role-modal-cancel"
            onClick={() => {
              setEditingRoleId(null);
              setFormError("");
            }}
            disabled={updating}
          >
            Cancel
          </button>

          <button type="submit" disabled={updating}>
            {updating ? "Updating..." : "Update Role"}
          </button>
        </div>
      </form>
    </div>
  </div>
)}
            <Pagination
  totalItems={roles.length}
  currentPage={currentPage}
  itemsPerPage={rolesPerPage}
  onPageChange={setCurrentPage}
  onItemsPerPageChange={(value) => {
    setRolesPerPage(value);
    setCurrentPage(1);
  }}
  position="top"
/>

            {/* Roles Table */}
            <div className="users-table-wrapper">
              <table className="users-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Role Name</th>
                    <th>Description</th>
                    <th>Permissions</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {currentRoles.map((role) => (
                    <tr key={role.id}>
                      <td>{role.id}</td>

                      <td className="user-name">
                        {role.name}
                      </td>

                      <td>
                        {role.description || "No description"}
                      </td>

<td className="role-permissions-cell">
  {role.permissions.length > 0 ? (
    <div className="role-permissions-list">
      {role.permissions.map((permission) => {
        const permissionLabels = {
          document_read: "Read Documents",
          document_create: "Create Documents",
          document_update: "Update Documents",
          document_delete: "Delete Documents",
        };

        return (
          <span key={permission}>
            {permissionLabels[permission] ||
              permission.replaceAll("_", " ")}
          </span>
        );
      })}
    </div>
  ) : (
    <span className="no-permissions">
      No permissions
    </span>
  )}
</td>
                      <td>
  {role.name?.trim().toLowerCase() !== "admin" && (
    <>
      <button onClick={() => handleEditClick(role)}>
        Edit
      </button>

      <button
        onClick={() => handleDeleteRole(role)}
        style={{ marginLeft: "8px" }}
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
          </>
        )}
         <Pagination
  totalItems={roles.length}
  currentPage={currentPage}
  itemsPerPage={rolesPerPage}
  onPageChange={setCurrentPage}
  onItemsPerPageChange={(value) => {
    setRolesPerPage(value);
    setCurrentPage(1);
  }}
  position="bottom"
/>
      </div>
    </div>
      </AppLayout>
  );

}

export default RoleManagement;
