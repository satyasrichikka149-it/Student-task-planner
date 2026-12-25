import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { collection, deleteDoc, doc, onSnapshot, query, setDoc, where } from "firebase/firestore";
import { db, firebaseEnabled } from "../firebase";
import { useAuth } from "./AuthContext";

const TaskContext = createContext(null);
const storageKey = (uid) => `stp_tasks_${uid}`;

export function TaskProvider({ children }) {
  const { user } = useAuth();
  const [tasks, setTasks] = useState([]);

  useEffect(() => {
    if (!user) { setTasks([]); return; }
    if (firebaseEnabled) {
      const q = query(collection(db, "tasks"), where("userId", "==", user.uid));
      return onSnapshot(q, (snapshot) => {
        setTasks(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })));
      }, (error) => console.error("Unable to load tasks:", error));
    }
    try { setTasks(JSON.parse(localStorage.getItem(storageKey(user.uid)) || "[]")); }
    catch { setTasks([]); }
  }, [user]);

  const persistLocal = (next) => {
    setTasks(next);
    if (user && !firebaseEnabled) localStorage.setItem(storageKey(user.uid), JSON.stringify(next));
  };

  const addTask = async (task) => {
    const item = { ...task, userId: user.uid, createdAt: new Date().toISOString() };
    if (firebaseEnabled) {
      const id = crypto.randomUUID();
      await setDoc(doc(db, "tasks", id), item);
    } else persistLocal([{ ...item, id: crypto.randomUUID() }, ...tasks]);
  };

  const updateTask = async (id, changes) => {
    if (firebaseEnabled) await setDoc(doc(db, "tasks", id), changes, { merge: true });
    else persistLocal(tasks.map((task) => task.id === id ? { ...task, ...changes } : task));
  };

  const deleteTask = async (id) => {
    if (firebaseEnabled) await deleteDoc(doc(db, "tasks", id));
    else persistLocal(tasks.filter((task) => task.id !== id));
  };

  const value = useMemo(() => ({ tasks, addTask, updateTask, deleteTask }), [tasks, user]);
  return <TaskContext.Provider value={value}>{children}</TaskContext.Provider>;
}

export function useTasks() {
  const value = useContext(TaskContext);
  if (!value) throw new Error("useTasks must be used inside TaskProvider");
  return value;
}