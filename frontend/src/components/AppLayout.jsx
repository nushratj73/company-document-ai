
import { useState } from "react";
import { useLocation } from "react-router-dom";
import Sidebar from "./Sidebar";
import Header from "./Header";

function AppLayout({ children, user }) {
const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const location = useLocation();

  // Page titles based on URL
  const pageInfo = {
    "/dashboard": {
      title: "Company Workspace",
      subtitle: "Manage your documents intelligently",
    },
    "documents/upload": {
      title: "Upload Documents",
      subtitle: "Upload and manage your company documents",
    },
    "/users": {
      title: "User Management",
      subtitle: "Manage users and their permissions",
    },
    "/departments": {
      title: "Department Management",
      subtitle: "Manage company departments",
    },
    "/roles": {
      title: "Role Management",
      subtitle: "Manage user roles and access permissions",
    },
    "/change-password": {
      title: "Change Password",
      subtitle: "Update your account password securely",
    },
  };

  // Get current page information
const currentPage = location.pathname.includes("/versions")
  ? {
      title: "Version History",
      subtitle: "Track and manage document versions",
    }
  : pageInfo[location.pathname] || {
      title: "Company Workspace",
      subtitle: "Manage your documents intelligently",
    };

  const handleMenuClick = () => {
    setIsSidebarOpen((previous) => !previous);
  };

  const handleSidebarClose = () => {
    setIsSidebarOpen(false);
  };

    return (
  <div className="app-layout">
    
    <Sidebar
        isOpen={isSidebarOpen}
        onClose={handleSidebarClose}
        user={user}
      />

      <div className="app-main">
        <Header
          user={user}
          onMenuClick={handleMenuClick}
                    pageTitle={currentPage.title}
          pageSubtitle={currentPage.subtitle}
        />

        <main className="app-content">
          <div className="app-content-inner">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}

export default AppLayout;
