
const { initializeApp, cert, getApps } = require("firebase-admin/app");
const { getFirestore, Timestamp } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");

const serviceAccount = JSON.parse(
    process.env.FIREBASE_SERVICE_ACCOUNT
);

if (!getApps().length) {
    initializeApp({
        credential: cert(serviceAccount),
        projectId: serviceAccount.project_id,
    });
}

const db = getFirestore();
const auth = getAuth();

function escapeHtml(value = "") {
    return String(value).replace(/[&<>"']/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
    })[char]);
}

// RESEND EMAIL INTEGRATION
async function sendEmail({ to, title, subject, dueDate, endTime }) {
    const senderName = process.env.RESEND_SENDER_NAME;
    const senderEmail = process.env.RESEND_SENDER_EMAIL;
    const apiKey = process.env.RESEND_API_KEY;

    const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify({
            from: `${senderName} <${senderEmail}>`,
            to: [to],
            subject: `StudyMate Reminder: ${title}`,
            html: `
                <div style="font-family:Arial,sans-serif;padding:20px">
                    <h2>StudyMate Task Reminder</h2>
                    <p>Your task is scheduled to end in approximately one hour.</p>
                    <h3>${escapeHtml(title)}</h3>
                    <p><b>Subject:</b> ${escapeHtml(subject || "General")}</p>
                    <p><b>Date:</b> ${escapeHtml(dueDate || "")}</p>
                    <p><b>End time:</b> ${escapeHtml(endTime || "")}</p>
                    <p>Please complete your task and update its status in StudyMate.</p>
                </div>
            `,
        }),
    });

    const result = await response.json();

    if (!response.ok) {
        throw new Error(
            `Resend API error ${response.status}: ${JSON.stringify(result)}`
        );
    }

    console.log("Resend email ID:", result.id);
}

async function processTask(taskDoc) {
    const taskRef = taskDoc.ref;
    let task;
    const now = Date.now();

    const claimed = await db.runTransaction(async (transaction) => {
        const fresh = await transaction.get(taskRef);

        if (!fresh.exists) return false;

        const data = fresh.data();

        if (
            data.completed === true ||
            data.reminderSent === true ||
            !data.emailTo ||
            !data.userId ||
            !data.reminderAt
        ) {
            return false;
        }

        const reminderMs = data.reminderAt.toMillis
            ? data.reminderAt.toMillis()
            : new Date(data.reminderAt).getTime();

        if (!Number.isFinite(reminderMs) || reminderMs > now) {
            return false;
        }

        const previousClaim = data.reminderClaimedAt?.toMillis?.() || 0;

        if (
            data.reminderStatus === "sending" &&
            now - previousClaim < 10 * 60 * 1000
        ) {
            return false;
        }

        transaction.update(taskRef, {
            reminderStatus: "sending",
            reminderClaimedAt: Timestamp.fromMillis(now),
        });

        task = data;
        return true;
    });

    if (!claimed || !task) return;

    try {
        // Verify task owner's email.
        const userRecord = await auth.getUser(task.userId);
        const accountEmail = userRecord.email;

        if (
            !accountEmail ||
            accountEmail.toLowerCase() !== String(task.emailTo).toLowerCase()
        ) {
            await taskRef.update({
                reminderStatus: "skipped",
                reminderError: "Task email does not match the account email.",
            });
            return;
        }

        // Check task completion again before sending.
        const latest = await taskRef.get();

        if (!latest.exists || latest.data().completed === true) {
            await taskRef.update({
                reminderStatus: "cancelled",
            });
            return;
        }

        await sendEmail({
            to: accountEmail,
            title: task.title || "Untitled task",
            subject: task.subject || "",
            dueDate: task.dueDate || "",
            endTime: task.endTime || "",
        });

        await taskRef.update({
            reminderSent: true,
            reminderStatus: "sent",
            reminderSentAt: Timestamp.now(),
            reminderError: "",
        });

        console.log(`Email reminder sent: ${taskDoc.id}`);

    } catch (error) {
        console.error(`Task reminder error ${taskDoc.id}:`, error);

        await taskRef.update({
            reminderStatus: "failed",
            reminderError: String(error.message || error).slice(0, 500),
        });
    }
}

async function main() {
    if (
        !process.env.FIREBASE_SERVICE_ACCOUNT ||
        !process.env.RESEND_API_KEY ||
        !process.env.RESEND_SENDER_EMAIL ||
        !process.env.RESEND_SENDER_NAME
    ) {
        throw new Error(
            "One or more required environment variables are missing."
        );
    }

    const now = Timestamp.now();

    const snapshot = await db
        .collection("tasks")
        .where("reminderAt", "<=", now)
        .get();

    console.log(`Found ${snapshot.size} due reminder candidates.`);

    for (const taskDoc of snapshot.docs) {
        await processTask(taskDoc);
    }

    console.log("Reminder check completed.");
}

main().catch((error) => {
    console.error("Reminder worker failed:", error);
    process.exitCode = 1;
});
