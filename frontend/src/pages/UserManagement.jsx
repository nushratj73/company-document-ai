

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";

import API_BASE_URL from "../services/api";
import AppLayout from "../components/AppLayout";
import "../App.css";
import "./UserManagement.css";
import Pagination from "../components/Pagination";


// --------------------------------------------------
// Helper functions
// --------------------------------------------------

function formatApiError(data) {
  const detail = data?.detail ?? data?.message ?? data;

  function formatValue(value) {
    if (typeof value === "string") return value;

    if (Array.isArray(value)) {
      return value.map(formatValue).join(", ");
    }

    if (value && typeof value === "object") {
      if (value.msg || value.message) {
        return formatValue(value.msg || value.message);
      }

      return Object.entries(value)
        .map(([key, val]) => `${key}: ${formatValue(val)}`)
        .join(", ");
    }

    return String(value ?? "Unknown error");
  }

  return formatValue(detail);
}

async function readApiResponse(response) {
  const responseText = await response.text();

  if (!responseText) return {};

  try {
    return JSON.parse(responseText);
  } catch {
    return { detail: responseText };
  }
}

// --------------------------------------------------
// User Management Component
// --------------------------------------------------

function UserManagement() {
  const navigate = useNavigate();

  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [departments, setDepartments] = useState([]);

  // User Table Pagination
  const [usersPerPage, setUsersPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  const [currentUser, setCurrentUser] = useState(null);
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(true);
  const [rolesLoading, setRolesLoading] = useState(true);
  const [departmentsLoading, setDepartmentsLoading] = useState(true);

  const [error, setError] = useState("");
  const [rolesError, setRolesError] = useState("");
  const [departmentsError, setDepartmentsError] = useState("");

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [formError, setFormError] = useState("");
  const [formSuccess, setFormSuccess] = useState("");
  const [creating, setCreating] = useState(false);

  const [newUser, setNewUser] = useState({
    full_name: "",
    email: "",
    password: "",
    role_id: "",
    department_id: "",
  });

  // Department editing
  const [editingDepartmentUser, setEditingDepartmentUser] =
    useState(null);

  const [updatingDepartment, setUpdatingDepartment] =
    useState(false);

  // User deletion states
  const [deletionTarget, setDeletionTarget] = useState(null);
  const [deletionInfo, setDeletionInfo] = useState(null);
  const [deletionError, setDeletionError] = useState("");
  const [checkingDeletion, setCheckingDeletion] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const isAdmin =
    currentUser?.role?.toLowerCase() === "admin";

  // --------------------------------------------------
  // Authentication helper
  // --------------------------------------------------

  function getToken() {
    const token = sessionStorage.getItem("access_token");

    if (!token) {
      navigate("/");
      return null;
    }

    return token;
  }

  // --------------------------------------------------
  // Load current logged-in user
  // --------------------------------------------------

  useEffect(() => {
    async function fetchCurrentUser() {
      const token = getToken();

      if (!token) return;

      try {
        const response = await fetch(
          `${API_BASE_URL}/auth/me`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        const data = await readApiResponse(response);

        if (response.status === 401) {
          sessionStorage.removeItem("access_token");
          navigate("/");
          return;
        }

        if (!response.ok) {
          throw new Error(formatApiError(data));
        }

        setCurrentUser(data);
      } catch (err) {
        setError(err.message);
      }
    }

    fetchCurrentUser();
  }, [navigate]);

  // --------------------------------------------------
  // Load roles
  // --------------------------------------------------

  useEffect(() => {
    async function fetchRoles() {
      const token = getToken();

      if (!token) return;

      try {
        setRolesLoading(true);
        setRolesError("");

        const response = await fetch(
          `${API_BASE_URL}/roles/`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        const data = await readApiResponse(response);

        if (response.status === 401) {
          sessionStorage.removeItem("access_token");
          navigate("/");
          return;
        }

        if (!response.ok) {
          throw new Error(formatApiError(data));
        }

        if (!Array.isArray(data)) {
          throw new Error("Invalid roles response.");
        }

        setRoles(data);

        const employeeRole = data.find(
          (role) => role.name.toLowerCase() === "employee"
        );

        setNewUser((previousUser) => ({
          ...previousUser,
          role_id: employeeRole
            ? String(employeeRole.id)
            : data[0]
              ? String(data[0].id)
              : "",
        }));
      } catch (err) {
        setRolesError(err.message);
      } finally {
        setRolesLoading(false);
      }
    }

    fetchRoles();
  }, [navigate]);

  // --------------------------------------------------
  // Load departments
  // --------------------------------------------------

  useEffect(() => {
    async function fetchDepartments() {
      const token = getToken();

      if (!token) return;

      try {
        setDepartmentsLoading(true);
        setDepartmentsError("");

        const response = await fetch(
          `${API_BASE_URL}/departments/`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        const data = await readApiResponse(response);

        if (response.status === 401) {
          sessionStorage.removeItem("access_token");
          navigate("/");
          return;
        }

        if (!response.ok) {
          throw new Error(formatApiError(data));
        }

        if (!Array.isArray(data)) {
          throw new Error("Invalid departments response.");
        }

        setDepartments(data);
      } catch (err) {
        setDepartmentsError(err.message);
      } finally {
        setDepartmentsLoading(false);
      }
    }

    fetchDepartments();
  }, [navigate]);

  // --------------------------------------------------
  // Load existing users
  // --------------------------------------------------

  async function loadUsers() {
    const token = getToken();

    if (!token) return;

    try {
      setLoading(true);
      setError("");

      const response = await fetch(
        `${API_BASE_URL}/users/`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await readApiResponse(response);

      if (response.status === 401) {
        sessionStorage.removeItem("access_token");
        navigate("/");
        return;
      }

      if (!response.ok) {
        throw new Error(
          response.status === 403
            ? "You are not authorized to manage users."
            : formatApiError(data)
        );
      }

      setUsers(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUsers();
  }, []);

  // --------------------------------------------------
  // Handle new user form fields
  // --------------------------------------------------

  function handleNewUserChange(event) {
    const { name, value } = event.target;

    setNewUser((previousUser) => ({
      ...previousUser,
      [name]: value,
    }));
  }

  const selectedRole = roles.find(
    (role) => String(role.id) === String(newUser.role_id)
  );

  const isNewUserAdmin =
    selectedRole?.name?.toLowerCase() === "admin";

  // --------------------------------------------------
  // Create a new user
  // --------------------------------------------------

  async function handleCreateUser(event) {
    event.preventDefault();

    setFormError("");
    setFormSuccess("");

    const token = getToken();

    if (!token) return;

    if (!newUser.role_id) {
      setFormError("Please select a role.");
      return;
    }

    if (!isNewUserAdmin && !newUser.department_id) {
      setFormError("Please select a department.");
      return;
    }

    setCreating(true);

    try {
      const response = await fetch(
        `${API_BASE_URL}/users/`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            full_name: newUser.full_name.trim(),
            email: newUser.email.trim(),
            password: newUser.password,
            role_id: Number(newUser.role_id),
            department_id: newUser.department_id
              ? Number(newUser.department_id)
              : null,
          }),
        }
      );

      const data = await readApiResponse(response);

      if (!response.ok) {
        throw new Error(formatApiError(data));
      }

      setUsers((previousUsers) => [
        ...previousUsers,
        data,
      ]);

      setFormSuccess("User created successfully!");

      const employeeRole = roles.find(
        (role) => role.name.toLowerCase() === "employee"
      );

      setNewUser({
        full_name: "",
        email: "",
        password: "",
        role_id: employeeRole
          ? String(employeeRole.id)
          : "",
        department_id: "",
      });
    } catch (err) {
      setFormError(err.message);
    } finally {
      setCreating(false);
    }
  }

  // --------------------------------------------------
  // Update user role
  // --------------------------------------------------

  async function handleRoleChange(userId, newRoleId) {
    const token = getToken();

    if (!token || !newRoleId) return;

    try {
      const response = await fetch(
        `${API_BASE_URL}/users/${userId}/role`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            role_id: Number(newRoleId),
          }),
        }
      );

      const data = await readApiResponse(response);

      if (!response.ok) {
        throw new Error(formatApiError(data));
      }

      setUsers((previousUsers) =>
        previousUsers.map((user) =>
          user.id === userId ? data : user
        )
      );
    } catch (err) {
      setError(err.message);
    }
  }

  // --------------------------------------------------
  // Update user department
  // --------------------------------------------------

  async function handleDepartmentUpdate(userId, departmentId) {
    const token = getToken();

    if (!token) return;

    setUpdatingDepartment(true);
    setError("");

    try {
      const response = await fetch(
        `${API_BASE_URL}/users/${userId}/department`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            department_id: departmentId
              ? Number(departmentId)
              : null,
          }),
        }
      );

      const data = await readApiResponse(response);

      if (!response.ok) {
        throw new Error(formatApiError(data));
      }

      setUsers((previousUsers) =>
        previousUsers.map((user) =>
          user.id === userId ? data : user
        )
      );

      setEditingDepartmentUser(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setUpdatingDepartment(false);
    }
  }

  // --------------------------------------------------
  // Activate / Deactivate user
  // --------------------------------------------------

  async function handleStatusChange(userId, newStatus) {
    const token = getToken();

    if (!token) return;

    try {
      const response = await fetch(
        `${API_BASE_URL}/users/${userId}/status`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            is_active: newStatus,
          }),
        }
      );

      const data = await readApiResponse(response);

      if (!response.ok) {
        throw new Error(formatApiError(data));
      }

      setUsers((previousUsers) =>
        previousUsers.map((user) =>
          user.id === userId ? data : user
        )
      );
    } catch (err) {
      setError(err.message);
    }
  }

  // --------------------------------------------------
  // Check records before deleting a user
  // --------------------------------------------------

  async function handleDeleteClick(user) {
    const token = getToken();

    if (!token) return;

    setDeletionTarget(user);
    setDeletionInfo(null);
    setDeletionError("");
    setCheckingDeletion(true);

    try {
      const response = await fetch(
        `${API_BASE_URL}/users/${user.id}/deletion-check`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await readApiResponse(response);

      if (!response.ok) {
        throw new Error(formatApiError(data));
      }

      setDeletionInfo(data);
    } catch (err) {
      setDeletionError(err.message);
    } finally {
      setCheckingDeletion(false);
    }
  }

  // --------------------------------------------------
  // Permanently delete user
  // --------------------------------------------------

  async function handleConfirmDelete() {
    if (!deletionTarget) return;

    const token = getToken();

    if (!token) return;

    setDeleting(true);
    setDeletionError("");

    try {
      const confirmAssociatedRecords =
        deletionInfo?.requires_confirmation === true;

      const response = await fetch(
        `${API_BASE_URL}/users/${deletionTarget.id}?confirm=${confirmAssociatedRecords}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await readApiResponse(response);

      if (!response.ok) {
        throw new Error(formatApiError(data));
      }

      setUsers((previousUsers) =>
        previousUsers.filter(
          (user) => user.id !== deletionTarget.id
        )
      );

      setDeletionTarget(null);
      setDeletionInfo(null);
      setDeletionError("");
    } catch (err) {
      setDeletionError(err.message);
    } finally {
      setDeleting(false);
    }
  }

  // --------------------------------------------------
  // Department name helper
  // --------------------------------------------------

  function getDepartmentName(departmentId) {
    if (!departmentId) return "Not assigned";

    const department = departments.find(
      (item) => item.id === departmentId
    );

    return department?.name || `Department ID: ${departmentId}`;
  }

  useEffect(() => {
  if (!showCreateForm) return;

  const handleEscape = (event) => {
    if (event.key === "Escape") {
      setShowCreateForm(false);
    }
  };

  window.addEventListener("keydown", handleEscape);

  return () => {
    window.removeEventListener("keydown", handleEscape);
  };
}, [showCreateForm]);

  useEffect(() => {
  const maxPage = Math.max(
    1,
    Math.ceil(users.length / usersPerPage)
  );

  if (currentPage > maxPage) {
    setCurrentPage(maxPage);
  }
}, [users.length, usersPerPage, currentPage]);

  // User Pagination Calculation
const totalPages = Math.max(1, Math.ceil(users.length / usersPerPage));

const startIndex = (currentPage - 1) * usersPerPage;

const currentUsers = users.slice(
  startIndex,
  startIndex + usersPerPage
);

  // --------------------------------------------------
  // UI
  // --------------------------------------------------

return (
  <AppLayout user={currentUser}>
    <div className="users-page">
      <div className="users-container">

        {/* User Management Top Row */}

          <div className="users-top-row">

            {/* User Count */}
            <div className="users-summary">
              <div>
                <span>Total Users</span>
                <h2>{users.length}</h2>
              </div>
            </div>

        {/* User Management Toolbar */}

          <div className="users-toolbar">
            {isAdmin && (
              <button
                className="create-user-toggle"
                onClick={() => {
                  setShowCreateForm(true);
                  setFormError("");
                  setFormSuccess("");
                }}
              >
                + Create User
              </button>
            )}
          </div>

      </div>
       
{/* Create User Popup Modal */}

{showCreateForm && isAdmin && (
  <div
    className="create-user-modal-overlay"
    onClick={() => setShowCreateForm(false)}
  >
    <div
      className="create-user-card create-user-modal"
      onClick={(event) => event.stopPropagation()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-user-title"
    >
      <div className="create-user-modal-header">
        <h2 id="create-user-title">Create New User</h2>

        <button
          type="button"
          className="create-user-modal-close"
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

      <form onSubmit={handleCreateUser}>

        <label>Full Name</label>

        <input
          type="text"
          name="full_name"
          value={newUser.full_name}
          onChange={handleNewUserChange}
          minLength={2}
          maxLength={150}
          required
        />

        <label>Email Address</label>

        <input
          type="email"
          name="email"
          value={newUser.email}
          onChange={handleNewUserChange}
          required
        />

        <label>Password</label>

        <div className="password-input-wrapper">
          <input
            type={showPassword ? "text" : "password"}
            name="password"
            value={newUser.password}
            onChange={handleNewUserChange}
            minLength={12}
            maxLength={128}
            required
          />

          <button
            type="button"
            className="password-toggle-btn"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
          </button>
        </div>

        <label>Role</label>

        <select
          name="role_id"
          value={newUser.role_id}
          onChange={handleNewUserChange}
          disabled={rolesLoading || roles.length === 0}
          required
        >
          <option value="">Select a role</option>

          {roles.map((role) => (
            <option key={role.id} value={role.id}>
              {role.name}
            </option>
          ))}
        </select>

        {rolesError && (
          <p className="error-message">{rolesError}</p>
        )}

        <label>
          Department
          {!isNewUserAdmin && " *"}
        </label>

        <select
          name="department_id"
          value={newUser.department_id}
          onChange={handleNewUserChange}
          disabled={departmentsLoading}
          required={!isNewUserAdmin}
        >
          <option value="">
            {departmentsLoading
              ? "Loading departments..."
              : "Select a department"}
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

        {isNewUserAdmin && (
          <small>
            Department assignment is optional for Admin.
          </small>
        )}

        {departmentsError && (
          <p className="error-message">
            {departmentsError}
          </p>
        )}

        <div className="create-user-modal-actions">
          <button
            type="button"
            className="create-user-cancel-btn"
            onClick={() => setShowCreateForm(false)}
            disabled={creating}
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={
              creating ||
              rolesLoading ||
              departmentsLoading ||
              roles.length === 0 ||
              !newUser.role_id
            }
          >
            {creating ? "Creating..." : "Create User"}
          </button>
        </div>

      </form>
    </div>
  </div>
)}


        {/* Loading and Error Messages */}

        {loading && <p>Loading users...</p>}

        {error && (
          <p className="error-message">{error}</p>
        )}
      <Pagination
  totalItems={users.length}
  currentPage={currentPage}
  itemsPerPage={usersPerPage}
  onPageChange={setCurrentPage}
  onItemsPerPageChange={(value) => {
    setUsersPerPage(value);
    setCurrentPage(1);
  }}
  position="top"
/>
        {/* User Table */}

        {!loading && !error && (
          
          <div className="users-table-wrapper">
            <table className="users-table">

              <thead>
                <tr>
                  <th>ID</th>
                  <th>Full Name</th>
                  <th>Email Address</th>
                  <th>Role</th>
                  <th>Department</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
               {currentUsers.map((user) => {
                  const currentRole = roles.find(
                    (role) =>
                      role.name.toLowerCase() ===
                      user.role?.toLowerCase()
                  );

                  return (
                    <tr key={user.id}>

                      <td>{user.id}</td>

                      <td className="user-name">
                        {user.full_name}
                      </td>

                      <td>{user.email}</td>

                      {/* Role */}

                      <td>
                        <select
                          value={
                            currentRole
                              ? String(currentRole.id)
                              : ""
                          }
                          onChange={(event) =>
                            handleRoleChange(
                              user.id,
                              event.target.value
                            )
                          }
                          disabled={
                            rolesLoading || roles.length === 0
                          }
                        >
                          {!currentRole && (
                            <option value="">
                              {user.role || "Unknown role"}
                            </option>
                          )}

                          {roles.map((role) => (
                            <option
                              key={role.id}
                              value={role.id}
                            >
                              {role.name}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* Department */}

                      <td>
                        { isAdmin ? (
                          <select
                            value={user.department_id || ""}
                            onChange={(event) =>
                              handleDepartmentUpdate(
                                user.id,
                                event.target.value
                              )
                            }
                            disabled={updatingDepartment}
                          >
                            <option value="">
                                Not assigned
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
                        ) : (
                          <span>
                            {getDepartmentName(user.department_id)}
                          </span>
                        )}

                      </td>

                      {/* Status */}

                      <td>
                        <span
                          className={`status-badge ${
                            user.is_active
                              ? "status-active"
                              : "status-inactive"
                          }`}
                        >
                          {user.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>

                      {/* Actions */}

                      <td>
                        <button
                          onClick={() =>
                            handleStatusChange(
                              user.id,
                              !user.is_active
                            )
                          }
                        >
                          {user.is_active
                            ? "Deactivate"
                            : "Activate"}
                        </button>

                        {" "}

                        <button
                          type="button"
                          onClick={() => handleDeleteClick(user)}
                          disabled={checkingDeletion || deleting}
                        >
                          Delete
                        </button>
                      </td>

                    </tr>
                  );
                })}

                {users.length === 0 && (
                  <tr>
                    <td colSpan="7">No users found.</td>
                  </tr>
                )}
              </tbody>

            </table>
          </div>
          
        )}
        <Pagination
  totalItems={users.length}
  currentPage={currentPage}
  itemsPerPage={usersPerPage}
  onPageChange={setCurrentPage}
  onItemsPerPageChange={(value) => {
    setUsersPerPage(value);
    setCurrentPage(1);
  }}
  position="bottom"
/>

        {/* Delete Confirmation Dialog */}

        {deletionTarget && (
          <div className="delete-confirmation-overlay">
            <div className="delete-confirmation-card">

              <h2>Confirm Permanent Deletion</h2>

              <p>
                You are about to permanently delete:
              </p>

              <p>
                <strong>{deletionTarget.full_name}</strong>
                <br />
                {deletionTarget.email}
              </p>

              {checkingDeletion && (
                <p>Checking associated records...</p>
              )}

              {deletionError && (
                <p className="error-message">
                  {deletionError}
                </p>
              )}

              {deletionInfo && (
                <>
                  {deletionInfo.requires_confirmation ? (
                    <div>
                      <p className="error-message">
                        This user has associated records.
                      </p>

                      <p>
                        Password reset tokens:{" "}
                        <strong>
                          {deletionInfo.password_reset_records ?? 0}
                        </strong>
                      </p>

                      <p>
                        These associated records will also be
                        permanently removed.
                      </p>
                    </div>
                  ) : (
                    <p>No associated records were found.</p>
                  )}

                  <p>
                    <strong>
                      This action cannot be undone.
                    </strong>
                  </p>
                </>
              )}

              <div className="delete-confirmation-actions">

                <button
                  type="button"
                  onClick={() => {
                    setDeletionTarget(null);
                    setDeletionInfo(null);
                    setDeletionError("");
                  }}
                  disabled={deleting}
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={
                    checkingDeletion ||
                    deleting ||
                    !deletionInfo ||
                    !!deletionError
                  }
                >
                  {deleting
                    ? "Deleting..."
                    : "Confirm Permanent Delete"}
                </button>

              </div>
            </div>
          </div>
        )}

      </div>
    </div>
    </AppLayout>
  );
}

export default UserManagement;
