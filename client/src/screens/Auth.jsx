import { useState } from "react";
import API_URL from "../services/api";


function Auth({ onAuthenticated }) {
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");

  const [step, setStep] =
    useState("phone");

  const [loading, setLoading] =
    useState(false);

  const [status, setStatus] =
    useState("");

  // ==========================================================
  // SEND OTP
  // ==========================================================

  const handleSendOtp = async () => {
    const cleanPhone =
      phone.trim();

    if (!cleanPhone) {
      setStatus(
        "Please enter your mobile number."
      );
      return;
    }

    setLoading(true);
    setStatus("Sending OTP...");

    try {
      const response =
        await fetch(
          `${API_URL}/api/auth/send-otp`,
          {
            method: "POST",

            headers: {
              "Content-Type":
                "application/json",
            },

            body: JSON.stringify({
              phone: cleanPhone,
            }),
          }
        );

      const data =
        await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message ||
            "Unable to send OTP."
        );
      }

      setStep("otp");

      setStatus(
        "OTP sent. Check your server console for the development OTP."
      );
    } catch (error) {
      console.error(
        "SEND OTP ERROR:",
        error
      );

      setStatus(
        error.message ||
          "Unable to send OTP."
      );
    } finally {
      setLoading(false);
    }
  };

  // ==========================================================
  // VERIFY OTP
  // ==========================================================

  const handleVerifyOtp = async () => {
    const cleanPhone =
      phone.trim();

    const cleanOtp =
      otp.trim();

    if (!cleanOtp) {
      setStatus(
        "Please enter the OTP."
      );
      return;
    }

    setLoading(true);
    setStatus("Verifying OTP...");

    try {
      const response =
        await fetch(
          `${API_URL}/api/auth/verify-otp`,
          {
            method: "POST",

            headers: {
              "Content-Type":
                "application/json",
            },

            body: JSON.stringify({
              phone: cleanPhone,
              otp: cleanOtp,
            }),
          }
        );

      const data =
        await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message ||
            "Invalid OTP."
        );
      }

      console.log(
        "Authenticated user:",
        data.user
      );

      // ======================================================
      // SAVE USER
      // ======================================================

      localStorage.setItem(
        "rideAppUser",
        JSON.stringify(data.user)
      );

      localStorage.setItem(
        "rideAppUserId",
        data.user.id
      );

      // ======================================================
      // SEND USER TO HOME
      // ======================================================

      if (onAuthenticated) {
        onAuthenticated(
          data.user
        );
      }
    } catch (error) {
      console.error(
        "VERIFY OTP ERROR:",
        error
      );

      setStatus(
        error.message ||
          "Unable to verify OTP."
      );
    } finally {
      setLoading(false);
    }
  };

  // ==========================================================
  // BACK
  // ==========================================================

  const handleBack = () => {
    setOtp("");
    setStatus("");
    setStep("phone");
  };

  // ==========================================================
  // UI
  // ==========================================================

  return (
    <div
      style={{
        minHeight: "100dvh",
        width: "100%",
        background:
          "linear-gradient(135deg, #111827, #1e3a8a)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "20px",
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "400px",
          background: "white",
          borderRadius: "22px",
          padding: "28px",
          boxSizing: "border-box",
          boxShadow:
            "0 20px 60px rgba(0,0,0,0.3)",
        }}
      >
        {/* HEADER */}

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
              color: "#111827",
              fontSize: "28px",
              fontWeight: 900,
            }}
          >
            RideFar
          </h1>

          <p
            style={{
              color: "#6b7280",
              fontSize: "14px",
              marginTop: "7px",
            }}
          >
            Login or register to continue
          </p>
        </div>

        {/* ====================================================
            PHONE
        ==================================================== */}

        {step === "phone" && (
          <>
            <label
              style={{
                display: "block",
                marginBottom: "7px",
                fontSize: "13px",
                fontWeight: 800,
                color: "#374151",
              }}
            >
              Mobile Number
            </label>

            <input
              type="tel"
              value={phone}
              onChange={(e) =>
                setPhone(
                  e.target.value
                )
              }
              placeholder="+919876543210"
              disabled={loading}
              style={{
                width: "100%",
                boxSizing: "border-box",
                padding: "14px",
                border:
                  "1px solid #d1d5db",
                borderRadius: "12px",
                fontSize: "15px",
                outline: "none",
              }}
            />

            <button
              type="button"
              onClick={handleSendOtp}
              disabled={loading}
              style={{
                width: "100%",
                marginTop: "15px",
                padding: "14px",
                border: "none",
                borderRadius: "13px",
                background:
                  loading
                    ? "#9ca3af"
                    : "#2563eb",
                color: "white",
                fontSize: "15px",
                fontWeight: 900,
                cursor: loading
                  ? "not-allowed"
                  : "pointer",
              }}
            >
              {loading
                ? "Sending..."
                : "📱 Send OTP"}
            </button>
          </>
        )}

        {/* ====================================================
            OTP
        ==================================================== */}

        {step === "otp" && (
          <>
            <div
              style={{
                padding: "12px",
                borderRadius: "10px",
                background: "#eff6ff",
                color: "#1d4ed8",
                fontSize: "13px",
                fontWeight: 700,
                marginBottom: "16px",
              }}
            >
              OTP sent to {phone}
            </div>

            <label
              style={{
                display: "block",
                marginBottom: "7px",
                fontSize: "13px",
                fontWeight: 800,
                color: "#374151",
              }}
            >
              Enter OTP
            </label>

            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={otp}
              onChange={(e) =>
                setOtp(
                  e.target.value
                    .replace(
                      /\D/g,
                      ""
                    )
                )
              }
              placeholder="6 digit OTP"
              disabled={loading}
              style={{
                width: "100%",
                boxSizing: "border-box",
                padding: "14px",
                border:
                  "1px solid #d1d5db",
                borderRadius: "12px",
                fontSize: "18px",
                letterSpacing: "5px",
                textAlign: "center",
              }}
            />

            <button
              type="button"
              onClick={
                handleVerifyOtp
              }
              disabled={loading}
              style={{
                width: "100%",
                marginTop: "15px",
                padding: "14px",
                border: "none",
                borderRadius: "13px",
                background:
                  loading
                    ? "#9ca3af"
                    : "#2563eb",
                color: "white",
                fontSize: "15px",
                fontWeight: 900,
                cursor: loading
                  ? "not-allowed"
                  : "pointer",
              }}
            >
              {loading
                ? "Verifying..."
                : "✅ Verify & Continue"}
            </button>

            <button
              type="button"
              onClick={handleBack}
              disabled={loading}
              style={{
                width: "100%",
                marginTop: "9px",
                padding: "12px",
                border:
                  "1px solid #d1d5db",
                borderRadius: "13px",
                background: "white",
                color: "#374151",
                fontSize: "14px",
                fontWeight: 800,
              }}
            >
              ← Change Number
            </button>
          </>
        )}

        {/* STATUS */}

        {status && (
          <div
            style={{
              marginTop: "15px",
              padding: "11px",
              borderRadius: "10px",
              background: "#f3f4f6",
              color: "#374151",
              fontSize: "13px",
              fontWeight: 700,
              textAlign: "center",
            }}
          >
            {status}
          </div>
        )}
      </div>
    </div>
  );
}

export default Auth;