
const path = require("path");
const fs = require("fs");

// --------------------------------------------------
// LOAD ENVIRONMENT VARIABLES
// --------------------------------------------------

require("dotenv").config({
    path: path.join(__dirname, "..", ".env"),
    override: true,
});

const {
    initializeApp,
    cert,
    getApps,
} = require("firebase-admin/app");

const {
    getFirestore,
    Timestamp,
} = require("firebase-admin/firestore");

const { getAuth } = require("firebase-admin/auth");

const PROCESSING_LEASE_MS = 10 * 60 * 1000;
const MAX_EMAIL_RETRIES = 3;

// --------------------------------------------------
// FIREBASE INITIALIZATION
// --------------------------------------------------

function initializeFirebase() {
    if (getApps().length > 0) {
        return {
            db: getFirestore(),
            auth: getAuth(),
        };
    }

    let serviceAccount;

    if (process.env.FIREBASE_SERVICE_ACCOUNT) {
        serviceAccount = JSON.parse(
            process.env.FIREBASE_SERVICE_ACCOUNT
        );
    } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
        const keyPath = path.resolve(
            __dirname,
            "..",
            process.env.GOOGLE_APPLICATION_CREDENTIALS
        );

        if (!fs.existsSync(keyPath)) {
            throw new Error(
                `Firebase service account file not found: ${keyPath}`
            );
        }

        serviceAccount = JSON.parse(
            fs.readFileSync(keyPath, "utf8")
        );
    } else {
        throw new Error(
            "Firebase credentials missing. Configure FIREBASE_SERVICE_ACCOUNT or GOOGLE_APPLICATION_CREDENTIALS."
        );
    }

    initializeApp({
        credential: cert(serviceAccount),
        projectId: serviceAccount.project_id,
    });

    console.log("Firebase Admin initialized successfully.");

    return {
        db: getFirestore(),
        auth: getAuth(),
    };
}

// --------------------------------------------------
// HELPERS
// --------------------------------------------------

function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
    })[character]);
}

function normalizeEmail(email) {
    return String(email || "").trim().toLowerCase();
}

function getTaskDate(task, field) {
    if (field === "startDate") {
        return task.startDate || task.dueDate || "Not specified";
    }

    return task.endDate || task.dueDate || "Not specified";
}

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// --------------------------------------------------
// SEND EMAIL USING SENDLIBERTY
// --------------------------------------------------

async function sendEmail({
    to,
    title,
    subject,
    startDate,
    endDate,
    startTime,
    endTime,
    priority,
    emailType,
}) {
    const apiKey = process.env.SL_API_KEY;
    const sender = process.env.SL_FROM;

    if (!apiKey || !sender) {
        throw new Error(
            "Missing environment variables: SL_API_KEY or SL_FROM"
        );
    }

    if (!to) {
        throw new Error("Email recipient is missing.");
    }

    const isConfirmation = emailType === "confirmation";

    const safeTitle = escapeHtml(title);
    const safeSubject = escapeHtml(subject || "General");
    const safeStartDate = escapeHtml(startDate);
    const safeEndDate = escapeHtml(endDate);
    const safeStartTime = escapeHtml(startTime || "Not specified");
    const safeEndTime = escapeHtml(endTime || "Not specified");
    const safePriority = escapeHtml(priority || "Medium");

    const heading = isConfirmation
        ? "Task Created Successfully!"
        : "Task Deadline Reminder";

    const message = isConfirmation
        ? "Your task has been successfully added to your StudyMate planner."
        : "This is a reminder that your task is approaching its scheduled deadline.";

    const closing = isConfirmation
        ? "Stay organised and keep making progress!"
        : "Please complete your task before its scheduled deadline.";

    const emailSubject = isConfirmation
        ? "StudyMate - Task Created Successfully"
        : "StudyMate - Task Deadline Reminder";

    const html = `
        <!DOCTYPE html>
        <html>
        <body style="
            font-family: Arial, sans-serif;
            background: #f8fafc;
            padding: 25px;
        ">
            <div style="
                max-width: 600px;
                margin: auto;
                padding: 25px;
                background: #ffffff;
                border-radius: 12px;
            ">
                <h2 style="color: #08847c;">
                    StudyMate
                </h2>

                <h3>${heading}</h3>

                <p>Hello,</p>

                <p>${message}</p>

                <div style="
                    background: #f1f5f9;
                    padding: 18px;
                    border-radius: 8px;
                    margin: 20px 0;
                ">
                    <h3>${safeTitle}</h3>

                    <p><strong>Subject:</strong> ${safeSubject}</p>
                    <p><strong>Start Date:</strong> ${safeStartDate}</p>
                    <p><strong>Start Time:</strong> ${safeStartTime}</p>
                    <p><strong>End Date:</strong> ${safeEndDate}</p>
                    <p><strong>End Time:</strong> ${safeEndTime}</p>
                    <p><strong>Priority:</strong> ${safePriority}</p>
                </div>

                <p>${closing}</p>

                <p>
                    Best regards,<br/>
                    <strong>StudyMate Team</strong>
                </p>
            </div>
        </body>
        </html>
    `;

    const plainText = `
StudyMate

${heading}

Hello,

${message}

Task: ${title}
Subject: ${subject || "General"}
Start Date: ${startDate}
Start Time: ${startTime || "Not specified"}
End Date: ${endDate}
End Time: ${endTime || "Not specified"}
Priority: ${priority || "Medium"}

${closing}

Best regards,
StudyMate Team
    `.trim();

    for (let attempt = 1; attempt <= MAX_EMAIL_RETRIES; attempt++) {
        const response = await fetch(
            "https://sendliberty.com/api/send",
            {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${apiKey}`,
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    from: sender,
                    to,
                    subject: emailSubject,
                    html,
                    text: plainText,
                }),
            }
        );

        const responseText = await response.text();

        let result;

        try {
            result = responseText
                ? JSON.parse(responseText)
                : {};
        } catch {
            result = { message: responseText };
        }

        if (response.ok) {
            console.log(
                `${emailType} email accepted by SendLiberty for ${to}.`
            );

            return result;
        }

        if (response.status === 429 && attempt < MAX_EMAIL_RETRIES) {
            const retryAfter = Number(
                response.headers.get("Retry-After")
            );

            const waitMs = Number.isFinite(retryAfter) && retryAfter > 0
                ? retryAfter * 1000
                : 2000 * attempt;

            console.log(
                `SendLiberty rate limit reached. Retrying in ${waitMs} ms.`
            );

            await sleep(waitMs);
            continue;
        }

        throw new Error(
            `SendLiberty error (${response.status}): ${result.message || responseText}`
        );
    }

    throw new Error(
        `SendLiberty email failed after ${MAX_EMAIL_RETRIES} attempts.`
    );
}

// --------------------------------------------------
// CLAIM NOTIFICATION TRANSACTIONALLY
// WITH DIAGNOSTIC LOGGING
// --------------------------------------------------

async function claimNotification(taskRef, db, emailType) {
    const processingField = emailType === "confirmation"
        ? "creationEmailProcessingAt"
        : "reminderProcessingAt";

    const statusField = emailType === "confirmation"
        ? "creationEmailStatus"
        : "reminderStatus";

    const now = Timestamp.now();

    return db.runTransaction(async transaction => {
        const snapshot = await transaction.get(taskRef);

        if (!snapshot.exists) {
            console.log(
                `Claim rejected [${taskRef.id}]: Task does not exist.`
            );
            return false;
        }

        const task = snapshot.data();

        if (emailType === "reminder" && task.completed === true) {
            console.log(
                `Claim rejected [${taskRef.id}]: Task is completed.`
            );
            return false;
        }

        if (emailType === "reminder" && task.reminderSent === true) {
            console.log(
                `Claim rejected [${taskRef.id}]: reminderSent is already true. Status: ${task.reminderStatus || "not specified"}.`
            );
            return false;
        }

        if (
            emailType === "confirmation" &&
            !["pending", "failed"].includes(task.creationEmailStatus)
        ) {
            console.log(
                `Claim rejected [${taskRef.id}]: Confirmation status is "${task.creationEmailStatus || "missing"}".`
            );
            return false;
        }

        if (emailType === "reminder") {
            if (!task.reminderAt) {
                console.log(
                    `Claim rejected [${taskRef.id}]: reminderAt is missing.`
                );
                return false;
            }

            if (typeof task.reminderAt.toDate !== "function") {
                console.log(
                    `Claim rejected [${taskRef.id}]: reminderAt is not a Firestore Timestamp.`
                );
                return false;
            }

            const reminderDate = task.reminderAt.toDate();

            if (reminderDate.getTime() > Date.now()) {
                console.log(
                    `Claim rejected [${taskRef.id}]: Reminder time is in the future. Scheduled: ${reminderDate.toISOString()}`
                );
                return false;
            }
        }

        const processingAt = task[processingField];

        if (processingAt) {
            if (typeof processingAt.toDate !== "function") {
                console.log(
                    `Claim rejected [${taskRef.id}]: Invalid processing lock value.`
                );
                return false;
            }

            const processingAge =
                Date.now() - processingAt.toDate().getTime();

            if (processingAge < PROCESSING_LEASE_MS) {
                const remainingSeconds = Math.ceil(
                    (PROCESSING_LEASE_MS - processingAge) / 1000
                );

                console.log(
                    `Claim rejected [${taskRef.id}]: Processing lock is active. Approximately ${remainingSeconds} seconds remaining.`
                );

                return false;
            }
        }

        transaction.update(taskRef, {
            [processingField]: now,
            [statusField]: "processing",
        });

        console.log(
            `Claim successful [${taskRef.id}]: ${emailType} notification can proceed.`
        );

        return true;
    });
}

// --------------------------------------------------
// PROCESS EMAIL RECIPIENTS
// --------------------------------------------------

async function deliverToRecipients(
    taskRef,
    task,
    auth,
    emailType
) {
    const isConfirmation = emailType === "confirmation";

    const ownerFlag = isConfirmation
        ? "creationOwnerEmailSent"
        : "reminderOwnerEmailSent";

    const recipientFlag = isConfirmation
        ? "creationRecipientEmailSent"
        : "reminderRecipientEmailSent";

    const statusField = isConfirmation
        ? "creationEmailStatus"
        : "reminderStatus";

    const processingField = isConfirmation
        ? "creationEmailProcessingAt"
        : "reminderProcessingAt";

    const errorField = isConfirmation
        ? "creationEmailError"
        : "reminderError";

    if (!task.title) {
        throw new Error("Task title is missing.");
    }

    // --------------------------------------------------
    // GET OWNER EMAIL FROM FIREBASE AUTH
    // --------------------------------------------------

    let ownerEmail = "";

    if (task.userId) {
        try {
            const owner = await auth.getUser(task.userId);
            ownerEmail = normalizeEmail(owner.email);
        } catch (error) {
            if (error.code === "auth/user-not-found") {
                console.warn(
                    `Owner account not found for task ${taskRef.id}.`
                );
            } else {
                throw error;
            }
        }
    }

    const recipientEmail = normalizeEmail(task.emailTo);

    if (!ownerEmail && !recipientEmail) {
        throw new Error(
            "No valid owner or reminder recipient email found."
        );
    }

    const latestSnapshot = await taskRef.get();

    if (!latestSnapshot.exists) {
        throw new Error("Task no longer exists.");
    }

    const latestTask = latestSnapshot.data();

    if (
        !isConfirmation &&
        (
            latestTask.completed === true ||
            latestTask.reminderSent === true
        )
    ) {
        await taskRef.update({
            [processingField]: null,
            [statusField]: "skipped",
        });

        console.log(
            `Reminder delivery skipped [${taskRef.id}]: Task is completed or reminder is already sent.`
        );

        return;
    }

    const currentOwnerSent = !!latestTask[ownerFlag];
    const currentRecipientSent = !!latestTask[recipientFlag];

    const commonEmailData = {
        title: latestTask.title,
        subject: latestTask.subject,
        startDate: getTaskDate(latestTask, "startDate"),
        endDate: getTaskDate(latestTask, "endDate"),
        startTime: latestTask.startTime,
        endTime: latestTask.endTime,
        priority: latestTask.priority,
        emailType,
    };

    // --------------------------------------------------
    // SAME EMAIL ADDRESS: SEND ONLY ONCE
    // --------------------------------------------------

    if (
        ownerEmail &&
        recipientEmail &&
        ownerEmail === recipientEmail
    ) {
        if (!currentOwnerSent || !currentRecipientSent) {
            await sendEmail({
                ...commonEmailData,
                to: ownerEmail,
            });

            await taskRef.update({
                [ownerFlag]: true,
                [recipientFlag]: true,
            });
        }
    } else {
        // SEND TO OWNER

        if (ownerEmail && !currentOwnerSent) {
            await sendEmail({
                ...commonEmailData,
                to: ownerEmail,
            });

            await taskRef.update({
                [ownerFlag]: true,
            });
        }

        // SEND TO RECIPIENT

        if (recipientEmail && !currentRecipientSent) {
            await sendEmail({
                ...commonEmailData,
                to: recipientEmail,
            });

            await taskRef.update({
                [recipientFlag]: true,
            });
        }
    }

    // --------------------------------------------------
    // FINAL DELIVERY STATUS
    // --------------------------------------------------

    const finalSnapshot = await taskRef.get();
    const finalTask = finalSnapshot.data() || {};

    await taskRef.update({
        [ownerFlag]: ownerEmail
            ? !!finalTask[ownerFlag]
            : true,

        [recipientFlag]: recipientEmail
            ? !!finalTask[recipientFlag]
            : true,

        [statusField]: "sent",
        [processingField]: null,
        [errorField]: null,

        ...(isConfirmation
            ? {
                creationEmailSentAt: Timestamp.now(),
            }
            : {
                reminderSent: true,
                reminderSentAt: Timestamp.now(),
            }),
    });

    console.log(
        `${emailType} notification completed for task: ${latestTask.title}`
    );
}

// --------------------------------------------------
// PROCESS A NOTIFICATION
// --------------------------------------------------

async function processNotification(
    taskDoc,
    db,
    auth,
    emailType
) {
    const taskRef = taskDoc.ref;

    const claimed = await claimNotification(
        taskRef,
        db,
        emailType
    );

    if (!claimed) {
        console.log(
            `Skipping ${emailType}: ${taskDoc.id} (see claim rejection reason above).`
        );

        return;
    }

    try {
        const snapshot = await taskRef.get();

        if (!snapshot.exists) {
            console.log(
                `Task ${taskDoc.id} disappeared after notification claim.`
            );
            return;
        }

        await deliverToRecipients(
            taskRef,
            snapshot.data(),
            auth,
            emailType
        );
    } catch (error) {
        console.error(
            `Failed ${emailType} for ${taskDoc.id}:`,
            error.message
        );

        const statusField = emailType === "confirmation"
            ? "creationEmailStatus"
            : "reminderStatus";

        const processingField = emailType === "confirmation"
            ? "creationEmailProcessingAt"
            : "reminderProcessingAt";

        const errorField = emailType === "confirmation"
            ? "creationEmailError"
            : "reminderError";

        await taskRef.update({
            [statusField]: "failed",
            [processingField]: null,
            [errorField]: error.message,
        }).catch(updateError => {
            console.error(
                "Could not update failure status:",
                updateError.message
            );
        });
    }
}

// --------------------------------------------------
// BACKWARD-COMPATIBLE REMINDER FUNCTION
// --------------------------------------------------

async function processTask(taskDoc, db, auth) {
    return processNotification(
        taskDoc,
        db,
        auth,
        "reminder"
    );
}

// --------------------------------------------------
// MAIN WORKER
// --------------------------------------------------

async function main() {
    console.log("--------------------------------");
    console.log("StudyMate Email Worker Started");
    console.log("--------------------------------");

    const requiredVariables = [
        "SL_API_KEY",
        "SL_FROM",
    ];

    const missingVariables = requiredVariables.filter(
        variable => !process.env[variable]
    );

    if (missingVariables.length) {
        throw new Error(
            `Missing environment variables: ${missingVariables.join(", ")}`
        );
    }

    console.log("SendLiberty configuration loaded.");

    const { db, auth } = initializeFirebase();

    // --------------------------------------------------
    // 1. TASK CREATION CONFIRMATIONS
    // --------------------------------------------------

    const confirmationSnapshot = await db
        .collection("tasks")
        .where(
            "creationEmailStatus",
            "in",
            ["pending", "failed"]
        )
        .limit(100)
        .get();

    console.log(
        `Found ${confirmationSnapshot.size} task confirmation candidates.`
    );

    for (const taskDoc of confirmationSnapshot.docs) {
        await processNotification(
            taskDoc,
            db,
            auth,
            "confirmation"
        );
    }

    // --------------------------------------------------
    // 2. DEADLINE REMINDERS
    // --------------------------------------------------

    const reminderSnapshot = await db
        .collection("tasks")
        .where(
            "reminderAt",
            "<=",
            Timestamp.now()
        )
        .limit(100)
        .get();

    console.log(
        `Found ${reminderSnapshot.size} deadline reminder candidates.`
    );

    for (const taskDoc of reminderSnapshot.docs) {
        await processNotification(
            taskDoc,
            db,
            auth,
            "reminder"
        );
    }

    console.log("--------------------------------");
    console.log("StudyMate email check completed.");
    console.log("--------------------------------");
}

// --------------------------------------------------
// EXPORTS
// --------------------------------------------------

module.exports = {
    main,
    sendEmail,
    processTask,
    processNotification,
    initializeFirebase,
};

// --------------------------------------------------
// RUN WORKER
// --------------------------------------------------

if (require.main === module) {
    main().catch(error => {
        console.error(
            "StudyMate worker failed:",
            error
        );

        process.exitCode = 1;
    });
}
