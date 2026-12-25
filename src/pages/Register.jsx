import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, LockKeyhole, Mail, UserRound } from "lucide-react";
import AuthLayout from "../components/AuthLayout";
import { useAuth } from "../context/AuthContext";
import { firebaseEnabled } from "../firebase";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [name,setName]=useState(""); const [email,setEmail]=useState(""); const [password,setPassword]=useState("");
  const [confirm,setConfirm]=useState(""); const [show,setShow]=useState(false); const [error,setError]=useState(""); const [busy,setBusy]=useState(false);

  async function submit(e) {
    e.preventDefault(); setError("");
    if (!name.trim() || !email.trim() || !password || !confirm) return setError("Please complete all fields.");
    if (password.length < 6) return setError("Password must contain at least 6 characters.");
    if (password !== confirm) return setError("Passwords do not match.");
    setBusy(true);
    try { await register(name,email,password); navigate("/dashboard"); }
    catch (err) { setError(err.message || "Unable to create account. Please try again."); }
    finally { setBusy(false); }
  }

  return <AuthLayout title="Create your account" subtitle="Start organising your academic life today."
    footer={<>Already have an account? <Link to="/login">Sign in</Link></>}>
    {!firebaseEnabled && <div className="demo-note">Demo mode is active. Your account is stored in this browser only.</div>}
    <form onSubmit={submit} className="auth-form">
      <label>Full name</label><div className="field-wrap"><UserRound size={18}/><input placeholder="Your name" value={name} onChange={e=>setName(e.target.value)} autoComplete="name"/></div>
      <label>Email address</label><div className="field-wrap"><Mail size={18}/><input type="email" placeholder="you@example.com" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="email"/></div>
      <label>Password</label><div className="field-wrap"><LockKeyhole size={18}/><input type={show?"text":"password"} placeholder="At least 6 characters" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="new-password"/><button className="icon-button" type="button" onClick={()=>setShow(!show)} aria-label="Toggle password visibility">{show?<EyeOff size={18}/>:<Eye size={18}/>}</button></div>
      <label>Confirm password</label><div className="field-wrap"><LockKeyhole size={18}/><input type="password" placeholder="Re-enter password" value={confirm} onChange={e=>setConfirm(e.target.value)} autoComplete="new-password"/></div>
      {error && <p className="form-error">{error}</p>}
      <button className="primary-button" disabled={busy}>{busy?"Creating account…":"Create account"}</button>
    </form>
  </AuthLayout>;
}