import API_URL from "../services/api";
import { useState } from "react";

function ResetPassword() {
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState("");
  const [success, setSuccess] = useState(false);

  const darkMode = document.documentElement.getAttribute("data-theme") === "dark" || localStorage.getItem("rideAppTheme") === "dark";

  const colors = darkMode
    ? {
        background: "#171411",
        card: "#211d18",
        border: "#4a4036",
        text: "#f8f1e5",
        subText: "#d6c9b5",
        inputBg: "#29231d",
        primaryButton: "#5a4a3b",
        statusBg: "#29231d",
        shadow: "0 20px 60px rgba(0,0,0,0.55)",
      }
    : {
        background: "#f5f0e6",
        card: "#ffffff",
        border: "#d8cdbb",
        text: "#4a4036",
        subText: "#756b5d",
        inputBg: "#ffffff",
        primaryButton: "#6b5a48",
        statusBg: "#eee5d5",
        shadow: "0 20px 60px rgba(74,64,54,0.12)",
      };

  const handleResetSubmit = async (e) => {
    e.preventDefault();

    if (newPassword.length < 6) {
      setStatus("Password must be at least 6 characters.");
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");
    const email = params.get("email");

    if (!token || !email) {
      setStatus("Invalid or missing reset token links.");
      return;
    }

    setLoading(true);
    setStatus("");

    try {
      const response = await fetch(`${API_URL}/api/auth/reset-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, token, newPassword }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        setStatus(data.message || "Failed to reset password.");
        return;
      }

      setSuccess(true);
      setStatus("Password reset successfully! Redirecting to login...");
      setTimeout(() => {
        window.location.href = "/";
      }, 3000);
    } catch (error) {
      console.error("RESET ERROR:", error);
      setStatus("Unable to connect to the server.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: "100dvh", width: "100%", background: colors.background, display: "flex", alignItems: "center", justifyContent: "center", padding: "20px", boxSizing: "border-box" }}>
      <div style={{ width: "100%", maxWidth: "400px", background: colors.card, borderRadius: "22px", padding: "28px", boxShadow: colors.shadow, border: `1px solid ${colors.border}` }}>
        <div style={{ textAlign: "center", marginBottom: "25px" }}>
          <div style={{ fontSize: "48px", marginBottom: "8px" }}>🔒</div>
          <h1 style={{ margin: 0, color: colors.text, fontSize: "26px", fontWeight: 900 }}>Set New Password</h1>
          <p style={{ color: colors.subText, fontSize: "13px", marginTop: "6px" }}>Enter your secure new password below</p>
        </div>

        {!success ? (
          <form onSubmit={handleResetSubmit}>
            <label style={{ display: "block", marginBottom: "7px", fontSize: "13px", fontWeight: 800, color: colors.text }}>New Password</label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="••••••••"
              disabled={loading}
              style={{ width: "100%", boxSizing: "border-box", padding: "13px", border: `1px solid ${colors.border}`, borderRadius: "11px", fontSize: "15px", background: colors.inputBg, color: colors.text, outline: "none" }}
            />
            <button
              type="submit"
              disabled={loading}
              style={{ width: "100%", marginTop: "18px", padding: "14px", border: "none", borderRadius: "12px", background: loading ? "#9a8d7c" : colors.primaryButton, color: "white", fontSize: "15px", fontWeight: 900, cursor: loading ? "not-allowed" : "pointer" }}
            >
              {loading ? "Updating..." : "✓ Update Password"}
            </button>
          </form>
        ) : (
          <div style={{ padding: "14px", borderRadius: "12px", background: darkMode ? "#183522" : "#dcfce7", color: darkMode ? "#a7f3c0" : "#166534", border: `1px solid ${darkMode ? "#22543d" : "#bbf7d0"}`, fontSize: "13px", fontWeight: 700, textAlign: "center" }}>
            Password successfully updated! You can now log in with your new password.
          </div>
        )}

        {status && !success && (
          <div style={{ marginTop: "14px", padding: "10px", borderRadius: "10px", background: colors.statusBg, color: colors.text, fontSize: "13px", textAlign: "center", border: `1px solid ${colors.border}` }}>
            {status}
          </div>
        )}
      </div>
    </div>
  );
}

export default ResetPassword;