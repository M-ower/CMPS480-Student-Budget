const profileForm = document.getElementById("profileForm");
const profileMessage = document.getElementById("profileMessage");

const displayNameInput = document.getElementById("display_name");
const profileImageInput = document.getElementById("profile_image");
const bioInput = document.getElementById("bio");

const previewName = document.getElementById("previewName");
const previewBio = document.getElementById("previewBio");
const profileInitials = document.getElementById("profileInitials");
const profileAvatar = document.getElementById("profileAvatar");
// Financial Preferences
const priorityForm = document.getElementById("priorityForm");
const prioritySelect = document.getElementById("financialPriority");
const priorityMessage = document.getElementById("priorityMessage");
// Notification Preferences
const notificationForm = document.getElementById("notificationForm");
const spendingNotifications = document.getElementById("spendingNotifications");
const warningThreshold = document.getElementById("warningThreshold");
const notificationMessage = document.getElementById("notificationMessage");

// Saved notification preferences
let notificationsEnabled = true;
let savedWarningThreshold = 80;
let notificationPreferencesLoaded = false;

// Financial Insights
const insightIncome = document.getElementById("insightIncome");
const insightExpenses = document.getElementById("insightExpenses");
const insightBalance = document.getElementById("insightBalance");

const incomeBar = document.getElementById("incomeBar");
const expenseBar = document.getElementById("expenseBar");
const personalizedInsight = document.getElementById("personalizedInsight");
const insightMessage = document.getElementById("insightMessage");
const profileMonthSelector = document.getElementById("profileMonthSelector");

// Profile action notifications
const profileMessageTimers = {};

function showProfileMessage(element, text, type = "success") {

    clearTimeout(profileMessageTimers[element.id]);

    element.style.color = "";
    element.textContent = text;
    element.className = "message " + type;

    profileMessageTimers[element.id] = setTimeout(function() {
        element.textContent = "";
        element.className = "message";
    }, 10000);
}

// Format financial amounts
function formatMoney(amount) {
    return Number(amount).toLocaleString("en-US", {
        style: "currency",
        currency: "USD"
    });
}

// Set up January 2026 through December 2027
function setupProfileMonthSelector() {
    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();

    profileMonthSelector.innerHTML = "";

    for (let year = 2026; year <= 2027; year++) {
        for (let month = 0; month < 12; month++) {
            const date = new Date(year, month, 1);
            const option = document.createElement("option");

            option.value =
                `${year}-${String(month + 1).padStart(2, "0")}`;

            option.textContent = date.toLocaleString("en-US", {
                month: "long",
                year: "numeric"
            });

            profileMonthSelector.appendChild(option);
        }
    }

    const selectedMonth =
        `${currentYear}-${String(currentMonth + 1).padStart(2, "0")}`;

    profileMonthSelector.value =
    profileMonthSelector.querySelector(
        'option[value="' + selectedMonth + '"]'
    )
    ? selectedMonth
    : "2026-01";
}


// Floating spending notification
const spendingToast = document.getElementById("spendingToast");
const toastTitle = document.getElementById("toastTitle");
const toastMessage = document.getElementById("toastMessage");
const toastClose = document.getElementById("toastClose");

let toastTimer;

function hideSpendingToast() {
    spendingToast.hidden = true;
    clearTimeout(toastTimer);
}

toastClose.addEventListener("click", hideSpendingToast);

function showSpendingToast(income, expenses) {

    // Hide any previous notification
    hideSpendingToast();

    // Wait until saved preferences are loaded
    if (!notificationPreferencesLoaded) return;

    // Do not show notifications when there are no expenses
    if (expenses <= 0) return;

    spendingToast.classList.remove("warning", "caution");

    // Critical warning when expenses exceed income
    if (expenses > income) {

        spendingToast.classList.add("warning");
        toastTitle.textContent = "Spending Warning";

        toastMessage.textContent =
            `Your expenses exceed your income by ${formatMoney(expenses - income)} this month.`;

    } else {

        // Respect the user's notification preferences
        if (!notificationsEnabled || income <= 0) return;

        const percentage = (expenses / income) * 100;

        // Apply the selected warning threshold
        if (percentage < savedWarningThreshold) return;

        spendingToast.classList.add("caution");
        toastTitle.textContent = "Spending Caution";

        toastMessage.textContent =
            `You've used ${percentage.toFixed(1)}% of your monthly income, reaching or exceeding your selected warning threshold of ${savedWarningThreshold}%.`;
    }

    spendingToast.hidden = false;

    // Automatically hide after 10 seconds
    toastTimer = setTimeout(hideSpendingToast, 10000);
}


function updateProfilePreview() {
    const name = displayNameInput.value.trim();
    const bio = bioInput.value.trim();
    const color = profileImageInput.value;

    previewName.textContent = name || "Your Display Name";
    previewBio.textContent = bio || "Your bio will appear here.";

    profileInitials.textContent = name
        ? name.charAt(0).toUpperCase()
        : "?";

    // Update avatar color
    profileAvatar.style.backgroundColor = color || "#2563eb";
}

    // Update profile preview
    displayNameInput.addEventListener("input", updateProfilePreview);
    bioInput.addEventListener("input", updateProfilePreview);
    profileImageInput.addEventListener("change", updateProfilePreview);

// Load profile from MySQL through the backend
async function loadProfile() {
    try {
        const response = await fetch("/api/profile");

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        if (!response.ok) {
            throw new Error("Failed to load profile");
        }

        const profile = await response.json();

        document.getElementById("firstName").textContent =
            profile.first_name || "Not provided";

        document.getElementById("lastName").textContent =
            profile.last_name || "Not provided";

        document.getElementById("email").textContent =
            profile.email || "Not provided";

        displayNameInput.value = profile.display_name || "";
        
        // Load saved avatar color
        const allowedColors = [
            "#2563eb",
            "#16a34a",
            "#9333ea",
            "#ea580c",
            "#dc2626",
            "#334155"
        ];

profileImageInput.value =
    allowedColors.includes(profile.profile_image)
        ? profile.profile_image
        : "#2563eb";

        bioInput.value = profile.bio || "";

        // Load saved financial priority
        prioritySelect.value = profile.financial_priority || "balanced";


        updateProfilePreview();

    } catch (error) {
        console.error(error);
        profileMessage.textContent = "Unable to load profile.";
    }
}

// Load financial insights from the backend
async function loadFinancialInsights() {
    const selectedMonth = profileMonthSelector.value;

    personalizedInsight.textContent = "Loading financial insights...";
    insightMessage.textContent = "";

    try {
        const response = await fetch(
            `/api/transactions?month=${selectedMonth}`,
            { credentials: "same-origin" }
        );

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        if (!response.ok) {
            throw new Error("Failed to load monthly transactions");
        }

        const data = await response.json();
        const transactions = data.transactions;

        if (!Array.isArray(transactions)) {
            throw new Error("Invalid transaction data");
        }

        // Ignore an older response if the month changed
        if (selectedMonth !== profileMonthSelector.value) {
            return;
        }

        let income = 0;
        let expenses = 0;

        transactions.forEach(transaction => {
            const amount = Number(transaction.amount) || 0;

            if (transaction.type === "income") {
                income += amount;
            } else if (transaction.type === "expense") {
                expenses += amount;
            }
        });

        const balance = income - expenses;
        showSpendingToast(income, expenses);

        // Update financial summary
        insightIncome.textContent = formatMoney(income);
        insightExpenses.textContent = formatMoney(expenses);
        insightBalance.textContent = formatMoney(balance);

        insightBalance.style.color =
            balance >= 0 ? "#16a34a" : "#dc2626";

        // Update chart bars
        const maxAmount = Math.max(income, expenses);

        incomeBar.style.width = maxAmount > 0
            ? `${(income / maxAmount) * 100}%`
            : "0%";

        expenseBar.style.width = maxAmount > 0
            ? `${(expenses / maxAmount) * 100}%`
            : "0%";

        // Personalized insight based on financial preference
        const priority = prioritySelect.value;

        if (income === 0 && expenses === 0) {
            personalizedInsight.textContent =
                "No transactions recorded for this month.";

        } else if (priority === "save_more") {
            personalizedInsight.textContent =
                `Your goal is to save more money. Your monthly balance is $${balance.toFixed(2)}. Consider setting aside some money for savings.`;

        } else if (priority === "reduce_spending") {
            if (income > 0) {
                const percentage = (expenses / income) * 100;

                personalizedInsight.textContent =
                    `Your goal is to reduce spending. You've spent ${percentage.toFixed(1)}% of your monthly income.`;
            } else {
                personalizedInsight.textContent =
                    "You have recorded expenses but no income this month. Review your spending.";
            }

        } else {
            personalizedInsight.textContent =
                balance >= 0
                    ? `You're maintaining a positive monthly balance of $${balance.toFixed(2)}.`
                    : `Your monthly expenses exceed your income by $${Math.abs(balance).toFixed(2)}.`;
        }

    } catch (error) {
        if (selectedMonth !== profileMonthSelector.value) {
            return;
        }

        console.error("Financial insights error:", error);

        personalizedInsight.textContent =
            "Unable to load financial insights.";

        insightMessage.textContent =
            "Unable to load financial data.";
    }
}



// Save changes to MySQL through the backend
profileForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    clearTimeout(profileMessageTimers[profileMessage.id]);
    profileMessage.className = "message";
    profileMessage.textContent = "Saving...";

    try {
        const response = await fetch("/api/profile", {
            method: "PUT",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                display_name: displayNameInput.value.trim(),
                profile_image: profileImageInput.value.trim(),
                bio: bioInput.value.trim()
            })
        });

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        if (!response.ok) {
            throw new Error("Failed to save profile");
        }

        showProfileMessage(profileMessage, "Profile saved successfully!");
        updateProfilePreview();

    } catch (error) {
        console.error(error);
        showProfileMessage(profileMessage, "Unable to save profile.", "error");
    }
});
// Save financial preference to MySQL
priorityForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    clearTimeout(profileMessageTimers[priorityMessage.id]);
    priorityMessage.className = "message";
    priorityMessage.textContent = "Saving...";
    
    try {
        const response = await fetch("/api/profile/priority", {
            method: "PUT",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                financial_priority: prioritySelect.value
            })
        });

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        const data = await response.json();

        if (!response.ok || !data.success) {
            throw new Error(data.message || "Failed to save preference");
        }

        showProfileMessage(priorityMessage, "Financial preference saved successfully!");

        // Refresh insight after changing financial priority
        await loadFinancialInsights();

    } catch (error) {
        console.error(error);
        showProfileMessage(priorityMessage, "Unable to save financial preference.", "error");
    }
});
// Load saved notification preferences
async function loadNotificationPreferences() {
    try {
        const response = await fetch("/api/profile/notifications");

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        const data = await response.json();

        if (!response.ok || !data.success) {
            throw new Error("Failed to load notification preferences");
        }

        // Store saved preferences
        notificationsEnabled = data.spending_notifications;
        savedWarningThreshold = Number(data.warning_threshold);

        // Update dropdown values
        spendingNotifications.value =
            notificationsEnabled ? "1" : "0";

        warningThreshold.value =
            String(savedWarningThreshold);

        notificationPreferencesLoaded = true;

    } catch (error) {
        console.error(error);

        notificationMessage.textContent =
            "Unable to load notification preferences.";

        notificationMessage.style.color = "red";
    }
}
// Save notification preferences to MySQL
notificationForm.addEventListener("submit", async function(event) {
    event.preventDefault();

    clearTimeout(profileMessageTimers[notificationMessage.id]);
    notificationMessage.className = "message";
    notificationMessage.textContent = "Saving...";
    notificationMessage.style.color = "";

    const saveButton =
        notificationForm.querySelector('button[type="submit"]');

    saveButton.disabled = true;

    try {
        const response = await fetch("/api/profile/notifications", {
            method: "PUT",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                spending_notifications:
                    spendingNotifications.value === "1",

                warning_threshold:
                    Number(warningThreshold.value)
            })
        });

        if (response.status === 401) {
            window.location.href = "login.html";
            return;
        }

        const data = await response.json();

        if (!response.ok || !data.success) {
            throw new Error(data.message || "Failed to save preferences");
        }

        // Update saved notification preferences
        notificationsEnabled = data.spending_notifications;
        savedWarningThreshold = Number(data.warning_threshold);
        notificationPreferencesLoaded = true;

        showProfileMessage(notificationMessage, "Notification preferences saved successfully!");

        notificationMessage.style.color = "green";

        // Refresh notifications using the new preferences
        hideSpendingToast();
        await loadFinancialInsights();

    } catch (error) {
        console.error(error);

        showProfileMessage(notificationMessage, "Unable to save notification preferences.", "error");

    } finally {
        saveButton.disabled = false;
    }
});

    // Load profile first, then financial insights
    async function initializeProfile() {
        setupProfileMonthSelector();
        await loadProfile();
         await loadNotificationPreferences();
        await loadFinancialInsights();

}

// Logout button
const logoutButton = document.getElementById("logoutButton");

logoutButton.addEventListener("click", async () => {
    try {
        const response = await fetch("/api/logout", {
            method: "POST"
        });

        if (!response.ok) {
            throw new Error("Logout failed");
        }

        window.location.href = "login.html";

    } catch (error) {
        console.error("Logout error:", error);
        alert("Unable to log out. Please try again.");
    }
});

    profileMonthSelector.addEventListener("change", () => {
    hideSpendingToast();
    loadFinancialInsights();
});

initializeProfile();