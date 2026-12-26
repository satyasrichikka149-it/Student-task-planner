
const { initializeApp, cert, getApps } = require("firebase-admin/app");
const { getFirestore, Timestamp } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");

// --------------------------------------------------
// 1. FIREBASE INITIALIZATION
// --------------------------------------------------

if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT is missing.");
}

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

// --------------------------------------------------
// 2. HTML ESCAPE FUNCTION
// --------------------------------------------------

function escapeHtml(value = "") {
    return String(value).replace(/[&<>"']/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
    })[char]);
}

// --------------------------------------------------
// 3. RESEND EMAIL FUNCTION
// --------------------------------------------------

async function sendEmail({
    to,
    title,
    subject,
    dueDate,
    endTime,
}) {
    const apiKey = process.env.RESEND_API_KEY;
    const senderName = process.env.RESEND_SENDER_NAME;
    const senderEmail = process.env.RESEND_SENDER_EMAIL;

    const response = await fetch(
        "https://api.resend.com/emails",
        {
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
                    <div style="
                        font-family: Arial, sans-serif;
                        padding: 24px;
                        color: #333;
                        max-width: 600px;
                        margin: auto;
                    ">

                        <h2 style="color: #2563eb;">
                            StudyMate Task Reminder
                        </h2>

                        <p>
                            Your task is scheduled to end
                            in approximately one hour.
                        </p>

                        <div style="
                            background: #f3f4f6;
                            padding: 18px;
                            border-radius: 10px;
                        ">

                            <h3>${escapeHtml(title)}</h3>

                            <p>
                                <b>Subject:</b>
                                ${escapeHtml(subject || "General")}
                            </p>

                            <p>
                                <b>Date:</b>
                                ${escapeHtml(dueDate || "")}
                            </p>

                            <p>
                                <b>End time:</b>
                                ${escapeHtml(endTime || "")}
                            </p>

                        </div>

                        <p>
                            Please complete your task and
                            update its status in StudyMate.
                        </p>

                        <p style="color: #777;">
                            Stay organized. Stay productive.
                        </p>

                        <p>
                            <b>Team StudyMate</b>
                        </p>

                    </div>
                `,
            }),
        }
    );

    const result = await response.json();

    if (!response.ok) {
        throw new Error(
            `Resend API error ${response.status}: ${JSON.stringify(result)}`
        );
    }

    console.log("Resend email ID:", result.id);

    return result;
}

// --------------------------------------------------
// 4. PROCESS INDIVIDUAL TASK
// --------------------------------------------------

async function processTask(taskDoc) {
    const taskRef = taskDoc.ref;

    let task;

    const now = Date.now();

    // Atomically claim the reminder.
    const claimed = await db.runTransaction(
        async (transaction) => {

            const fresh = await transaction.get(taskRef);

            if (!fresh.exists) {
                return false;
            }

            const data = fresh.data();

            // Check task eligibility.
            if (
                data.completed === true ||
                data.reminderSent === true ||
                !data.emailTo ||
                !data.userId ||
                !data.reminderAt
            ) {
                return false;
            }

            // Convert reminder time.
            const reminderMs =
                typeof data.reminderAt.toMillis === "function"
                    ? data.reminderAt.toMillis()
                    : new Date(data.reminderAt).getTime();

            if (
                !Number.isFinite(reminderMs) ||
                reminderMs > now
            ) {
                return false;
            }

            // Prevent concurrent duplicate attempts.
            const previousClaim =
                data.reminderClaimedAt?.toMillis?.() || 0;

            if (
                data.reminderStatus === "sending" &&
                now - previousClaim < 10 * 60 * 1000
            ) {
                return false;
            }

            transaction.update(taskRef, {
                reminderStatus: "sending",
                reminderClaimedAt: Timestamp.fromMillis(now),
                reminderError: "",
            });

            task = data;

            return true;
        }
    );

    if (!claimed || !task) {
        return;
    }

    try {

        // ------------------------------------------
        // Verify Firebase user's email
        // ------------------------------------------

        const userRecord = await auth.getUser(task.userId);

        const accountEmail = userRecord.email;

        if (
            !accountEmail ||
            accountEmail.toLowerCase() !==
            String(task.emailTo).trim().toLowerCase()
        ) {

            await taskRef.update({
                reminderStatus: "skipped",
                reminderError:
                    "Task email does not match the account email.",
            });

            console.log(
                `Reminder skipped: email mismatch for ${taskDoc.id}`
            );

            return;
        }

        // ------------------------------------------
        // Check completion before sending
        // ------------------------------------------

        const latest = await taskRef.get();

        if (
            !latest.exists ||
            latest.data().completed === true ||
            latest.data().reminderSent === true
        ) {

            if (latest.exists) {
                await taskRef.update({
                    reminderStatus: "cancelled",
                });
            }

            return;
        }

        // ------------------------------------------
        // Send reminder email
        // ------------------------------------------

        await sendEmail({
            to: accountEmail,

            title: task.title || "Untitled task",

            subject: task.subject || "",

            dueDate: task.dueDate || "",

            endTime: task.endTime || "",
        });

        // ------------------------------------------
        // Update Firestore after success
        // ------------------------------------------

        await taskRef.update({
            reminderSent: true,
            reminderStatus: "sent",
            reminderSentAt: Timestamp.now(),
            reminderError: "",
        });

        console.log(
            `Email reminder successfully sent: ${taskDoc.id}`
        );

    } catch (error) {

        console.error(
            `Task reminder error ${taskDoc.id}:`,
            error
        );

        await taskRef.update({
            reminderStatus: "failed",

            reminderError: String(
                error.message || error
            ).slice(0, 500),
        });
    }
}

// --------------------------------------------------
// 5. MAIN FUNCTION
// --------------------------------------------------

async function main() {

    // Check required environment variables.
    const requiredVariables = [
        "FIREBASE_SERVICE_ACCOUNT",
        "RESEND_API_KEY",
        "RESEND_SENDER_EMAIL",
        "RESEND_SENDER_NAME",
    ];

    const missingVariables = requiredVariables.filter(
        (name) => !process.env[name]
    );

    if (missingVariables.length > 0) {
        throw new Error(
            `Missing environment variables: ${missingVariables.join(", ")}`
        );
    }

    console.log("--------------------------------");
    console.log("StudyMate Reminder Worker Started");
    console.log("--------------------------------");

    const now = Timestamp.now();

    // Find tasks whose reminder time has arrived.
    const snapshot = await db
        .collection("tasks")
        .where("reminderAt", "<=", now)
        .get();

    console.log(
        `Found ${snapshot.size} due reminder candidates.`
    );

    // Process tasks sequentially.
    for (const taskDoc of snapshot.docs) {
        await processTask(taskDoc);
    }

    console.log("--------------------------------");
    console.log("Reminder check completed.");
    console.log("--------------------------------");
}

// --------------------------------------------------
// 6. START WORKER
// --------------------------------------------------

main().catch((error) => {

    console.error(
        "Reminder worker failed:",
        error
    );

    process.exitCode = 1;
});
