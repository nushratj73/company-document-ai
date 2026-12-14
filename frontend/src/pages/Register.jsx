
import { useState } from "react";
import "../App.css";
import "./Register.css";
import { Link } from "react-router-dom";
import API_BASE_URL from "../services/api";
import { Eye, EyeOff } from "lucide-react";

function Register() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();

    setMessage("");
    setError("");
    setLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/auth/register`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          full_name: fullName,
          email: email,
          password: password,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || "Registration failed");
      }

      setMessage("Account created successfully! You can now sign in.");

      setFullName("");
      setEmail("");
      setPassword("");

    } catch (error) {
      setError(error.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="register-container">
      <div className="register-card">

        <h1 className="	register-title">Create account</h1>

        <p className="register-subtitle">
          Join Company Document AI.
        </p>

        {message && (
          <p className="register-success">{message}</p>
        )}

        {error && (
          <p className="register-error">{error}</p>
        )}

        <form className="register-form-group" onSubmit={handleSubmit}>

          <div className="register-form-group">
            <label htmlFor="full_name">Full name</label>

            <input
              type="text"
              id="full_name"
              name="full_name"
              placeholder="Enter your full name"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              required
            />
          </div>

          <div className="register-form-group">
            <label htmlFor="email">Email address</label>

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

          <div className="register-form-group">
            <label htmlFor="password">Password</label>

           <div className="register-password-wrapper">
                <input
                  type={showPassword ? "text" : "password"}
                  id="password"
                  name="password"
                  placeholder="Create a password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  minLength={12}
                  maxLength={128}
                  required
                />

                <button
                  type="button"
                  className="register-password-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
          </div>

          <div className="register-form button">
          <button type="submit" disabled={loading}>
            {loading ? "Creating account..." : "Create account"}
          </button>

          </div>

        </form>

        <p className="register-footer">
          Already have an account? <Link to="/">Sign in</Link>
        </p>

      </div>
    </div>
  );
}

export default Register;
