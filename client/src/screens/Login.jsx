import API_URL from "../services/api";
import { useEffect, useState } from "react";

function Login({ onAuthenticated }) {
  const [mode, setMode] = useState(null); // 'login', 'register', or 'forgot'
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] =
    useState(false);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");
  const [resetSent, setResetSent] = useState(false);

  // ==========================================================
  // THEME DETECTION
  // ==========================================================

  const [darkMode, setDarkMode] = useState(() => {
    return (
      document.documentElement.getAttribute("data-theme") === "dark" ||
      localStorage.getItem("rideAppTheme") === "dark" ||
      localStorage.getItem("rideDarkMode") === "true"
    );
  });

  useEffect(() => {
    const handleThemeChange = () => {
      setDarkMode(
        document.documentElement.getAttribute("data-theme") === "dark" ||
        localStorage.getItem("rideAppTheme") === "dark" ||
        localStorage.getItem("rideDarkMode") === "true"
      );
    };

    window.addEventListener("storage", handleThemeChange);
    window.addEventListener("rideThemeChanged", handleThemeChange);

    const observer = new MutationObserver(() => {
      handleThemeChange();
    });

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    return () => {
      window.removeEventListener("storage", handleThemeChange);
      window.removeEventListener("rideThemeChanged", handleThemeChange);
      observer.disconnect();
    };
  }, []);

  const colors = darkMode
    ? {
        background: "#171411",
        card: "#211d18",
        subCard: "#29231d",
        border: "#4a4036",
        text: "#f8f1e5",
        subText: "#d6c9b5",
        inputBg: "#29231d",
        primaryButton: "#5a4a3b",
        secondaryButton: "#211d18",
        secondaryButtonText: "#f8f1e5",
        statusBg: "#29231d",
        link: "#d9b879",
        shadow: "0 20px 60px rgba(0,0,0,0.55)",
      }
    : {
        background: "#f5f0e6",
        card: "#ffffff",
        subCard: "#eee5d5",
        border: "#d8cdbb",
        text: "#4a4036",
        subText: "#756b5d",
        inputBg: "#ffffff",
        primaryButton: "#6b5a48",
        secondaryButton: "#ffffff",
        secondaryButtonText: "#4a4036",
        statusBg: "#eee5d5",
        link: "#8b6f47",
        shadow: "0 20px 60px rgba(74,64,54,0.12)",
      };

  // ==========================================================
  // RESET
  // ==========================================================

  const resetAuth = () => {
    setMode(null);
    setName("");
    setPhone("");
    setEmail("");
    setPassword("");
    setLoading(false);
    setStatus("");
    setResetSent(false);
  };

  const handleSelectLogin = () => {
    setMode("login");
    setName("");
    setEmail("");
    setPhone("");
    setPassword("");
    setStatus("");
    setResetSent(false);
  };

  const handleSelectRegister = () => {
    setMode("register");
    setName("");
    setEmail("");
    setPhone("");
    setPassword("");
    setStatus("");
    setResetSent(false);
  };

  const handleSelectForgot = () => {
    setMode("forgot");
    setPassword("");
    setStatus("");
    setResetSent(false);
  };

  // ==========================================================
  // FORGOT PASSWORD SUBMISSION
  // ==========================================================

  const handleForgotPassword = async (e) => {
    e.preventDefault();

    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail) {
      setStatus("Please enter your registered email address.");
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      setStatus("Please enter a valid email address.");
      return;
    }

    setLoading(true);
    setStatus("");

    try {
      const response = await fetch(`${API_URL}/api/auth/forgot-password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email: cleanEmail }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        setStatus(data.message || "Failed to send reset email.");
        return;
      }

      setResetSent(true);
      setStatus("Password reset link has been sent to your email.");
    } catch (error) {
      console.error("FORGOT PASSWORD ERROR:", error);
      setStatus("Unable to connect to the server.");
    } finally {
      setLoading(false);
    }
  };

  // ==========================================================
  // AUTH SUBMISSION (LOGIN / REGISTER)
  // ==========================================================

  const handleSubmit = async (e) => {
    e.preventDefault();

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.trim();
    const cleanPassword = password.trim();

    if (!cleanEmail) {
      setStatus("Please enter your email address.");
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      setStatus("Please enter a valid email address.");
      return;
    }

    if (!cleanPassword) {
      setStatus("Please enter your password.");
      return;
    }

    if (cleanPassword.length < 6) {
      setStatus("Password must be at least 6 characters.");
      return;
    }

    if (mode === "register") {
      if (!cleanName) {
        setStatus("Please enter your name.");
        return;
      }
      if (cleanName.length < 2) {
        setStatus("Name must contain at least 2 characters.");
        return;
      }
    }

    setLoading(true);
    setStatus("");

    try {
      const endpoint =
        mode === "register"
          ? `${API_URL}/api/auth/register`
          : `${API_URL}/api/auth/login`;
      const payload =
        mode === "register"
          ? {
              name: cleanName,
              email: cleanEmail,
              phone: cleanPhone || null,
              password: cleanPassword,
            }
          : {
              email: cleanEmail,
              password: cleanPassword,
            };

      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        setStatus(data.message || "Authentication failed.");
        return;
      }

      if (data.token) {
        localStorage.setItem("rideToken", data.token);
      }

      if (data.user) {
        localStorage.setItem("rideUser", JSON.stringify(data.user));
      }

      if (onAuthenticated) {
        onAuthenticated(data.user);
      }
    } catch (error) {
      console.error("AUTH ERROR:", error);
      setStatus("Unable to connect to the server.");
    } finally {
      setLoading(false);
    }
  };

  // ==========================================================
  // AUTH SELECTION SCREEN
  // ==========================================================

  if (!mode) {
    return (
      <div
        style={{
          minHeight: "100dvh",
          width: "100%",
          background: colors.background,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "20px",
          boxSizing: "border-box",
          transition: "background-color 0.25s ease",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: "400px",
            background: colors.card,
            borderRadius: "22px",
            padding: "28px",
            boxSizing: "border-box",
            boxShadow: colors.shadow,
            border: `1px solid ${colors.border}`,
            transition: "all 0.25s ease",
          }}
        >
          <div
            style={{
              textAlign: "center",
              marginBottom: "28px",
            }}
          >
            <div
              style={{
                fontSize: "48px",
                marginBottom: "8px",
              }}
            >
              🏍️
            </div>

            <h1
              style={{
                margin: 0,
                color: colors.text,
                fontSize: "28px",
                fontWeight: 900,
              }}
            >
              RideFar
            </h1>

            <p
              style={{
                color: colors.subText,
                fontSize: "14px",
                marginTop: "7px",
              }}
            >
              Welcome to RideFar
            </p>
          </div>

          <button
            type="button"
            onClick={handleSelectLogin}
            style={{
              width: "100%",
              padding: "15px",
              border: "none",
              borderRadius: "13px",
              background: colors.primaryButton,
              color: "white",
              fontSize: "15px",
              fontWeight: 900,
              cursor: "pointer",
            }}
          >
            🔐 Login
          </button>

          <button
            type="button"
            onClick={handleSelectRegister}
            style={{
              width: "100%",
              marginTop: "12px",
              padding: "15px",
              border: `1px solid ${colors.border}`,
              borderRadius: "13px",
              background: colors.secondaryButton,
              color: colors.secondaryButtonText,
              fontSize: "15px",
              fontWeight: 900,
              cursor: "pointer",
            }}
          >
            👤 Register
          </button>
        </div>
      </div>
    );
  }

  // ==========================================================
  // FORGOT PASSWORD SCREEN
  // ==========================================================

  if (mode === "forgot") {
    return (
      <div
        style={{
          minHeight: "100dvh",
          width: "100%",
          background: colors.background,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "20px",
          boxSizing: "border-box",
          transition: "background-color 0.25s ease",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: "400px",
            background: colors.card,
            borderRadius: "22px",
            padding: "28px",
            boxSizing: "border-box",
            boxShadow: colors.shadow,
            border: `1px solid ${colors.border}`,
            transition: "all 0.25s ease",
          }}
        >
          <div
            style={{
              textAlign: "center",
              marginBottom: "25px",
            }}
          >
            <div
              style={{
                fontSize: "48px",
                marginBottom: "8px",
              }}
            >
              🔑
            </div>

            <h1
              style={{
                margin: 0,
                color: colors.text,
                fontSize: "26px",
                fontWeight: 900,
              }}
            >
              Reset Password
            </h1>

            <p
              style={{
                color: colors.subText,
                fontSize: "13px",
                marginTop: "6px",
                lineHeight: 1.4,
              }}
            >
              Enter your email to receive a password reset link.
            </p>
          </div>

          {!resetSent ? (
            <form onSubmit={handleForgotPassword}>
              <label
                style={{
                  display: "block",
                  marginBottom: "7px",
                  fontSize: "13px",
                  fontWeight: 800,
                  color: colors.text,
                }}
              >
                Email Address
              </label>

              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                disabled={loading}
                autoComplete="email"
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  padding: "13px",
                  border: `1px solid ${colors.border}`,
                  borderRadius: "11px",
                  fontSize: "15px",
                  background: colors.inputBg,
                  color: colors.text,
                  outline: "none",
                }}
              />

              <button
                type="submit"
                disabled={loading}
                style={{
                  width: "100%",
                  marginTop: "18px",
                  padding: "14px",
                  border: "none",
                  borderRadius: "12px",
                  background: loading ? "#9a8d7c" : colors.primaryButton,
                  color: "white",
                  fontSize: "15px",
                  fontWeight: 900,
                  cursor: loading ? "not-allowed" : "pointer",
                }}
              >
                {loading ? "Sending Link..." : "✉️ Send Reset Link"}
              </button>
            </form>
          ) : (
            <div
              style={{
                padding: "14px",
                borderRadius: "12px",
                background: darkMode ? "#183522" : "#dcfce7",
                color: darkMode ? "#a7f3c0" : "#166534",
                border: `1px solid ${darkMode ? "#22543d" : "#bbf7d0"}`,
                fontSize: "13px",
                fontWeight: 700,
                textAlign: "center",
                lineHeight: 1.5,
              }}
            >
              Check your inbox! We sent a password reset link to <strong>{email}</strong>.
            </div>
          )}

          <button
            type="button"
            onClick={handleSelectLogin}
            disabled={loading}
            style={{
              width: "100%",
              marginTop: "12px",
              padding: "12px",
              border: `1px solid ${colors.border}`,
              borderRadius: "11px",
              background: colors.secondaryButton,
              color: colors.secondaryButtonText,
              fontSize: "14px",
              fontWeight: 800,
              cursor: loading ? "not-allowed" : "pointer",
            }}
          >
            ← Back to Login
          </button>

          {status && !resetSent && (
            <div
              style={{
                marginTop: "14px",
                padding: "10px 12px",
                borderRadius: "10px",
                background: colors.statusBg,
                color: colors.text,
                fontSize: "13px",
                fontWeight: 700,
                textAlign: "center",
                border: `1px solid ${colors.border}`,
              }}
            >
              {status}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==========================================================
  // LOGIN / REGISTER FORM
  // ==========================================================

  return (
    <div
      style={{
        minHeight: "100dvh",
        width: "100%",
        background: colors.background,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "20px",
        boxSizing: "border-box",
        transition: "background-color 0.25s ease",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "400px",
          background: colors.card,
          borderRadius: "22px",
          padding: "28px",
          boxSizing: "border-box",
          boxShadow: colors.shadow,
          border: `1px solid ${colors.border}`,
          transition: "all 0.25s ease",
        }}
      >
        <div
          style={{
            textAlign: "center",
            marginBottom: "25px",
          }}
        >
          <div
            style={{
              fontSize: "48px",
              marginBottom: "8px",
            }}
          >
            🏍️
          </div>

          <h1
            style={{
              margin: 0,
              color: colors.text,
              fontSize: "28px",
              fontWeight: 900,
            }}
          >
            RideFar
          </h1>

          <p
            style={{
              color: colors.subText,
              fontSize: "14px",
              marginTop: "7px",
            }}
          >
            {mode === "login"
              ? "Login to your account"
              : "Create your RideFar account"}
          </p>
        </div>

        <form onSubmit={handleSubmit}>
          {mode === "register" && (
            <>
              <label
                style={{
                  display: "block",
                  marginBottom: "7px",
                  fontSize: "13px",
                  fontWeight: 800,
                  color: colors.text,
                }}
              >
                Full Name
              </label>

              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your name"
                disabled={loading}
                autoComplete="name"
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  padding: "13px",
                  border: `1px solid ${colors.border}`,
                  borderRadius: "11px",
                  fontSize: "15px",
                  marginBottom: "16px",
                  background: colors.inputBg,
                  color: colors.text,
                  outline: "none",
                }}
              />

              <label
                style={{
                  display: "block",
                  marginBottom: "7px",
                  fontSize: "13px",
                  fontWeight: 800,
                  color: colors.text,
                }}
              >
                Mobile Number
              </label>

              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9876543210"
                disabled={loading}
                autoComplete="tel"
                inputMode="numeric"
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  padding: "13px",
                  border: `1px solid ${colors.border}`,
                  borderRadius: "11px",
                  fontSize: "15px",
                  marginBottom: "16px",
                  background: colors.inputBg,
                  color: colors.text,
                  outline: "none",
                }}
              />
            </>
          )}

          <label
            style={{
              display: "block",
              marginBottom: "7px",
              fontSize: "13px",
              fontWeight: 800,
              color: colors.text,
            }}
          >
            Email Address
          </label>

          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            disabled={loading}
            autoComplete="email"
            style={{
              width: "100%",
              boxSizing: "border-box",
              padding: "13px",
              border: `1px solid ${colors.border}`,
              borderRadius: "11px",
              fontSize: "15px",
              marginBottom: "16px",
              background: colors.inputBg,
              color: colors.text,
              outline: "none",
            }}
          />

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "7px",
            }}
          >
            <label
              style={{
                fontSize: "13px",
                fontWeight: 800,
                color: colors.text,
              }}
            >
              Password
            </label>

            {mode === "login" && (
              <button
                type="button"
                onClick={handleSelectForgot}
                style={{
                  border: "none",
                  background: "transparent",
                  color: colors.link,
                  fontSize: "12px",
                  fontWeight: 800,
                  cursor: "pointer",
                  padding: 0,
                }}
              >
                Forgot Password?
              </button>
            )}
          </div>

          <div
            style={{
              position: "relative",
            }}
          >
            <input
              type={
                showPassword
                  ? "text"
                  : "password"
              }
              value={password}
              onChange={(e) =>
                setPassword(
                  e.target.value
                )
              }
              placeholder="••••••••"
              disabled={loading}
              autoComplete={
                mode === "register"
                  ? "new-password"
                  : "current-password"
              }
              style={{
                width: "100%",
                boxSizing:
                  "border-box",
                padding:
                  "13px 48px 13px 13px",
                border:
                  `1px solid ${colors.border}`,
                borderRadius:
                  "11px",
                fontSize:
                  "15px",
                background:
                  colors.inputBg,
                color:
                  colors.text,
                outline:
                  "none",
              }}
            />

            <button
              type="button"
              onClick={() =>
                setShowPassword(
                  (previous) =>
                    !previous
                )
              }
              disabled={
                loading
              }
              aria-label={
                showPassword
                  ? "Hide password"
                  : "Show password"
              }
              style={{
                position:
                  "absolute",
                top: "50%",
                right: "10px",
                transform:
                  "translateY(-50%)",
                border:
                  "none",
                background:
                  "transparent",
                color:
                  colors.subText,
                fontSize:
                  "20px",
                lineHeight:
                  1,
                padding:
                  "6px",
                cursor:
                  loading
                    ? "not-allowed"
                    : "pointer",
              }}
            >
              {showPassword
                ? "🙈"
                : "👁️"}
            </button>
          </div>

          <button
            type="submit"
            disabled={loading}
            style={{
              width: "100%",
              marginTop: "18px",
              padding: "14px",
              border: "none",
              borderRadius: "12px",
              background: loading ? "#9a8d7c" : colors.primaryButton,
              color: "white",
              fontSize: "15px",
              fontWeight: 900,
              cursor: loading ? "not-allowed" : "pointer",
            }}
          >
            {loading
              ? mode === "register"
                ? "Creating Account..."
                : "Logging in..."
              : mode === "register"
              ? "👤 Register"
              : "🔐 Login"}
          </button>
        </form>

        <button
          type="button"
          onClick={resetAuth}
          disabled={loading}
          style={{
            width: "100%",
            marginTop: "10px",
            padding: "12px",
            border: `1px solid ${colors.border}`,
            borderRadius: "11px",
            background: colors.secondaryButton,
            color: colors.secondaryButtonText,
            fontSize: "14px",
            fontWeight: 800,
            cursor: loading ? "not-allowed" : "pointer",
          }}
        >
          ← Back
        </button>

        {status && (
          <div
            style={{
              marginTop: "14px",
              padding: "10px 12px",
              borderRadius: "10px",
              background: colors.statusBg,
              color: colors.text,
              fontSize: "13px",
              fontWeight: 700,
              textAlign: "center",
              border: `1px solid ${colors.border}`,
            }}
          >
            {status}
          </div>
        )}
      </div>
    </div>
  );
}

export default Login;