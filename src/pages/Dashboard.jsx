
import React, { useEffect, useMemo, useState } from 'react';
import {
    Activity, Bell, BookOpen, CalendarDays, CheckCircle2, Circle,
    ClipboardList, Clock3, Flame, LayoutDashboard, LogOut, Menu,
    Moon, Pencil, Plus, Search, Sun, Target, Timer, Trash2, Trophy, X
} from 'lucide-react';

import { useAuth } from '../context/AuthContext';
import { useTasks } from '../context/TaskContext';

const blank = {
    title: '',
    subject: '',
    startDate: '',
    endDate: '',
    dueDate: '',
    startTime: '',
    endTime: '',
    emailTo: '',
    priority: 'Medium',
    description: '',
    completed: false,
    reminderSent: false
};

// Priority-based reminder offsets in minutes.
const REMINDER_MINUTES = {
    High: 60,
    Medium: 30,
    Low: 15
};

const getReminderMinutes = priority =>
    REMINDER_MINUTES[priority] ?? REMINDER_MINUTES.Medium;

const calculateReminderAt = (endDate, endTime, priority) => {
    if (!endDate || !endTime) return null;

    const deadline = new Date(`${endDate}T${endTime}:00`);

    if (Number.isNaN(deadline.getTime())) return null;

    return new Date(
        deadline.getTime() - getReminderMinutes(priority) * 60 * 1000
    );
};

const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const prettyDate = value =>
    value
        ? new Date(`${value}T00:00:00`).toLocaleDateString(undefined, {
            day: 'numeric',
            month: 'short',
            year: 'numeric'
        })
        : 'No deadline';

const dayDiff = date =>
    Math.ceil((new Date(`${date}T23:59:59`) - new Date()) / 86400000);

const taskStartDate = task => task.startDate || task.dueDate || '';
const taskEndDate = task => task.endDate || task.dueDate || '';

const isTaskOverdue = task => {
    const endDate = taskEndDate(task);
    if (!endDate || task.completed) return false;

    if (task.endTime) {
        return new Date(`${endDate}T${task.endTime}:00`) < new Date();
    }

    return endDate < today();
};

const formatTime = time => {
    if (!time) return '';
    const [hours, minutes] = time.split(':');
    const date = new Date();
    date.setHours(Number(hours), Number(minutes), 0, 0);

    return date.toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit'
    });
};

export default function Dashboard() {
    const { user, logout } = useAuth();
    const { tasks, addTask, updateTask, deleteTask } = useTasks();

    const [filter, setFilter] = useState('All');
    const [search, setSearch] = useState('');
    const [modal, setModal] = useState(false);
    const [editing, setEditing] = useState(null);
    const [form, setForm] = useState(blank);
    const [section, setSection] = useState('Overview');
    const [notice, setNotice] = useState('');
    const [mobileNav, setMobileNav] = useState(false);
    const [dark, setDark] = useState(
        () => localStorage.getItem('stp_theme') === 'dark'
    );
    const [bellOpen, setBellOpen] = useState(false);
    const [minutes, setMinutes] = useState(25);
    const [seconds, setSeconds] = useState(0);
    const [running, setRunning] = useState(false);
    const [session, setSession] = useState('Focus');

    useEffect(() => {
        localStorage.setItem('stp_theme', dark ? 'dark' : 'light');
        document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    }, [dark]);

    useEffect(() => {
        if (!running) return;

        const id = setInterval(() => {
            if (seconds === 0 && minutes === 0) {
                setRunning(false);
                setNotice('Focus session complete. Take a short break!');
                setMinutes(5);
                setSeconds(0);
                return;
            }

            if (seconds === 0) {
                setMinutes(m => m - 1);
                setSeconds(59);
            } else {
                setSeconds(s => s - 1);
            }
        }, 1000);

        return () => clearInterval(id);
    }, [running, minutes, seconds]);

    const counts = useMemo(() => ({
        total: tasks.length,
        pending: tasks.filter(t => !t.completed).length,
        completed: tasks.filter(t => t.completed).length,
        upcoming: tasks.filter(
            t => !t.completed && taskEndDate(t) && !isTaskOverdue(t)
        ).length
    }), [tasks]);

    const overdue = tasks.filter(isTaskOverdue);

    const notifications = [
        ...overdue.map(t => ({
            id: `o-${t.id}`,
            title: `Overdue: ${t.title}`,
            detail: `Deadline was ${prettyDate(taskEndDate(t))}${t.endTime ? ` at ${formatTime(t.endTime)}` : ''}`,
            kind: 'danger'
        })),
        ...tasks
            .filter(t =>
                !t.completed &&
                taskEndDate(t) &&
                !isTaskOverdue(t) &&
                dayDiff(taskEndDate(t)) <= 2
            )
            .map(t => ({
                id: `u-${t.id}`,
                title: `Coming up: ${t.title}`,
                detail: dayDiff(taskEndDate(t)) === 0
                    ? `Due today${t.endTime ? ` at ${formatTime(t.endTime)}` : ''}`
                    : `Due ${prettyDate(taskEndDate(t))}`,
                kind: 'warning'
            }))
    ];

    const visible = useMemo(() => {
        return tasks
            .filter(t => {
                const isOverdue = isTaskOverdue(t);

                const matchesFilter =
                    filter === 'All' ||
                    (filter === 'Pending' && !t.completed) ||
                    (filter === 'Completed' && t.completed) ||
                    (filter === 'Overdue' && isOverdue);

                const text = `${t.title || ''} ${t.subject || ''} ${t.description || ''}`;

                return matchesFilter &&
                    text.toLowerCase().includes(search.toLowerCase());
            })
            .sort((a, b) =>
                (taskEndDate(a) || '9999').localeCompare(taskEndDate(b) || '9999')
            );
    }, [tasks, filter, search]);

    const byPriority = ['High', 'Medium', 'Low'].map(p => ({
        name: p,
        count: tasks.filter(t => t.priority === p && !t.completed).length
    }));

    const subjectCounts = Object.entries(
        tasks.reduce((a, t) => {
            const key = t.subject || 'General';
            a[key] = (a[key] || 0) + 1;
            return a;
        }, {})
    )
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5);

    function flash(message) {
        setNotice(message);
        setTimeout(() => setNotice(''), 3200);
    }

    function openNew() {
        setEditing(null);
        setForm({
            ...blank,
            emailTo: user?.email || ''
        });
        setModal(true);
    }

    function openEdit(task) {
        setEditing(task);
        setForm({
            ...blank,
            ...task,
            startDate: taskStartDate(task),
            endDate: taskEndDate(task),
            dueDate: taskEndDate(task),
            emailTo: task.emailTo || user?.email || ''
        });
        setModal(true);
    }

    async function save(e) {
        e.preventDefault();

        if (!form.title.trim()) {
            flash('Please enter a task title.');
            return;
        }

        const startDate = form.startDate || '';
        const endDate = form.endDate || '';
        const priority = REMINDER_MINUTES[form.priority]
            ? form.priority
            : 'Medium';

        if ((startDate && !endDate) || (!startDate && endDate)) {
            flash('Please select both a start date and an end date.');
            return;
        }

        if ((form.startTime || form.endTime) && (!startDate || !endDate)) {
            flash('Please select start and end dates before choosing times.');
            return;
        }

        if (startDate && (!form.startTime || !form.endTime)) {
            flash('Please select both start and end times.');
            return;
        }

        if (startDate && endDate) {
            const startDateTime = new Date(`${startDate}T${form.startTime}:00`);
            const endDateTime = new Date(`${endDate}T${form.endTime}:00`);

            if (endDateTime <= startDateTime) {
                flash('End date and time must be later than start date and time.');
                return;
            }

            if (endDateTime <= new Date()) {
                flash('Please select a future task end date and time.');
                return;
            }
        }

        if (endDate && !form.emailTo.trim()) {
            flash('Please enter an email address for reminders.');
            return;
        }

        try {
            const reminderChanged =
                !editing ||
                taskStartDate(editing) !== startDate ||
                taskEndDate(editing) !== endDate ||
                (editing.startTime || '') !== (form.startTime || '') ||
                (editing.endTime || '') !== (form.endTime || '') ||
                (editing.priority || 'Medium') !== priority ||
                (editing.emailTo || '').trim().toLowerCase() !==
                form.emailTo.trim().toLowerCase() ||
                (editing.completed && !form.completed);

            const reminderAt = calculateReminderAt(
                endDate,
                form.endTime,
                priority
            );

            const payload = {
                ...form,
                title: form.title.trim(),
                subject: form.subject.trim(),
                priority,
                startDate,
                endDate,
                dueDate: endDate,
                emailTo: form.emailTo.trim(),
                reminderAt,
                reminderSent: reminderChanged
                    ? false
                    : !!editing?.reminderSent
            };

            if (editing) {
                await updateTask(editing.id, payload);
            } else {
                await addTask(payload);
            }

            setModal(false);
            flash(
                editing
                    ? 'Task updated successfully.'
                    : 'Task added successfully.'
            );
        } catch (error) {
            console.error('Task save error:', error);
            flash('Could not save task. Please try again.');
        }
    }

    async function toggle(task) {
        await updateTask(task.id, {
            completed: !task.completed
        });

        flash(
            task.completed
                ? 'Task marked pending.'
                : 'Great work! Task completed.'
        );
    }

    async function remove(task) {
        if (window.confirm(`Delete "${task.title}"?`)) {
            await deleteTask(task.id);
            flash('Task deleted.');
        }
    }

    function nav(name) {
        setSection(name);
        setMobileNav(false);

        if (name === 'My Tasks') {
            setFilter('All');
        }
    }

    const smartTip = overdue.length
        ? `You have ${overdue.length} overdue task${overdue.length > 1 ? 's' : ''}. Start with one small task to regain momentum.`
        : counts.pending
            ? `You have ${counts.pending} pending tasks. Try completing a high-priority task first.`
            : 'Everything is clear. Add a new goal to keep your momentum going.';

    const selectedReminderMinutes = getReminderMinutes(form.priority);

    return (
        <div className="app-shell">
            <aside className={`sidebar ${mobileNav ? 'sidebar-open' : ''}`}>
                <div className="side-brand">
                    <div className="side-logo"><BookOpen size={21} /></div>
                    <span>Study<span>Mate</span></span>
                    <button
                        className="mobile-close"
                        onClick={() => setMobileNav(false)}
                    >
                        <X />
                    </button>
                </div>

                <div className="side-label">WORKSPACE</div>

                {[
                    ['Overview', LayoutDashboard],
                    ['My Tasks', ClipboardList],
                    ['Calendar', CalendarDays],
                    ['Analytics', Activity],
                    ['Focus Timer', Timer]
                ].map(([name, Icon]) => (
                    <button
                        key={name}
                        className={`nav-item ${section === name ? 'active' : ''}`}
                        onClick={() => nav(name)}
                    >
                        <Icon size={18} />
                        {name}
                    </button>
                ))}

                <div className="side-bottom">
                    <div className="side-tip">
                        <div className="tip-icon">✦</div>
                        <b>Smart study tip</b>
                        <p>{smartTip}</p>
                    </div>

                    <button
                        className="nav-item"
                        onClick={() => setDark(!dark)}
                    >
                        {dark ? <Sun size={18} /> : <Moon size={18} />}
                        {dark ? 'Light mode' : 'Dark mode'}
                    </button>

                    <button className="nav-item logout-link" onClick={logout}>
                        <LogOut size={18} />
                        Logout
                    </button>
                </div>
            </aside>

            {mobileNav && (
                <div
                    className="scrim"
                    onClick={() => setMobileNav(false)}
                />
            )}

            <main className="main-area">
                <header className="topbar">
                    <button
                        className="mobile-menu"
                        onClick={() => setMobileNav(true)}
                    >
                        <Menu />
                    </button>

                    <div>
                        <span className="top-eyebrow">STUDENT WORKSPACE</span>
                        <h2>{section}</h2>
                    </div>

                    <div className="top-actions">
                        <button
                            className="icon-button notification-button"
                            onClick={() => setBellOpen(!bellOpen)}
                            aria-label="Notifications"
                        >
                            <Bell size={19} />
                            {notifications.length > 0 && (
                                <i>{notifications.length}</i>
                            )}
                        </button>

                        <div className="profile">
                            <div className="avatar">
                                {(user?.displayName || user?.email || 'S')
                                    .charAt(0)
                                    .toUpperCase()}
                            </div>
                            <div className="profile-copy">
                                <b>{user?.displayName || 'Student'}</b>
                                <span>{user?.email}</span>
                            </div>
                        </div>
                    </div>

                    {bellOpen && (
                        <div className="notification-pop">
                            <div className="pop-head">
                                <b>Notifications</b>
                                <button onClick={() => setBellOpen(false)}>
                                    <X size={16} />
                                </button>
                            </div>

                            {notifications.length ? (
                                notifications.map(n => (
                                    <div
                                        className={`notification ${n.kind}`}
                                        key={n.id}
                                    >
                                        <b>{n.title}</b>
                                        <span>{n.detail}</span>
                                    </div>
                                ))
                            ) : (
                                <p className="muted small">
                                    You're all caught up. No deadline alerts.
                                </p>
                            )}
                        </div>
                    )}
                </header>

                <section className="content">
                    {section === 'Overview' && (
                        <>
                            <div className="welcome-row">
                                <div>
                                    <p className="eyebrow">
                                        {new Date().toLocaleDateString(
                                            undefined,
                                            {
                                                weekday: 'long',
                                                month: 'long',
                                                day: 'numeric'
                                            }
                                        )}
                                    </p>
                                    <h1>
                                        Hello, {user?.displayName?.split(' ')[0] || 'Student'} 👋
                                    </h1>
                                    <p className="welcome-sub">
                                        Here's what's happening with your studies today.
                                    </p>
                                </div>

                                <button className="primary-button" onClick={openNew}>
                                    <Plus size={18} /> Add new task
                                </button>
                            </div>

                            <div className="stats-grid">
                                <Stat
                                    icon={<ClipboardList />}
                                    color="purple"
                                    label="Total tasks"
                                    value={counts.total}
                                    foot="All your study tasks"
                                />
                                <Stat
                                    icon={<Clock3 />}
                                    color="orange"
                                    label="Pending tasks"
                                    value={counts.pending}
                                    foot="Waiting to be completed"
                                />
                                <Stat
                                    icon={<CheckCircle2 />}
                                    color="green"
                                    label="Completed tasks"
                                    value={counts.completed}
                                    foot={`${counts.total ? Math.round(counts.completed / counts.total * 100) : 0}% completion rate`}
                                />
                                <Stat
                                    icon={<CalendarDays />}
                                    color="blue"
                                    label="Upcoming deadlines"
                                    value={counts.upcoming}
                                    foot="Active future deadlines"
                                />
                            </div>

                            <div className="overview-grid">
                                <section className="panel">
                                    <div className="panel-heading">
                                        <div>
                                            <h3>My Tasks</h3>
                                            <p>Manage and track your academic activities.</p>
                                        </div>
                                        <button className="outline-button" onClick={openNew}>
                                            <Plus size={16} /> Add task
                                        </button>
                                    </div>

                                    <TaskTools
                                        filter={filter}
                                        setFilter={setFilter}
                                        search={search}
                                        setSearch={setSearch}
                                        tasks={tasks}
                                    />

                                    <TaskList
                                        visible={visible}
                                        openEdit={openEdit}
                                        toggle={toggle}
                                        remove={remove}
                                        openNew={openNew}
                                        tasks={tasks}
                                    />
                                </section>

                                <aside className="panel side-panel">
                                    <div className="panel-heading">
                                        <div>
                                            <h3>Priority overview</h3>
                                            <p>Open tasks by priority</p>
                                        </div>
                                        <Target size={19} />
                                    </div>

                                    {byPriority.map(p => (
                                        <div className="priority-meter" key={p.name}>
                                            <div>
                                                <span>{p.name}</span>
                                                <b>{p.count}</b>
                                            </div>
                                            <div className="meter-track">
                                                <i
                                                    className={`meter-${p.name.toLowerCase()}`}
                                                    style={{
                                                        width: `${counts.pending ? p.count / counts.pending * 100 : 0}%`
                                                    }}
                                                />
                                            </div>
                                        </div>
                                    ))}

                                    <div className="insight-box">
                                        <Flame size={18} />
                                        <div>
                                            <b>Keep your streak alive</b>
                                            <p>
                                                {counts.completed
                                                    ? `You've completed ${counts.completed} task${counts.completed === 1 ? '' : 's'} so far. Keep going!`
                                                    : 'Complete your first task today and start building momentum.'}
                                            </p>
                                        </div>
                                    </div>
                                </aside>
                            </div>
                        </>
                    )}

                    {section === 'My Tasks' && (
                        <>
                            <div className="section-title">
                                <div>
                                    <h1>All tasks</h1>
                                    <p>Search, filter and update your assignments.</p>
                                </div>
                                <button className="primary-button" onClick={openNew}>
                                    <Plus size={18} /> Add task
                                </button>
                            </div>

                            <section className="panel">
                                <TaskTools
                                    filter={filter}
                                    setFilter={setFilter}
                                    search={search}
                                    setSearch={setSearch}
                                    tasks={tasks}
                                />
                                <TaskList
                                    visible={visible}
                                    openEdit={openEdit}
                                    toggle={toggle}
                                    remove={remove}
                                    openNew={openNew}
                                    tasks={tasks}
                                />
                            </section>
                        </>
                    )}

                    {section === 'Calendar' && (
                        <>
                            <div className="section-title">
                                <div>
                                    <h1>Deadline calendar</h1>
                                    <p>Your upcoming academic deadlines in date order.</p>
                                </div>
                                <button className="primary-button" onClick={openNew}>
                                    <Plus size={18} /> Add task
                                </button>
                            </div>

                            <section className="panel calendar-panel">
                                {tasks
                                    .filter(t => taskEndDate(t))
                                    .sort((a, b) => taskEndDate(a).localeCompare(taskEndDate(b)))
                                    .map(t => (
                                        <div className="calendar-row" key={t.id}>
                                            <div className="calendar-date">
                                                <b>
                                                    {new Date(`${taskEndDate(t)}T00:00:00`).getDate()}
                                                </b>
                                                <span>
                                                    {new Date(`${taskEndDate(t)}T00:00:00`)
                                                        .toLocaleDateString(undefined, { month: 'short' })}
                                                </span>
                                            </div>

                                            <div className="task-info">
                                                <h4>{t.title}</h4>
                                                <p>
                                                    {t.subject || 'General'} · {taskStartDate(t) && taskStartDate(t) !== taskEndDate(t) ? `${prettyDate(taskStartDate(t))} – ${prettyDate(taskEndDate(t))}` : prettyDate(taskEndDate(t))}
                                                    {t.startTime && t.endTime
                                                        ? ` · ${formatTime(t.startTime)} – ${formatTime(t.endTime)}`
                                                        : ''}
                                                </p>
                                            </div>

                                            <span className={`priority priority-${(t.priority || 'Medium').toLowerCase()}`}>
                                                {t.priority || 'Medium'}
                                            </span>

                                            <span className={
                                                t.completed
                                                    ? 'status-done'
                                                    : 'status-pending'
                                            }>
                                                {t.completed
                                                    ? 'Completed'
                                                    : isTaskOverdue(t)
                                                        ? 'Overdue'
                                                        : 'Upcoming'}
                                            </span>

                                            <button
                                                className="icon-button"
                                                onClick={() => openEdit(t)}
                                            >
                                                <Pencil size={16} />
                                            </button>
                                        </div>
                                    ))}

                                {!tasks.some(t => taskEndDate(t)) && (
                                    <Empty
                                        title="No deadlines yet"
                                        text="Tasks with a due date will appear here."
                                        action={openNew}
                                    />
                                )}
                            </section>
                        </>
                    )}

                    {section === 'Analytics' && (
                        <>
                            <div className="section-title">
                                <div>
                                    <h1>Productivity analytics</h1>
                                    <p>A quick look at your study progress.</p>
                                </div>
                            </div>

                            <div className="stats-grid">
                                <Stat
                                    icon={<ClipboardList />}
                                    color="purple"
                                    label="Tasks created"
                                    value={counts.total}
                                    foot="Total tracked tasks"
                                />
                                <Stat
                                    icon={<CheckCircle2 />}
                                    color="green"
                                    label="Tasks completed"
                                    value={counts.completed}
                                    foot="Finished tasks"
                                />
                                <Stat
                                    icon={<Target />}
                                    color="blue"
                                    label="Completion rate"
                                    value={`${counts.total ? Math.round(counts.completed / counts.total * 100) : 0}%`}
                                    foot="Completed / total"
                                />
                                <Stat
                                    icon={<Trophy />}
                                    color="orange"
                                    label="Overdue tasks"
                                    value={overdue.length}
                                    foot="Need your attention"
                                />
                            </div>

                            <div className="overview-grid">
                                <section className="panel analytics-panel">
                                    <div className="panel-heading">
                                        <div>
                                            <h3>Tasks by subject</h3>
                                            <p>Distribution of your study workload</p>
                                        </div>
                                    </div>

                                    {subjectCounts.length ? (
                                        subjectCounts.map(([name, count]) => (
                                            <div className="subject-bar" key={name}>
                                                <div>
                                                    <span>{name}</span>
                                                    <b>{count}</b>
                                                </div>
                                                <div className="meter-track">
                                                    <i
                                                        style={{
                                                            width: `${count / Math.max(...subjectCounts.map(x => x[1])) * 100}%`
                                                        }}
                                                    />
                                                </div>
                                            </div>
                                        ))
                                    ) : (
                                        <p className="muted">
                                            Add tasks with subjects to see your breakdown.
                                        </p>
                                    )}
                                </section>

                                <section className="panel analytics-panel">
                                    <div className="panel-heading">
                                        <div>
                                            <h3>Priority distribution</h3>
                                            <p>Pending tasks grouped by priority</p>
                                        </div>
                                    </div>

                                    {byPriority.map(p => (
                                        <div className="subject-bar" key={p.name}>
                                            <div>
                                                <span>{p.name}</span>
                                                <b>{p.count}</b>
                                            </div>
                                            <div className="meter-track">
                                                <i
                                                    className={`meter-${p.name.toLowerCase()}`}
                                                    style={{
                                                        width: `${counts.pending ? p.count / counts.pending * 100 : 0}%`
                                                    }}
                                                />
                                            </div>
                                        </div>
                                    ))}
                                </section>
                            </div>
                        </>
                    )}

                    {section === 'Focus Timer' && (
                        <>
                            <div className="section-title">
                                <div>
                                    <h1>Pomodoro focus timer</h1>
                                    <p>Work in focused intervals and take regular breaks.</p>
                                </div>
                            </div>

                            <section className="panel timer-panel">
                                <div className="timer-tabs">
                                    <button
                                        className={session === 'Focus' ? 'selected' : ''}
                                        onClick={() => {
                                            setSession('Focus');
                                            setRunning(false);
                                            setMinutes(25);
                                            setSeconds(0);
                                        }}
                                    >
                                        Focus · 25 min
                                    </button>

                                    <button
                                        className={session === 'Short break' ? 'selected' : ''}
                                        onClick={() => {
                                            setSession('Short break');
                                            setRunning(false);
                                            setMinutes(5);
                                            setSeconds(0);
                                        }}
                                    >
                                        Short break · 5 min
                                    </button>

                                    <button
                                        className={session === 'Long break' ? 'selected' : ''}
                                        onClick={() => {
                                            setSession('Long break');
                                            setRunning(false);
                                            setMinutes(15);
                                            setSeconds(0);
                                        }}
                                    >
                                        Long break · 15 min
                                    </button>
                                </div>

                                <div className="timer-ring">
                                    <div>
                                        <span>
                                            {String(minutes).padStart(2, '0')}:
                                            {String(seconds).padStart(2, '0')}
                                        </span>
                                        <small>{session.toUpperCase()}</small>
                                    </div>
                                </div>

                                <div className="timer-controls">
                                    <button
                                        className="primary-button"
                                        onClick={() => setRunning(!running)}
                                    >
                                        {running ? 'Pause timer' : 'Start focus'}
                                    </button>

                                    <button
                                        className="outline-button"
                                        onClick={() => {
                                            setRunning(false);
                                            setMinutes(
                                                session === 'Focus'
                                                    ? 25
                                                    : session === 'Short break'
                                                        ? 5
                                                        : 15
                                            );
                                            setSeconds(0);
                                        }}
                                    >
                                        Reset
                                    </button>
                                </div>

                                <p className="muted">
                                    Tip: silence distractions and focus on one task until the timer ends.
                                    Keep this tab open while the timer runs.
                                </p>
                            </section>
                        </>
                    )}

                    <footer className="dashboard-footer">
                        Keep learning, keep growing. <span>✦</span>
                    </footer>

                    {notice && <div className="toast">{notice}</div>}
                </section>
            </main>

            {modal && (
                <div
                    className="modal-backdrop"
                    onMouseDown={e =>
                        e.target === e.currentTarget && setModal(false)
                    }
                >
                    <form className="task-modal" onSubmit={save}>
                        <div className="modal-head">
                            <div>
                                <h3>{editing ? 'Edit task' : 'Add a new task'}</h3>
                                <p>Keep your academic work organised.</p>
                            </div>

                            <button
                                type="button"
                                className="icon-button"
                                onClick={() => setModal(false)}
                            >
                                <X />
                            </button>
                        </div>

                        <label>Task title <em>*</em></label>
                        <input
                            required
                            autoFocus
                            placeholder="e.g. Complete mathematics assignment"
                            value={form.title}
                            onChange={e =>
                                setForm({ ...form, title: e.target.value })
                            }
                        />

                        <div className="form-two">
                            <div>
                                <label>Subject / Category</label>
                                <input
                                    placeholder="e.g. Mathematics"
                                    value={form.subject}
                                    onChange={e =>
                                        setForm({ ...form, subject: e.target.value })
                                    }
                                />
                            </div>

                            <div>
                                <label>Start Date</label>
                                <input
                                    type="date"
                                    value={form.startDate}
                                    onChange={e =>
                                        setForm({
                                            ...form,
                                            startDate: e.target.value,
                                            endDate: form.endDate && form.endDate < e.target.value
                                                ? e.target.value
                                                : form.endDate
                                        })
                                    }
                                />
                            </div>
                        </div>

                        <div className="form-two">
                            <div>
                                <label>End Date / Deadline</label>
                                <input
                                    type="date"
                                    min={form.startDate || today()}
                                    value={form.endDate}
                                    onChange={e =>
                                        setForm({ ...form, endDate: e.target.value })
                                    }
                                />
                            </div>
                            <div className="date-help">
                                <label>Schedule</label>
                                <p className="muted small">
                                    Choose the date your task begins and the date it ends.
                                </p>
                            </div>
                        </div>

                        <div className="form-two">
                            <div>
                                <label>Start Time</label>
                                <input
                                    type="time"
                                    value={form.startTime}
                                    onChange={e =>
                                        setForm({ ...form, startTime: e.target.value })
                                    }
                                />
                            </div>

                            <div>
                                <label>End Time / Deadline</label>
                                <input
                                    type="time"
                                    value={form.endTime}
                                    onChange={e =>
                                        setForm({ ...form, endTime: e.target.value })
                                    }
                                />
                            </div>
                        </div>

                        <label>Email Reminder Address</label>
                        <input
                            type="email"
                            required={!!form.endDate}
                            placeholder="Enter email for reminder"
                            value={form.emailTo}
                            onChange={e =>
                                setForm({ ...form, emailTo: e.target.value })
                            }
                        />

                        <label>Priority</label>
                        <select
                            value={form.priority}
                            onChange={e =>
                                setForm({ ...form, priority: e.target.value })
                            }
                        >
                            <option>Low</option>
                            <option>Medium</option>
                            <option>High</option>
                        </select>

                        <p className="muted small">
                            {form.endDate && form.endTime
                                ? `A ${form.priority.toLowerCase()} priority reminder is scheduled ${selectedReminderMinutes} minutes before the task ends, provided the task is still incomplete.`
                                : `Select an end date and time to schedule your ${selectedReminderMinutes}-minute priority-based reminder.`}
                        </p>

                        <label>Description</label>
                        <textarea
                            rows="3"
                            placeholder="Add a few details (optional)"
                            value={form.description}
                            onChange={e =>
                                setForm({ ...form, description: e.target.value })
                            }
                        />

                        <label className="check-label">
                            <input
                                type="checkbox"
                                checked={!!form.completed}
                                onChange={e =>
                                    setForm({
                                        ...form,
                                        completed: e.target.checked
                                    })
                                }
                            />
                            Mark as completed
                        </label>

                        <div className="modal-actions">
                            <button
                                type="button"
                                className="outline-button"
                                onClick={() => setModal(false)}
                            >
                                Cancel
                            </button>

                            <button className="primary-button" type="submit">
                                {editing ? 'Save changes' : 'Add task'}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}

function Stat({ icon, color, label, value, foot }) {
    return (
        <div className="stat-card">
            <div className={`stat-icon ${color}`}>{icon}</div>
            <div className="stat-label">{label}</div>
            <div className="stat-value">{value}</div>
            <div className="stat-foot">{foot}</div>
        </div>
    );
}

function TaskTools({ filter, setFilter, search, setSearch, tasks }) {
    return (
        <div className="task-tools">
            <div className="filter-tabs">
                {['All', 'Pending', 'Completed', 'Overdue'].map(f => (
                    <button
                        key={f}
                        className={filter === f ? 'selected' : ''}
                        onClick={() => setFilter(f)}
                    >
                        {f}
                        {f === 'All' && <span>{tasks.length}</span>}
                    </button>
                ))}
            </div>

            <div className="search-box">
                <Search size={16} />
                <input
                    placeholder="Search tasks..."
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                />
            </div>
        </div>
    );
}

function TaskList({ visible, openEdit, toggle, remove, openNew, tasks }) {
    if (visible.length === 0) {
        return (
            <Empty
                title={tasks.length ? 'No tasks found' : 'Your planner is ready!'}
                text={
                    tasks.length
                        ? 'Try another search or change the selected filter.'
                        : 'Add your first assignment, exam or study goal to get started.'
                }
                action={openNew}
            />
        );
    }

    return (
        <div className="task-list">
            {visible.map(t => (
                <article
                    className={`task-row ${t.completed ? 'task-done' : ''}`}
                    key={t.id}
                >
                    <button
                        className="complete-button"
                        onClick={() => toggle(t)}
                        aria-label={t.completed ? 'Mark pending' : 'Mark completed'}
                    >
                        {t.completed
                            ? <CheckCircle2 size={22} />
                            : <Circle size={22} />}
                    </button>

                    <div className="task-info">
                        <h4>{t.title}</h4>
                        <p>
                            {t.subject || 'General'}
                            {t.description ? ` · ${t.description}` : ''}
                        </p>
                    </div>

                    <div className="task-meta">
                        <span className={`priority priority-${(t.priority || 'Medium').toLowerCase()}`}>
                            {t.priority || 'Medium'}
                        </span>

                        <span className="due-date">
                            <CalendarDays size={14} />
                            {taskStartDate(t) && taskStartDate(t) !== taskEndDate(t)
                                ? `${prettyDate(taskStartDate(t))} – ${prettyDate(taskEndDate(t))}`
                                : prettyDate(taskEndDate(t))}
                        </span>

                        {t.startTime && t.endTime && (
                            <span className="due-date">
                                <Clock3 size={14} />
                                {formatTime(t.startTime)} – {formatTime(t.endTime)}
                            </span>
                        )}

                        {!t.completed && isTaskOverdue(t) && (
                            <span className="status-pending">Overdue</span>
                        )}
                    </div>

                    <div className="task-actions">
                        <button
                            onClick={() => openEdit(t)}
                            aria-label="Edit task"
                        >
                            <Pencil size={16} />
                        </button>

                        <button
                            onClick={() => remove(t)}
                            aria-label="Delete task"
                        >
                            <Trash2 size={16} />
                        </button>
                    </div>
                </article>
            ))}
        </div>
    );
}

function Empty({ title, text, action }) {
    return (
        <div className="empty-state">
            <div className="empty-icon">
                <ClipboardList size={27} />
            </div>
            <h4>{title}</h4>
            <p>{text}</p>
            <button className="primary-button" onClick={action}>
                <Plus size={16} /> Create a task
            </button>
        </div>
    );
}
