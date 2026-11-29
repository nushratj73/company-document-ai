import { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";

function Sidebar({ isOpen, onClose, user }) {
  const navigate = useNavigate();
  const [isCollapsed, setIsCollapsed] = useState(false);

  const roleName =
    typeof user?.role === "string"
      ? user.role.trim().toLowerCase()
      : user?.role?.name?.trim().toLowerCase() || "";

  const canUpload = [
    "admin",
    "manager",
    "finance & accounts",
  ].includes(roleName);

  const menuItems = [
    {
      title: "Dashboard",
      path: "/dashboard",
      icon: "▦",
    },
    ...(canUpload
      ? [
          {
            title: "Upload Documents",
            path: "/dashboard/documents/upload",
            icon: "↑",
          },
        ]
      : []),
  ];

  const adminMenuItems = [
    {
      title: "Users",
      path: "/users",
      icon: "♙",
    },
    {
      title: "Departments",
      path: "/departments",
      icon: "▤",
    },
    {
      title: "Roles",
      path: "/roles",
      icon: "⚙",
    },
  ];

  const handleLogout = () => {
    sessionStorage.removeItem("access_token");
    navigate("/");
  };

  return (
    <>
      {isOpen && (
        <div
          className="sidebar-backdrop"
          onClick={onClose}
        />
      )}

      <aside
        className={`app-sidebar ${isOpen ? "is-open" : ""} ${
          isCollapsed ? "is-collapsed" : ""
        }`}
      >
        {/* Brand & Toggle Button */}
        <div className="sidebar-brand">
          <button
              type="button"
              className="sidebar-toggle-btn"
              onClick={() => setIsCollapsed(!isCollapsed)}
              title={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            >
              ☰
            </button>
          <div className="sidebar-brand-left">
          
            {!isCollapsed && (
              <div className="sidebar-brand-text">
                <h2>DocuMind</h2>
                <span>Intelligent Workspace</span>
              </div>
            )}
          </div>

  </div>
        {/* WORKSPACE SECTION */}
        {!isCollapsed && (
          <div className="sidebar-section-label">WORKSPACE</div>
        )}

        <nav className="sidebar-nav">
          {menuItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === "/dashboard"}
              onClick={onClose}
              title={isCollapsed ? item.title : ""}
              className={({ isActive }) =>
                `sidebar-link ${isActive ? "active" : ""}`
              }
            >
              <span className="sidebar-link-icon">{item.icon}</span>
              {!isCollapsed && <span>{item.title}</span>}
            </NavLink>
          ))}
        </nav>

        {/* ADMINISTRATION SECTION */}
        {!isCollapsed && (
          <div className="sidebar-section-label">ADMINISTRATION</div>
        )}

        <nav className="sidebar-nav">
          {adminMenuItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              onClick={onClose}
              title={isCollapsed ? item.title : ""}
              className={({ isActive }) =>
                `sidebar-link ${isActive ? "active" : ""}`
              }
            >
              <span className="sidebar-link-icon">{item.icon}</span>
              {!isCollapsed && <span>{item.title}</span>}
            </NavLink>
          ))}
        </nav>

        {/* ACCOUNT SECTION */}
        <div className="sidebar-bottom">
          {!isCollapsed && (
            <div className="sidebar-section-label">ACCOUNT</div>
          )}

          <NavLink
            to="/change-password"
            onClick={onClose}
            title={isCollapsed ? "Change Password" : ""}
            className="sidebar-link"
          >
            <span className="sidebar-link-icon">♧</span>
            {!isCollapsed && <span>Change Password</span>}
          </NavLink>

          <button
            type="button"
            className="sidebar-link sidebar-logout"
            onClick={handleLogout}
            title={isCollapsed ? "Sign Out" : ""}
          >
            <span className="sidebar-link-icon">↪</span>
            {!isCollapsed && <span>Sign Out</span>}
          </button>
        </div>

        {/* FOOTER */}
        {!isCollapsed && (
          <div className="sidebar-footer">
            <span>AI-Powered Document Management</span>
            <small>Version 1.0</small>
          </div>
        )}
      </aside>
    </>
  );
}

export default Sidebar;
