import { BrowserRouter, Routes, Route } from "react-router-dom";

import Login from "./pages/Login";
import Register from "./pages/Register";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import Dashboard from "./pages/Dashboard";
import ChangePassword from "./pages/ChangePassword";
import UserManagement from "./pages/UserManagement";
import DepartmentManagement from "./pages/DepartmentManagement";
import RoleManagement from "./pages/RoleManagement";
import DocumentUpload from "./pages/DocumentUpload";
import VersionHistory from "./pages/VersionHistory";
import AIProviderSettings from "./pages/AIProviderSettings";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />}/>
        <Route path="/reset-password" element={<ResetPassword />}  />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/change-password" element={<ChangePassword />} />
        <Route path="/users" element={<UserManagement />} />
        <Route path="/departments" element={<DepartmentManagement />}/>
        <Route path="/roles" element={<RoleManagement />} />
        <Route path="/dashboard/documents/upload" element={<DocumentUpload />} />
        <Route path="/documents/:documentId/versions" element={<VersionHistory />}/>
        <Route path="/ai-settings" element={<AIProviderSettings />} />
      
         
      </Routes>
    </BrowserRouter>
  );
}

export default App;