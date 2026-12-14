import React, { useState } from "react";

const ROLES = [
  "PIC",
  "Doctor",
  "Nurse",
  "Pharmacist",
  "Cashier",
  "Lab Analyst",
  "Admin",
];

export default function AuthScreen({ onAuthSuccess }) {
  const [mode, setMode] = useState("login"); // "login" | "register"
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("Doctor");
  const [adminCode, setAdminCode] = useState("");
  const [message, setMessage] = useState("");

  function handleSubmit(e) {
    e.preventDefault();
    setMessage("");

    if (mode === "register") {
      if (role === "Admin" && adminCode !== "GILI-ADMIN-2026") {
        setMessage("Kode verifikasi Admin salah. Akun tidak dapat dibuat sebagai Admin.");
        return;
      }

      const newUser = {
        name,
        email,
        role,
        status: role === "Admin" ? "active" : "pending_approval",
      };

      localStorage.setItem("clinic_user", JSON.stringify(newUser));
      setMessage(
        role === "Admin"
          ? "Registrasi Admin berhasil."
          : "Registrasi user berhasil. Menunggu aktivasi Admin."
      );
      if (role === "Admin" && onAuthSuccess) onAuthSuccess(newUser);
      return;
    }

    const loggedInUser = {
      name: name || email.split("@")[0],
      email,
      role,
      status: "active",
    };
    localStorage.setItem("clinic_user", JSON.stringify(loggedInUser));
    if (onAuthSuccess) onAuthSuccess(loggedInUser);
  }

  return (
    <div
      style={{
        maxWidth: 420,
        margin: "48px auto",
        padding: 24,
        border: "1px solid #e2e8f0",
        borderRadius: 12,
      }}
    >
      <h2>Gili Emergency Medical Clinic</h2>
      <p>Masuk atau daftar akun pengelola / staf klinik</p>

      <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <button type="button" onClick={() => setMode("login")}>
          Masuk
        </button>
        <button type="button" onClick={() => setMode("register")}>
          Registrasi Akun
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        style={{ display: "flex", flexDirection: "column", gap: 12 }}
      >
        {mode === "register" && (
          <input
            type="text"
            placeholder="Nama Lengkap"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        )}

        <input
          type="email"
          placeholder="Alamat Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <input
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        <select value={role} onChange={(e) => setRole(e.target.value)}>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>

        {mode === "register" && role === "Admin" && (
          <input
            type="password"
            placeholder="Kode Verifikasi Admin"
            value={adminCode}
            onChange={(e) => setAdminCode(e.target.value)}
            required
          />
        )}

        <button type="submit">
          {mode === "login" ? "Masuk ke Sistem" : "Daftar Akun"}
        </button>
      </form>

      {message && <p style={{ marginTop: 12 }}>{message}</p>}
    </div>
  );
}