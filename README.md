# Student Task Planner

A React + Vite recreation of the Student Task Planner described in the IT Workshop Record Book.

## Features

- Student registration, login and logout
- Firebase Email/Password Authentication (when Firebase environment variables are configured)
- Protected dashboard
- Task summary cards: total, pending, completed and upcoming deadlines
- Add, edit, delete, search and filter tasks
- Task subject, deadline, priority, description and completion status
- Responsive layout for desktop and mobile
- Local demo mode so the app runs without Firebase credentials
- Vercel SPA rewrite configuration

## Requirements

- Node.js 18 or later
- npm

## Run on Windows PowerShell

```powershell
# 1. Extract the ZIP and open this folder in PowerShell
cd student-task-planner

# 2. Install dependencies
npm install

# 3. Start the development server
npm run dev
```

Open the local URL printed by Vite (normally http://localhost:5173).

### Demo mode

If you do not configure Firebase, the app uses browser localStorage:
1. Open the app.
2. Choose **Create account**.
3. Register with a name, email and password (minimum 6 characters).
4. Sign in and create tasks.

Demo accounts and tasks are stored only in that browser. This mode is for local testing, not production authentication.

## Enable Firebase

1. Create a Firebase project at https://console.firebase.google.com/.
2. In Authentication → Sign-in method, enable **Email/Password**.
3. Create a Firestore database.
4. In Project settings → General → Your apps, create a Web app and copy its config.
5. Copy `.env.example` to `.env` and fill in the values:

```env
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
```

6. Restart `npm run dev`.

### Firestore security rules

Use rules like the following so signed-in users can only read and change their own tasks:

```text
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /tasks/{taskId} {
      allow create: if request.auth != null
                    && request.resource.data.userId == request.auth.uid;
      allow read, delete: if request.auth != null
                          && resource.data.userId == request.auth.uid;
      allow update: if request.auth != null
                    && resource.data.userId == request.auth.uid
                    && request.resource.data.userId == request.auth.uid;
    }
  }
}
```

## Production build

```powershell
npm run build
npm run preview
```

The production files are generated in `dist/`.

## Deploy to Vercel

1. Push the project to a GitHub repository.
2. Import that repository in Vercel.
3. Framework preset: **Vite**.
4. Build command: `npm run build`.
5. Output directory: `dist`.
6. If using Firebase, add the same `VITE_FIREBASE_*` variables in Vercel → Project Settings → Environment Variables.
7. Deploy.

`vercel.json` includes a rewrite so routes such as `/dashboard` work after refresh.

## Project structure

```text
student-task-planner/
├── index.html
├── package.json
├── vite.config.js
├── vercel.json
├── .env.example
├── .gitignore
└── src/
    ├── App.jsx
    ├── firebase.js
    ├── main.jsx
    ├── styles.css
    ├── components/
    │   └── AuthLayout.jsx
    ├── context/
    │   ├── AuthContext.jsx
    │   └── TaskContext.jsx
    └── pages/
        ├── Login.jsx
        ├── Register.jsx
        └── Dashboard.jsx
```

## Important notes

- This is a fresh implementation based on the written requirements in the record book; it is not the original repository source.
- The record book does not provide the original full source code or enough visual evidence to guarantee pixel-for-pixel matching.
- Never commit `.env` or real credentials to GitHub.
