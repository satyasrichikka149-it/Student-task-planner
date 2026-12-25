import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import AuthLayout from "../components/AuthLayout";
import { useAuth } from "../context/AuthContext";
import { firebaseEnabled } from "../firebase";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault(); setError("");
    if (!email.trim() || !password) return setError("Please enter your email and password.");
    setBusy(true);
    try { await login(email, password); navigate("/dashboard"); }
    catch (err) { setError(err.message || "Unable to sign in. Please try again."); }
    finally { setBusy(false); }
  }

  return <AuthLayout title="Welcome back!" subtitle="Sign in to continue planning your success."
    footer={<>Don't have an account? <Link to="/register">Create account</Link></>}>
    {!firebaseEnabled && <div className="demo-note">Demo mode is active. Create an account to get started.</div>}
    <form onSubmit={submit} className="auth-form">
      <label>Email address</label>
      <div className="field-wrap"><Mail size={18} /><input type="email" placeholder="you@example.com" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email" /></div>
      <label>Password</label>
      <div className="field-wrap"><LockKeyhole size={18} /><input type={show ? "text" : "password"} placeholder="Enter your password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" /><button className="icon-button" type="button" onClick={()=>setShow(!show)} aria-label="Toggle password visibility">{show ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div>
      {error && <p className="form-error">{error}</p>}
      <button className="primary-button" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
    </form>
  </AuthLayout>;
}