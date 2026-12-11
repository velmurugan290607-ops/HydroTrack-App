
// ========================================
// HYDROTRACK - SMART WATER REMINDER
// ========================================

let waterCount = 0;
let reminderTimer = null;
let swRegistration = null;
let audioContext = null;

const waterCountElement = document.getElementById("waterCount");
const waterGoalElement = document.getElementById("waterGoal");
const progressText = document.getElementById("progressText");

const addWaterBtn = document.getElementById("addWaterBtn");
const saveSettingsBtn = document.getElementById("saveSettingsBtn");
const enableNotificationBtn = document.getElementById("enableNotificationBtn");

const startTimeInput = document.getElementById("startTime");
const endTimeInput = document.getElementById("endTime");
const intervalInput = document.getElementById("interval");
const goalInput = document.getElementById("goal");

const notificationStatus = document.getElementById("notificationStatus");
const nextReminder = document.getElementById("nextReminder");

// ========================================
// SERVICE WORKER
// ========================================

async function getServiceWorker() {
    if (!("serviceWorker" in navigator)) {
        throw new Error("Service Workers are not supported.");
    }

    swRegistration = await navigator.serviceWorker.ready;
    return swRegistration;
}

// ========================================
// 10 SECOND ALERT SOUND
// ========================================

function unlockAudio() {
    const AudioContextClass =
        window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) return;

    if (!audioContext) {
        audioContext = new AudioContextClass();
    }

    if (audioContext.state === "suspended") {
        audioContext.resume();
    }
}

function playAlertSound() {
    if (!audioContext || audioContext.state !== "running") {
        return;
    }

    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();

    oscillator.type = "sine";
    oscillator.frequency.value = 880;

    oscillator.connect(gain);
    gain.connect(audioContext.destination);

    const now = audioContext.currentTime;

    gain.gain.setValueAtTime(0, now);

    // Short beeps repeated for 10 seconds
    for (let i = 0; i < 10; i++) {
        const start = now + i;

        gain.gain.setValueAtTime(0.08, start);
        gain.gain.setValueAtTime(0, start + 0.2);
    }

    oscillator.start(now);
    oscillator.stop(now + 10);
}

// ========================================
// SEND NOTIFICATION
// ========================================

async function sendWaterNotification(isTest = false) {
    if (Notification.permission !== "granted") {
        return;
    }

    try {
        const registration = await getServiceWorker();

        await registration.showNotification(
            isTest
                ? "💧 HydroTrack Test Alert"
                : "💧 HydroTrack Water Reminder",
            {
                body: isTest
                    ? "Your HydroTrack notifications are working!"
                    : "Time to drink water! Stay hydrated.",
                icon: "./icon.png",
                badge: "./icon.png",
                tag: isTest
                    ? "hydrotrack-test"
                    : "hydrotrack-water-reminder",
                renotify: isTest,
                vibrate: [300, 200, 300],
                requireInteraction: true,
                timestamp: Date.now()
            }
        );

        // Sound plays only while the website is active.
        if (document.visibilityState === "visible") {
            playAlertSound();
        }

    } catch (error) {
        console.error("Notification error:", error);
        notificationStatus.textContent =
            "Could not send notification. Check browser permissions.";
    }
}

// ========================================
// LOAD SETTINGS
// ========================================

function loadSettings() {
    const saved = JSON.parse(
        localStorage.getItem("hydroSettings") || "{}"
    );

    if (saved.startTime) startTimeInput.value = saved.startTime;
    if (saved.endTime) endTimeInput.value = saved.endTime;
    if (saved.interval) intervalInput.value = saved.interval;
    if (saved.goal) goalInput.value = saved.goal;

    const today = new Date().toDateString();
    const savedDate = localStorage.getItem("waterDate");

    if (savedDate === today) {
        waterCount = Number(localStorage.getItem("waterCount")) || 0;
    } else {
        waterCount = 0;
        localStorage.setItem("waterDate", today);
        localStorage.setItem("waterCount", "0");
    }

    updateWaterDisplay();

    if ("Notification" in window &&
        Notification.permission === "granted") {

        notificationStatus.textContent =
            "Notifications enabled.";

        scheduleReminders();
    } else {
        notificationStatus.textContent =
            "Please enable notifications.";
    }
}

// ========================================
// WATER DISPLAY
// ========================================

function updateWaterDisplay() {
    const goal = Number(goalInput.value);

    waterCountElement.textContent = waterCount;
    waterGoalElement.textContent = goal;

    progressText.textContent = waterCount >= goal
        ? "Daily goal completed! Great job!"
        : `${goal - waterCount} glasses remaining today.`;
}

// ========================================
// ADD WATER
// ========================================

addWaterBtn.addEventListener("click", function () {
    waterCount++;

    localStorage.setItem("waterCount", waterCount);
    updateWaterDisplay();
});

// ========================================
// SAVE SETTINGS
// ========================================

saveSettingsBtn.addEventListener("click", function () {
    const start = startTimeInput.value;
    const end = endTimeInput.value;
    const interval = Number(intervalInput.value);
    const goal = Number(goalInput.value);

    if (
        !Number.isInteger(interval) ||
        interval < 1 ||
        interval > 60
    ) {
        alert("Reminder interval must be between 1 and 60 minutes.");
        return;
    }

    if (!start || !end || start >= end) {
        alert("Please enter valid start and end times.");
        return;
    }

    if (!Number.isInteger(goal) || goal < 1 || goal > 30) {
        alert("Daily goal must be between 1 and 30 glasses.");
        return;
    }

    const settings = {
        startTime: start,
        endTime: end,
        interval: interval,
        goal: goal
    };

    localStorage.setItem("hydroSettings", JSON.stringify(settings));

    // Reset timer when settings change.
    localStorage.removeItem("lastReminderTime");

    updateWaterDisplay();
    scheduleReminders();

    alert(`Settings saved! Reminder every ${interval} minutes.`);
});

// ========================================
// ENABLE AND TEST NOTIFICATIONS
// ========================================

enableNotificationBtn.addEventListener("click", async function () {
    if (!("Notification" in window)) {
        notificationStatus.textContent =
            "Your browser does not support notifications.";
        return;
    }

    try {
        // Unlock audio through a user interaction.
        unlockAudio();

        const permission = await Notification.requestPermission();

        if (permission !== "granted") {
            notificationStatus.textContent =
                "Notifications blocked. Allow them in browser settings.";
            return;
        }

        await getServiceWorker();

        notificationStatus.textContent =
            "Notifications enabled successfully!";

        // Play a 10-second test sound and show test notification.
        await sendWaterNotification(true);

        scheduleReminders();

    } catch (error) {
        console.error(error);
        notificationStatus.textContent =
            "Notification setup failed. Check HTTPS and permissions.";
    }
});

// ========================================
// CHECK REMINDER TIME
// ========================================

function isWithinReminderTime() {
    const now = new Date();

    const current = now.getHours() * 60 + now.getMinutes();

    const [startHour, startMinute] =
        startTimeInput.value.split(":").map(Number);

    const [endHour, endMinute] =
        endTimeInput.value.split(":").map(Number);

    const start = startHour * 60 + startMinute;
    const end = endHour * 60 + endMinute;

    return current >= start && current < end;
}

// ========================================
// SCHEDULE REMINDERS
// ========================================

function scheduleReminders() {
    clearInterval(reminderTimer);

    const intervalMinutes = Number(intervalInput.value);

    if (
        !Number.isInteger(intervalMinutes) ||
        intervalMinutes < 1 ||
        intervalMinutes > 60
    ) {
        nextReminder.textContent = "Invalid reminder interval.";
        return;
    }

    if (
        !("Notification" in window) ||
        Notification.permission !== "granted"
    ) {
        nextReminder.textContent = "Enable notifications first.";
        return;
    }

    const intervalMilliseconds = intervalMinutes * 60 * 1000;

    function checkReminder() {
        if (!isWithinReminderTime()) {
            nextReminder.textContent = "Outside reminder hours.";
            return;
        }

        const now = Date.now();

        const lastReminder = Number(
            localStorage.getItem("lastReminderTime")
        ) || now;

        const nextTime = lastReminder + intervalMilliseconds;

        if (now >= nextTime) {
            localStorage.setItem("lastReminderTime", now.toString());
            sendWaterNotification(false);
        }

        const remaining = Math.max(0, nextTime - now);

        nextReminder.textContent =
            `Next reminder: ${new Date(nextTime).toLocaleTimeString()}`;
    }

    checkReminder();

    reminderTimer = setInterval(checkReminder, 5000);
}

// ========================================
// APPLICATION START
// ========================================

loadSettings();

// Recheck when the user returns to the website.
document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") {
        scheduleReminders();
    }
});
