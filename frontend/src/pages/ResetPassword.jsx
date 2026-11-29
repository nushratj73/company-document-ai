
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import "../App.css";
import API_BASE_URL from "../services/api";
import "./ResetPassword.css";
import { Eye, EyeOff } from "lucide-react";

function ResetPassword() {
  const [searchParams] = useSearchParams();

  const token = searchParams.get("token");

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    setMessage("");
    setError("");

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        `${API_BASE_URL}/auth/reset-password`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            token: token,
            new_password: password,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Password reset failed."
        );
      }

      setMessage(
        "Your password has been reset successfully. Please sign in."
      );

      setPassword("");
      setConfirmPassword("");

    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="reset-password-page">

      <div className="reset-password-card">

        <h1 className="reset-password-title">
          Reset password
        </h1>

        <p className="reset-password-subtitle">
          Enter your new password below.
        </p>

        {!token && (
          <p className="reset-password-error">
            Invalid or missing password reset link.
          </p>
        )}

        {message && (
          <p className="reset-password-success">
            {message}
          </p>
        )}

        {error && (
          <p className="reset-password-error">
            {error}
          </p>
        )}

        <form
          className="reset-password-form"
          onSubmit={handleSubmit}
        >

          {/* New Password */}

          <div className="reset-password-form-group">

            <label htmlFor="password">
              New password
            </label>

            <div className="reset-password-input-wrapper">

              <input
                type={showPassword ? "text" : "password"}
                id="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={12}
                maxLength={128}
                required
                disabled={!token || loading}
              />

              <button
                type="button"
                className="reset-password-toggle"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>

            </div>
          </div>

          {/* Confirm Password */}

          <div className="reset-password-form-group">

            <label htmlFor="confirm_password">
              Confirm new password
            </label>

            <div className="reset-password-input-wrapper">

              <input
                type={showConfirmPassword ? "text" : "password"}
                id="confirm_password"
                value={confirmPassword}
                onChange={(event) =>
                  setConfirmPassword(event.target.value)
                }
                minLength={12}
                maxLength={128}
                required
                disabled={!token || loading}
              />

              <button
                type="button"
                className="reset-password-toggle"
                onClick={() =>
                  setShowConfirmPassword(!showConfirmPassword)
                }
                aria-label={
                  showConfirmPassword
                    ? "Hide password"
                    : "Show password"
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
            className="reset-password-submit-btn"
            disabled={!token || loading}
          >
            {loading ? "Resetting..." : "Reset password"}
          </button>

        </form>

        <p className="reset-password-footer">
          <Link to="/">Back to sign in</Link>
        </p>

      </div>
    </div>
  );
}

export default ResetPassword;
