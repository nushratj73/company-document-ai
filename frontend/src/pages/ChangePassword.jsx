
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import "../App.css";
import API_BASE_URL from "../services/api";
import "./ChangePassword.css";
import { Eye, EyeOff } from "lucide-react";

function ChangePassword() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const navigate = useNavigate();

  async function handleSubmit(event) {
    event.preventDefault();

    setMessage("");
    setError("");

    if (newPassword !== confirmPassword) {
      setError("New passwords do not match.");
      return;
    }

    if (currentPassword === newPassword) {
      setError("New password must be different from the current password.");
      return;
    }

    setLoading(true);

    try {
      const token = sessionStorage.getItem("access_token");

      const response = await fetch(
        `${API_BASE_URL}/auth/change-password`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            current_password: currentPassword,
            new_password: newPassword,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Password change failed.");
      }

      setMessage("Password changed successfully. Please sign in again.");

      sessionStorage.removeItem("access_token");

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");

      setTimeout(() => navigate("/"), 2000);

    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="change-password-page">

      <div className="change-password-card">

        <h1 className="change-password-title">
          Change password
        </h1>

        <p className="change-password-subtitle">
          Update your account password.
        </p>

        {message && (
          <p className="change-password-success">
            {message}
          </p>
        )}

        {error && (
          <p className="change-password-error">
            {error}
          </p>
        )}

        <form
          className="change-password-form"
          onSubmit={handleSubmit}
        >

          {/* Current Password */}

          <div className="change-password-form-group">

            <label htmlFor="current_password">
              Current password
            </label>

            <div className="change-password-input-wrapper">

              <input
                type={showCurrentPassword ? "text" : "password"}
                id="current_password"
                name="current_password"
                placeholder="Enter your current password"
                value={currentPassword}
                onChange={(event) =>
                  setCurrentPassword(event.target.value)
                }
                minLength={12}
                maxLength={128}
                required
              />

              <button
                type="button"
                className="change-password-toggle"
                onClick={() =>
                  setShowCurrentPassword(!showCurrentPassword)
                }
                aria-label={
                  showCurrentPassword ? "Hide password" : "Show password"
                }
              >
                {showCurrentPassword
                  ? <EyeOff size={19} />
                  : <Eye size={19} />}
              </button>

            </div>
          </div>

          {/* New Password */}

          <div className="change-password-form-group">

            <label htmlFor="new_password">
              New password
            </label>

            <div className="change-password-input-wrapper">

              <input
                type={showNewPassword ? "text" : "password"}
                id="new_password"
                name="new_password"
                placeholder="Enter your new password"
                value={newPassword}
                onChange={(event) =>
                  setNewPassword(event.target.value)
                }
                minLength={12}
                maxLength={128}
                required
              />

              <button
                type="button"
                className="change-password-toggle"
                onClick={() =>
                  setShowNewPassword(!showNewPassword)
                }
                aria-label={
                  showNewPassword ? "Hide password" : "Show password"
                }
              >
                {showNewPassword
                  ? <EyeOff size={19} />
                  : <Eye size={19} />}
              </button>

            </div>
          </div>

          {/* Confirm Password */}

          <div className="change-password-form-group">

            <label htmlFor="confirm_password">
              Confirm new password
            </label>

            <div className="change-password-input-wrapper">

              <input
                type={showConfirmPassword ? "text" : "password"}
                id="confirm_password"
                name="confirm_password"
                placeholder="Confirm your new password"
                value={confirmPassword}
                onChange={(event) =>
                  setConfirmPassword(event.target.value)
                }
                minLength={12}
                maxLength={128}
                required
              />

              <button
                type="button"
                className="change-password-toggle"
                onClick={() =>
                  setShowConfirmPassword(!showConfirmPassword)
                }
                aria-label={
                  showConfirmPassword ? "Hide password" : "Show password"
                }
              >
                {showConfirmPassword
                  ? <EyeOff size={19} />
                  : <Eye size={19} />}
              </button>

            </div>
          </div>

          <button
            type="submit"
            className="change-password-submit-btn"
            disabled={loading}
          >
            {loading ? "Changing password..." : "Change password"}
          </button>

        </form>

        <p className="change-password-footer">
          <Link to="/dashboard">Back to dashboard</Link>
        </p>

      </div>
    </div>
  );
}

export default ChangePassword;
