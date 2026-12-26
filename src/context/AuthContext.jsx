import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { createUserWithEmailAndPassword, onAuthStateChanged, signInWithEmailAndPassword, signOut, updateProfile } from 'firebase/auth';
import { auth, firebaseEnabled } from '../firebase';
const AuthContext = createContext(null);
const USERS_KEY='stp_demo_users', SESSION_KEY='stp_demo_session';
function readUsers(){ try{return JSON.parse(localStorage.getItem(USERS_KEY)||'{}')}catch{return {}} }
export function AuthProvider({children}){
 const [user,setUser]=useState(null),[loading,setLoading]=useState(true);
 useEffect(()=>{ if(firebaseEnabled) return onAuthStateChanged(auth,current=>{setUser(current?{uid:current.uid,email:current.email,displayName:current.displayName||''}:null);setLoading(false)}); const session=localStorage.getItem(SESSION_KEY); if(session){const found=Object.values(readUsers()).find(u=>u.uid===session);if(found)setUser({uid:found.uid,email:found.email,displayName:found.displayName})} setLoading(false);},[]);
 const register=async(name,email,password)=>{if(firebaseEnabled){const r=await createUserWithEmailAndPassword(auth,email,password);await updateProfile(r.user,{displayName:name});setUser({uid:r.user.uid,email:r.user.email,displayName:name});return;}const users=readUsers(),key=email.trim().toLowerCase();if(users[key])throw Error('An account with this email already exists.');const u={uid:crypto.randomUUID(),email:key,displayName:name.trim(),password};users[key]=u;localStorage.setItem(USERS_KEY,JSON.stringify(users));localStorage.setItem(SESSION_KEY,u.uid);setUser({uid:u.uid,email:u.email,displayName:u.displayName});};
 const login=async(email,password)=>{if(firebaseEnabled){const r=await signInWithEmailAndPassword(auth,email,password);setUser({uid:r.user.uid,email:r.user.email,displayName:r.user.displayName||''});return;}const a=readUsers()[email.trim().toLowerCase()];if(!a||a.password!==password)throw Error('Invalid email or password.');localStorage.setItem(SESSION_KEY,a.uid);setUser({uid:a.uid,email:a.email,displayName:a.displayName});};
 const logout=async()=>{if(firebaseEnabled)await signOut(auth);else localStorage.removeItem(SESSION_KEY);setUser(null)};
 const value=useMemo(()=>({user,loading,register,login,logout}),[user,loading]);return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth(){const v=useContext(AuthContext);if(!v)throw Error('useAuth must be used inside AuthProvider');return v}
