import React, { useMemo, useState } from "react";
import { BookOpen, CalendarDays, Check, CheckCircle2, Circle, ClipboardList, Clock3, LogOut, Menu, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useTasks } from "../context/TaskContext";

const blank = { title:"", subject:"", dueDate:"", priority:"Medium", description:"", completed:false };
const today = () => new Date().toISOString().slice(0,10);
const prettyDate = (value) => value ? new Date(`${value}T00:00:00`).toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"}) : "No deadline";

export default function Dashboard() {
  const { user, logout } = useAuth();
  const { tasks, addTask, updateTask, deleteTask } = useTasks();
  const [filter,setFilter]=useState("All"); const [search,setSearch]=useState("");
  const [modal,setModal]=useState(false); const [editing,setEditing]=useState(null); const [form,setForm]=useState(blank);
  const [mobileNav,setMobileNav]=useState(false); const [notice,setNotice]=useState("");

  const counts = useMemo(()=>({
    total:tasks.length, pending:tasks.filter(t=>!t.completed).length, completed:tasks.filter(t=>t.completed).length,
    upcoming:tasks.filter(t=>!t.completed && t.dueDate && t.dueDate>=today()).length
  }),[tasks]);

  const visible = useMemo(()=>{
    return tasks.filter(t=>{
      const matchFilter=filter==="All" || (filter==="Pending"&&!t.completed) || (filter==="Completed"&&t.completed);
      const q=search.toLowerCase();
      return matchFilter && `${t.title} ${t.subject} ${t.description}`.toLowerCase().includes(q);
    }).sort((a,b)=>(a.dueDate||"9999").localeCompare(b.dueDate||"9999"));
  },[tasks,filter,search]);

  function openNew(){setEditing(null);setForm(blank);setModal(true);}
  function openEdit(task){setEditing(task);setForm({...blank,...task});setModal(true);}
  async function save(e){
    e.preventDefault();
    if(!form.title.trim()) return;
    try {
      const payload={...form,title:form.title.trim(),subject:form.subject.trim()};
      if(editing) await updateTask(editing.id,payload); else await addTask(payload);
      setModal(false); setNotice(editing?"Task updated successfully.":"Task added successfully.");
      setTimeout(()=>setNotice(""),2500);
    } catch { setNotice("Could not save the task. Please try again."); }
  }
  async function toggle(task){await updateTask(task.id,{completed:!task.completed});}
  async function remove(task){if(window.confirm(`Delete "${task.title}"?`)) await deleteTask(task.id);}

  return <div className="app-shell">
    <aside className={`sidebar ${mobileNav?"sidebar-open":""}`}>
      <div className="side-brand"><div className="side-logo"><BookOpen size={21}/></div><span>Study<span>Mate</span></span><button className="mobile-close" onClick={()=>setMobileNav(false)}><X/></button></div>
      <div className="side-label">MENU</div>
      <button className="nav-item active"><ClipboardList size={18}/> Dashboard</button>
      <button className="nav-item" onClick={()=>{setFilter("All");setMobileNav(false);}}><BookOpen size={18}/> My Tasks</button>
      <button className="nav-item" onClick={openNew}><Plus size={18}/> Add Task</button>
      <div className="side-bottom">
        <div className="side-tip"><div className="tip-icon">✦</div><b>Stay on track!</b><p>Small steps every day lead to big results.</p></div>
        <button className="nav-item logout-link" onClick={logout}><LogOut size={18}/> Logout</button>
      </div>
    </aside>
    {mobileNav && <div className="scrim" onClick={()=>setMobileNav(false)}/>}
    <main className="main-area">
      <header className="topbar">
        <button className="mobile-menu" onClick={()=>setMobileNav(true)}><Menu/></button>
        <div><span className="top-eyebrow">STUDENT WORKSPACE</span><h2>Dashboard</h2></div>
        <div className="profile"><div className="avatar">{(user?.displayName||user?.email||"S").charAt(0).toUpperCase()}</div><div className="profile-copy"><b>{user?.displayName||"Student"}</b><span>{user?.email}</span></div></div>
      </header>
      <section className="content">
        <div className="welcome-row"><div><p className="eyebrow">{new Date().toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"})}</p><h1>Hello, {user?.displayName?.split(" ")[0]||"Student"} <span>👋</span></h1><p className="welcome-sub">Here's what's happening with your studies today.</p></div><button className="primary-button add-main" onClick={openNew}><Plus size={18}/> Add new task</button></div>
        <div className="stats-grid">
          <Stat icon={<ClipboardList/>} color="purple" label="Total tasks" value={counts.total} foot="All your study tasks"/>
          <Stat icon={<Clock3/>} color="orange" label="Pending tasks" value={counts.pending} foot="Waiting to be completed"/>
          <Stat icon={<CheckCircle2/>} color="green" label="Completed tasks" value={counts.completed} foot="Great work so far"/>
          <Stat icon={<CalendarDays/>} color="blue" label="Upcoming deadlines" value={counts.upcoming} foot="Active future deadlines"/>
        </div>
        <section className="tasks-panel">
          <div className="panel-heading"><div><h3>My Tasks</h3><p>Manage and track your academic activities.</p></div><button className="outline-button" onClick={openNew}><Plus size={17}/> Add task</button></div>
          <div className="task-tools"><div className="filter-tabs">{["All","Pending","Completed"].map(f=><button key={f} className={filter===f?"selected":""} onClick={()=>setFilter(f)}>{f}{f==="All"&&<span>{tasks.length}</span>}</button>)}</div><div className="search-box"><Search size={17}/><input placeholder="Search tasks..." value={search} onChange={e=>setSearch(e.target.value)}/></div></div>
          {visible.length===0 ? <div className="empty-state"><div className="empty-icon"><ClipboardList size={27}/></div><h4>{tasks.length===0?"Your planner is ready!":"No tasks found"}</h4><p>{tasks.length===0?"Add your first assignment, exam or study goal to get started.":"Try another search or change the selected filter."}</p>{tasks.length===0&&<button className="primary-button" onClick={openNew}><Plus size={17}/> Create your first task</button>}</div> :
            <div className="task-list">{visible.map(task=><article className={`task-row ${task.completed?"task-done":""}`} key={task.id}>
              <button className="complete-button" onClick={()=>toggle(task)} aria-label={task.completed?"Mark pending":"Mark completed"}>{task.completed?<CheckCircle2 size={22}/>:<Circle size={22}/>}</button>
              <div className="task-info"><h4>{task.title}</h4><p>{task.subject||"General"}{task.description?` · ${task.description}`:""}</p></div>
              <div className="task-meta"><span className={`priority priority-${task.priority.toLowerCase()}`}>{task.priority}</span><span className="due-date"><CalendarDays size={14}/>{prettyDate(task.dueDate)}</span></div>
              <div className="task-actions"><button onClick={()=>openEdit(task)} aria-label="Edit task"><Pencil size={16}/></button><button onClick={()=>remove(task)} aria-label="Delete task"><Trash2 size={16}/></button></div>
            </article>)}</div>}
        </section>
        <footer className="dashboard-footer">Keep learning, keep growing. <span>✦</span></footer>
        {notice&&<div className="toast">{notice}</div>}
      </section>
    </main>
    {modal&&<div className="modal-backdrop" onMouseDown={e=>e.target===e.currentTarget&&setModal(false)}><form className="task-modal" onSubmit={save}>
      <div className="modal-head"><div><h3>{editing?"Edit task":"Add a new task"}</h3><p>Keep your academic work organised.</p></div><button type="button" className="icon-button" onClick={()=>setModal(false)}><X/></button></div>
      <label>Task title <em>*</em></label><input required autoFocus placeholder="e.g. Complete mathematics assignment" value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/>
      <div className="form-two"><div><label>Subject / Category</label><input placeholder="e.g. Mathematics" value={form.subject} onChange={e=>setForm({...form,subject:e.target.value})}/></div><div><label>Deadline</label><input type="date" value={form.dueDate} onChange={e=>setForm({...form,dueDate:e.target.value})}/></div></div>
      <label>Priority</label><select value={form.priority} onChange={e=>setForm({...form,priority:e.target.value})}><option>Low</option><option>Medium</option><option>High</option></select>
      <label>Description</label><textarea rows="3" placeholder="Add a few details (optional)" value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/>
      <label className="check-label"><input type="checkbox" checked={!!form.completed} onChange={e=>setForm({...form,completed:e.target.checked})}/> Mark as completed</label>
      <div className="modal-actions"><button type="button" className="outline-button" onClick={()=>setModal(false)}>Cancel</button><button className="primary-button">{editing?"Save changes":"Add task"}</button></div>
    </form></div>}
  </div>;
}

function Stat({icon,color,label,value,foot}) {
  return <div className="stat-card"><div className={`stat-icon ${color}`}>{icon}</div><div className="stat-label">{label}</div><div className="stat-value">{value}</div><div className="stat-foot">{foot}</div></div>;
}