import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import {
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  ArrowRight,
  LoaderCircle,
  AudioLines,
  CircleAlert,
  CircleCheck,
} from "lucide-react";

const API_URL = import.meta.env.DEV
  ? "http://127.0.0.1:8000"
  : "https://robin-ai-assistant.onrender.com";

export default function AuthForm({ signup = false }) {
  const navigate = useNavigate();
  const location = useLocation();

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState(location.state?.email || "");
  const [password, setPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [slowLoading, setSlowLoading] = useState(false);
  const [error, setError] = useState("");

  const [success, setSuccess] = useState(location.state?.success || "");

  async function handleSubmit(e) {
    e.preventDefault();

    if (loading) return;

    setError("");
    setSuccess("");

    if (signup && !username.trim()) {
      setError("Please enter your name.");
      return;
    }

    if (!email.trim() || !password) {
      setError("Please fill in all fields.");
      return;
    }

    if (signup && password.length < 6) {
      setError("Password must contain at least 6 characters.");
      return;
    }

    if (signup && new TextEncoder().encode(password).length > 72) {
      setError("Please choose a shorter password.");
      return;
    }

    setLoading(true);

    const controller = new AbortController();

    const loadingTimer = setTimeout(() => {
      setSlowLoading(true);
    }, 6000);

    const timeout = setTimeout(() => {
      controller.abort();
    }, 90000);

    try {
      const endpoint = signup ? "/signup" : "/login";

      const body = signup
        ? {
            username: username.trim(),
            email: email.trim(),
            password,
          }
        : {
            email: email.trim(),
            password,
          };

      const res = await fetch(`${API_URL}${endpoint}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok || data.error) {
        if (res.status >= 500) {
          setError("Something went wrong. Please try again.");
        } else {
          setError(
            data.error ||
              (signup
                ? "Unable to create account."
                : "Invalid email or password."),
          );
        }

        return;
      }

      if (signup && data.message) {
        navigate("/", {
          replace: true,
          state: {
            email: email.trim(),
            success: "Account created successfully. Please log in.",
          },
        });

        return;
      }

      if (!signup && data.token) {
        localStorage.setItem("token", data.token);
        localStorage.setItem("username", data.username);

        navigate("/robin", { replace: true });
        return;
      }

      setError("Unexpected response from server.");
    } catch (err) {
      if (err.name === "AbortError") {
        setError("Request timed out. Please try again.");
      } else {
        setError("Unable to connect to Robin. Check your connection.");
      }
    } finally {
      clearTimeout(loadingTimer);
      clearTimeout(timeout);

      setLoading(false);
      setSlowLoading(false);
    }
  }

  return (
    <div className="auth-page">
      {/* Left section */}

      <div className="auth-visual">
        <div className="brand-logo">
          <AudioLines size={34} />
          <span>Robin</span>
        </div>

        <div className="visual-content">
          <div className="ai-orb">
            <div className="orb-ring ring-one"></div>
            <div className="orb-ring ring-two"></div>
            <div className="orb-ring ring-three"></div>

            <AudioLines size={80} className="orb-icon" />
          </div>

          <h2>Meet your AI assistant</h2>

          <p>
            Ask questions, explore ideas and talk to Robin using your voice.
          </p>
        </div>
      </div>

      {/* Right section */}

      <div className="auth-right">
        <div className="auth-card">
          <div className="mobile-brand">
            <AudioLines size={32} />
            Robin
          </div>

          <h1>{signup ? "Create your account" : "Welcome back"}</h1>

          <p className="auth-subtitle">
            {signup
              ? "Sign up to start chatting with Robin."
              : "Log in to continue to Robin."}
          </p>

          {error && (
            <div className="auth-error" role="alert">
              <CircleAlert size={18} />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="auth-success" role="status">
              <CircleCheck size={18} />
              <span>{success}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} aria-busy={loading}>
            {signup && (
              <div className="input-group">
                <label htmlFor="username">Full name</label>

                <div className="input-wrapper">
                  <User size={19} />

                  <input
                    id="username"
                    type="text"
                    placeholder="Enter your name"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    autoComplete="name"
                    maxLength={100}
                    disabled={loading}
                    required
                  />
                </div>
              </div>
            )}

            <div className="input-group">
              <label htmlFor="email">Email address</label>

              <div className="input-wrapper">
                <Mail size={19} />

                <input
                  id="email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  disabled={loading}
                  required
                />
              </div>
            </div>

            <div className="input-group">
              <label htmlFor="password">Password</label>

              <div className="input-wrapper">
                <Lock size={19} />

                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={signup ? "new-password" : "current-password"}
                  disabled={loading}
                  required
                />

                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  disabled={loading}
                >
                  {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                </button>
              </div>
            </div>

            <button type="submit" className="auth-btn" disabled={loading}>
              {loading ? (
                <>
                  <LoaderCircle className="spinner" size={21} />

                  {signup ? "Creating account..." : "Logging in..."}
                </>
              ) : (
                <>
                  {signup ? "Create account" : "Log in"}

                  <ArrowRight size={20} />
                </>
              )}
            </button>

            {slowLoading && (
              <p className="loading-message" role="status">
                Robin is taking a little longer to respond. Please wait...
              </p>
            )}
          </form>

          <p className="auth-switch">
            {signup ? "Already have an account?" : "Don't have an account?"}

            <Link to={signup ? "/" : "/signup"}>
              {signup ? "Log in" : "Sign up"}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
