import React, {
    createContext,
    useContext,
    useEffect,
    useMemo,
    useState
} from 'react';

import {
    collection,
    deleteDoc,
    doc,
    onSnapshot,
    query,
    setDoc,
    where
} from 'firebase/firestore';

import { db, firebaseEnabled } from '../firebase';
import { useAuth } from './AuthContext';

const TaskContext = createContext(null);

const storageKey = uid => `stp_tasks_${uid}`;

// Older tasks only have dueDate. Use it as both their start and end date.
const normalizeTask = task => {
    const legacyDate = task.dueDate || '';

    return {
        ...task,
        startDate: task.startDate || legacyDate,
        endDate: task.endDate || legacyDate,
        // Keep dueDate in sync with endDate for legacy consumers.
        dueDate: task.endDate || legacyDate
    };
};

export function TaskProvider({ children }) {
    const { user } = useAuth();
    const [tasks, setTasks] = useState([]);

    useEffect(() => {
        if (!user) {
            setTasks([]);
            return;
        }

        if (firebaseEnabled) {
            const tasksQuery = query(
                collection(db, 'tasks'),
                where('userId', '==', user.uid)
            );

            return onSnapshot(
                tasksQuery,
                snapshot => {
                    setTasks(
                        snapshot.docs.map(document =>
                            normalizeTask({
                                id: document.id,
                                ...document.data()
                            })
                        )
                    );
                },
                error => console.error('Task sync failed', error)
            );
        }

        try {
            const saved = JSON.parse(
                localStorage.getItem(storageKey(user.uid)) || '[]'
            );
            setTasks(Array.isArray(saved) ? saved.map(normalizeTask) : []);
        } catch (error) {
            console.error('Local task loading failed:', error);
            setTasks([]);
        }
    }, [user]);

    const persist = nextTasks => {
        setTasks(nextTasks);

        if (user && !firebaseEnabled) {
            localStorage.setItem(
                storageKey(user.uid),
                JSON.stringify(nextTasks)
            );
        }
    };

    const addTask = async task => {
        if (!user) {
            throw new Error('You must be signed in to add a task.');
        }

        const item = normalizeTask({
            ...task,
            userId: user.uid,
            createdAt: new Date().toISOString()
        });

        if (firebaseEnabled) {
            const id = crypto.randomUUID();
            await setDoc(doc(db, 'tasks', id), item);
        } else {
            persist([
                { ...item, id: crypto.randomUUID() },
                ...tasks
            ]);
        }
    };

    const updateTask = async (id, changes) => {
        if (!user) {
            throw new Error('You must be signed in to update a task.');
        }

        const hasScheduleChange =
            Object.prototype.hasOwnProperty.call(changes, 'startDate') ||
            Object.prototype.hasOwnProperty.call(changes, 'endDate') ||
            Object.prototype.hasOwnProperty.call(changes, 'dueDate');

        const normalizedChanges = hasScheduleChange
            ? normalizeTask(changes)
            : changes;

        if (firebaseEnabled) {
            await setDoc(
                doc(db, 'tasks', id),
                normalizedChanges,
                { merge: true }
            );
        } else {
            persist(
                tasks.map(task =>
                    task.id === id
                        ? normalizeTask({ ...task, ...normalizedChanges })
                        : task
                )
            );
        }
    };

    const deleteTask = async id => {
        if (!user) {
            throw new Error('You must be signed in to delete a task.');
        }

        if (firebaseEnabled) {
            await deleteDoc(doc(db, 'tasks', id));
        } else {
            persist(tasks.filter(task => task.id !== id));
        }
    };

    const value = useMemo(
        () => ({ tasks, addTask, updateTask, deleteTask }),
        [tasks, user]
    );

    return (
        <TaskContext.Provider value={value}>
            {children}
        </TaskContext.Provider>
    );
}

export function useTasks() {
    const context = useContext(TaskContext);

    if (!context) {
        throw new Error('useTasks must be used inside TaskProvider');
    }

    return context;
}
