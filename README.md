# SATYA_Project — StudyMate Student Task Planner

Enhanced React + Vite + Firebase version of the public Student Task Planner repository.

## Existing functionality retained
- Register, login and logout
- Firebase Email/Password authentication when Firebase environment variables are configured
- Local browser demo mode when Firebase is not configured
- Add, edit, delete, search and filter tasks
- Task subject, deadline, priority, description and completion status
- Responsive layout

## New features in this review build
1. **Dark / light mode** — theme selection is saved in browser localStorage.
2. **In-app deadline notification centre** — shows overdue tasks and deadlines due within two days. These are derived from your task list when the app is open; they are not email or push notifications.
3. **Productivity analytics** — completion rate, overdue count, subject breakdown and pending task priority breakdown.
4. **Deadline calendar list** — date-ordered list of tasks with deadlines.
5. **Pomodoro focus timer** — 25-minute focus, 5-minute short break and 15-minute long break. Keep the browser tab open while it runs.
6. **Smart study tip** — simple local suggestions based on pending and overdue tasks (not an external AI service).

## Run on Windows PowerShell

1. Extract `SATYA_Project.zip`.
2. Open PowerShell in the extracted `SATYA_Project` folder.
3. Run:

```powershell
npm install
npm run dev
```

4. Open the local URL Vite prints, usually `http://localhost:5173`.
5. Choose **Create account** to use demo mode, or configure Firebase below.

## Enable Firebase

1. Open Firebase Console and create/select your project.
2. Enable **Authentication → Sign-in method → Email/Password**.
3. Create a Firestore database.
4. Copy `.env.example` to `.env` and enter your Firebase web app values in the `VITE_FIREBASE_*` fields.
5. Restart the Vite server.

Never commit `.env` or private credentials to GitHub. Demo mode stores its demo account in localStorage and is only for local evaluation, not production authentication.

## Build check

```powershell
npm run build
npm run preview
```

## Important implementation notes
- Existing Firestore task collection name remains `tasks`; each task is scoped by `userId`.
- Use the Firestore security rules in the original repository README, and verify rules before deploying.
- Email reminders, browser push notifications, Google Calendar sync and a real generative-AI assistant are **not** included in this review build. They need additional server-side configuration, credentials, permissions and deployment setup; no secret keys are embedded in the frontend.
- The Pomodoro timer runs only while the page is open and active enough for the browser to execute timers.
