
import { useState } from "react";
import "../App.css";
import { Link } from "react-router-dom";
import API_BASE_URL from "../services/api";
import "./ForgotPassword.css";

function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    setMessage("");
    setError("");
    setLoading(true);

    try {
      const response = await fetch(
        `${API_BASE_URL}/auth/forgot-password`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ email }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Could not process your request."
        );
      }

      setMessage(
        data.message ||
        "If the account exists, a password reset email will be sent."
      );

      setEmail("");

    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="forgot-password-page">
      <div className="forgot-password-card">

        <h1 className="forgot-password-title">
          Forgot password?
        </h1>

        <p className="forgot-password-subtitle">
          Enter your email address. We'll send you a
          password reset link.
        </p>

        {message && (
          <p className="forgot-password-success">
            {message}
          </p>
        )}

        {error && (
          <p className="forgot-password-error">
            {error}
          </p>
        )}

        <form
          className="forgot-password-form"
          onSubmit={handleSubmit}
        >
          <div className="forgot-password-form-group">

            <label htmlFor="email">
              Email address
            </label>

            <input
              type="email"
              id="email"
              name="email"
              placeholder="Enter your email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />

          </div>

          <button
            type="submit"
            disabled={loading}
            className="forgot-password-submit-btn"
          >
            {loading ? "Sending..." : "Send reset link"}
          </button>
        </form>

        <p className="forgot-password-footer">
          <Link to="/">Back to sign in</Link>
        </p>

      </div>
    </div>
  );
}

export default ForgotPassword;
