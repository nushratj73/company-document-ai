
import { useLocation } from "react-router-dom";
import Sidebar from "./Sidebar";
import Header from "./Header";

function AppLayout({
  children,
  user,
  isAIAssistantOpen = false,
  assistantSidebar,
  assistantContent,
}) {
  const location = useLocation();

  const pageInfo = {
    "/dashboard": {
      title: "Dashboard",
      subtitle: "Overview of your company documents",
    },
    "/users": {
      title: "User Management",
      subtitle: "Manage workspace users and access",
    },
    "/departments": {
      title: "Departments",
      subtitle: "Manage company departments",
    },
    "/roles": {
      title: "Role Management",
      subtitle: "Manage roles and permissions",
    },
    "/documents/upload": {
      title: "Upload Documents",
      subtitle: "Add documents to your workspace",
    },
    "/dashboard/documents/upload": {
      title: "Upload Documents",
      subtitle: "Add documents to your workspace",
    },
    "/change-password": {
      title: "Change Password",
      subtitle: "Update your account password",
    },
  };

  const currentPage = pageInfo[location.pathname] || {
    title: "Workspace",
    subtitle: "Company Document Management",
  };

  return (
    <div
      className={`app-layout ${
        isAIAssistantOpen ? "ai-assistant-mode" : ""
      }`}
    >
      {!isAIAssistantOpen && <Sidebar user={user} />}

      <div className="app-main">
        <Header
          user={user}
          pageTitle={
            isAIAssistantOpen ? "AI Assistant" : currentPage.title
          }
          pageSubtitle={
            isAIAssistantOpen
              ? "Ask questions and explore your company documents"
              : currentPage.subtitle
          }
        />

        <main className="app-content">
          <div className="app-content-inner">
            {isAIAssistantOpen ? (
              <>
                {assistantSidebar}
                {assistantContent}
              </>
            ) : (
              children
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

export default AppLayout;
