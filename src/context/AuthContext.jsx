import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import {
  createUserWithEmailAndPassword, onAuthStateChanged, signInWithEmailAndPassword,
  signOut, updateProfile
} from "firebase/auth";
import { auth, firebaseEnabled } from "../firebase";

const AuthContext = createContext(null);
const USERS_KEY = "stp_demo_users";
const SESSION_KEY = "stp_demo_session";

function readUsers() {
  try { return JSON.parse(localStorage.getItem(USERS_KEY) || "{}"); }
  catch { return {}; }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (firebaseEnabled) {
      return onAuthStateChanged(auth, (current) => {
        setUser(current ? { uid: current.uid, email: current.email, displayName: current.displayName || "" } : null);
        setLoading(false);
      });
    }
    const session = localStorage.getItem(SESSION_KEY);
    if (session) {
      const users = readUsers();
      const found = Object.values(users).find((u) => u.uid === session);
      if (found) setUser(found);
    }
    setLoading(false);
  }, []);

  const register = async (name, email, password) => {
    if (firebaseEnabled) {
      const result = await createUserWithEmailAndPassword(auth, email, password);
      await updateProfile(result.user, { displayName: name });
      setUser({ uid: result.user.uid, email: result.user.email, displayName: name });
      return;
    }
    const users = readUsers();
    const key = email.trim().toLowerCase();
    if (users[key]) throw new Error("An account with this email already exists.");
    const newUser = { uid: crypto.randomUUID(), email: key, displayName: name.trim(), password };
    users[key] = newUser;
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
    localStorage.setItem(SESSION_KEY, newUser.uid);
    setUser({ uid: newUser.uid, email: newUser.email, displayName: newUser.displayName });
  };

  const login = async (email, password) => {
    if (firebaseEnabled) {
      const result = await signInWithEmailAndPassword(auth, email, password);
      setUser({ uid: result.user.uid, email: result.user.email, displayName: result.user.displayName || "" });
      return;
    }
    const account = readUsers()[email.trim().toLowerCase()];
    if (!account || account.password !== password) throw new Error("Invalid email or password.");
    localStorage.setItem(SESSION_KEY, account.uid);
    setUser({ uid: account.uid, email: account.email, displayName: account.displayName });
  };

  const logout = async () => {
    if (firebaseEnabled) await signOut(auth);
    else localStorage.removeItem(SESSION_KEY);
    setUser(null);
  };

  const value = useMemo(() => ({ user, loading, register, login, logout }), [user, loading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}