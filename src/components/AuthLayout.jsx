import React from "react";
import { GraduationCap, BookOpenCheck } from "lucide-react";

export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <main className="auth-page">
      <section className="auth-brand">
        <div className="brand-mark"><GraduationCap size={25} /></div>
        <span className="brand-name">Study<span>Mate</span></span>
        <div className="brand-copy">
          <div className="brand-icon"><BookOpenCheck size={34} /></div>
          <h1>Make every study session count.</h1>
          <p>Keep your assignments, exams and everyday goals organised in one simple place.</p>
          <div className="brand-dots"><i /><i /><i /></div>
        </div>
        <small>STUDENT TASK PLANNER</small>
      </section>
      <section className="auth-panel">
        <div className="auth-card">
          <div className="mobile-brand"><GraduationCap /> Study<span>Mate</span></div>
          <h2>{title}</h2>
          <p className="auth-subtitle">{subtitle}</p>
          {children}
          <div className="auth-footer">{footer}</div>
        </div>
        <p className="copyright">© {new Date().getFullYear()} StudyMate · Student Task Planner</p>
      </section>
    </main>
  );
}