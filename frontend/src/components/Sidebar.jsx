
import { useEffect, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";

function Sidebar({ user }) {
  const navigate = useNavigate();

const [isCollapsed, setIsCollapsed] = useState(() => {
  return sessionStorage.getItem("sidebar_collapsed") === "true";
});
  const [isMobile, setIsMobile] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [tooltip, setTooltip] = useState(null);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(max-width: 768px)");

    const handleScreenChange = (event) => {
      setIsMobile(event.matches);
      setIsMobileOpen(false);
      setTooltip(null);
    };

    setIsMobile(mediaQuery.matches);
    mediaQuery.addEventListener("change", handleScreenChange);

    return () => {
      mediaQuery.removeEventListener("change", handleScreenChange);
    };
  }, []);

  const effectiveCollapsed = isMobile
    ? !isMobileOpen
    : isCollapsed;

  const roleName =
    typeof user?.role === "string"
      ? user.role.trim().toLowerCase()
      : user?.role?.name?.trim().toLowerCase() || "";

  const canUpload = [
    "admin",
    "manager",
    "finance & accounts",
  ].includes(roleName);

  const isAdmin = roleName === "admin";

  const menuItems = [
    { title: "Dashboard", path: "/dashboard", icon: "▦" },
    ...(canUpload
      ? [{
          title: "Upload Documents",
          path: "/dashboard/documents/upload",
          icon: "↑",
        }]
      : []),
  ];

  const adminMenuItems = [
    { title: "Users", path: "/users", icon: "♙" },
    { title: "Departments", path: "/departments", icon: "▤" },
    { title: "Roles", path: "/roles", icon: "⚙" },
  ];

  const showTooltip = (event, label) => {
    if (!effectiveCollapsed) return;

    const rect = event.currentTarget.getBoundingClientRect();

    setTooltip({
      label,
      top: rect.top + rect.height / 2,
    });
  };

  const hideTooltip = () => {
    setTooltip(null);
  };

  const handleToggle = () => {
  setTooltip(null);

  if (isMobile) {
    setIsMobileOpen((previous) => !previous);
  } else {
    setIsCollapsed((previous) => {
      const nextState = !previous;
      sessionStorage.setItem("sidebar_collapsed", String(nextState));
      return nextState;
    });
  }
};

  const handleNavigation = () => {
    setTooltip(null);

    if (isMobile) {
      setIsMobileOpen(false);
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem("access_token");
    navigate("/");
  };

  const renderMenuItem = (item) => (
    <NavLink
      key={item.path}
      to={item.path}
      end={item.path === "/dashboard"}
      onClick={handleNavigation}
      onMouseEnter={(event) => showTooltip(event, item.title)}
      onMouseLeave={hideTooltip}
      aria-label={item.title}
      className={({ isActive }) =>
        `sidebar-link ${isActive ? "active" : ""}`
      }
    >
      <span className="sidebar-link-icon">{item.icon}</span>
      {!effectiveCollapsed && <span>{item.title}</span>}
    </NavLink>
  );

  return (
    <>
      {isMobile && isMobileOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      <aside
        className={`app-sidebar ${
          effectiveCollapsed ? "is-collapsed" : ""
        } ${isMobileOpen ? "is-mobile-open" : ""}`}
      >
        <div className="sidebar-brand">
          <button
            type="button"
            className="sidebar-toggle-btn"
            onClick={handleToggle}
            onMouseEnter={(event) =>
              showTooltip(
                event,
                effectiveCollapsed ? "Expand Sidebar" : "Collapse Sidebar"
              )
            }
            onMouseLeave={hideTooltip}
            aria-label={effectiveCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
          >
            ☰
          </button>

          {!effectiveCollapsed && (
            <div className="sidebar-brand-left">
              <div className="sidebar-brand-text">
                <h2>DocuMind</h2>
                <span>Intelligent Workspace</span>
              </div>
            </div>
          )}
        </div>

        {!effectiveCollapsed && (
          <div className="sidebar-section-label">WORKSPACE</div>
        )}

        <nav className="sidebar-nav">
          {menuItems.map(renderMenuItem)}
        </nav>

        {!effectiveCollapsed && (
          <div className="sidebar-section-label">ADMINISTRATION</div>
        )}

       <nav className="sidebar-nav">
  {adminMenuItems.map(renderMenuItem)}

  {isAdmin && (
    <a
      href="https://aistudio.google.com/usage"
      target="_blank"
      rel="noopener noreferrer"
      onClick={handleNavigation}
      onMouseEnter={(event) =>
        showTooltip(event, "API Configuration")
      }
      onMouseLeave={hideTooltip}
      aria-label="API Configuration"
      className="sidebar-link"
    >
      <span className="sidebar-link-icon">↗</span>
      {!effectiveCollapsed && <span>API Configuration</span>}
    </a>
  )}
</nav>

        <div className="sidebar-bottom">
          {!effectiveCollapsed && (
            <div className="sidebar-section-label">ACCOUNT</div>
          )}

          <NavLink
            to="/change-password"
            onClick={handleNavigation}
            onMouseEnter={(event) =>
              showTooltip(event, "Change Password")
            }
            onMouseLeave={hideTooltip}
            aria-label="Change Password"
            className="sidebar-link"
          >
            <span className="sidebar-link-icon">♧</span>
            {!effectiveCollapsed && <span>Change Password</span>}
          </NavLink>

          <button
            type="button"
            className="sidebar-link sidebar-logout"
            onClick={handleLogout}
            onMouseEnter={(event) =>
              showTooltip(event, "Sign Out")
            }
            onMouseLeave={hideTooltip}
            aria-label="Sign Out"
          >
            <span className="sidebar-link-icon">↪</span>
            {!effectiveCollapsed && <span>Sign Out</span>}
          </button>
        </div>

        {!effectiveCollapsed && (
          <div className="sidebar-footer">
            <span>AI-Powered Document Management</span>
            <small>Version 1.0</small>
          </div>
        )}
      </aside>

      {tooltip && effectiveCollapsed && (
        <div
          className="sidebar-tooltip"
          style={{ top: `${tooltip.top}px` }}
        >
          {tooltip.label}
        </div>
      )}
    </>
  );
}

export default Sidebar;
