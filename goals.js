
const goalForm = document.getElementById("goalForm");
const goalMessage = document.getElementById("goalMessage");
const goalsList = document.getElementById("goalsList");

const startDateInput = document.getElementById("start_date");
const endDateInput = document.getElementById("end_date");

const currency = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD"
});

function formatMoney(amount) {
    return currency.format(Number(amount) || 0);
}

// Return today's date in local YYYY-MM-DD format.
function getLocalDate() {
    const today = new Date();

    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

// Set default dates and keep the date fields consistent.
function setupGoalDateInputs() {
    if (!startDateInput || !endDateInput) {
        return;
    }

    const today = getLocalDate();

    startDateInput.value = today;
    startDateInput.max = endDateInput.value || "";

    endDateInput.min = startDateInput.value;

    startDateInput.addEventListener("change", () => {
        endDateInput.min = startDateInput.value;

        if (
            endDateInput.value &&
            endDateInput.value < startDateInput.value
        ) {
            endDateInput.value = "";
        }

        startDateInput.max = endDateInput.value || "";
    });

    endDateInput.addEventListener("change", () => {
        startDateInput.max = endDateInput.value || "";
    });
}

function createElement(tag, className, text) {
    const element = document.createElement(tag);

    if (className) {
        element.className = className;
    }

    if (text !== undefined) {
        element.textContent = text;
    }

    return element;
}

function formatDate(date) {
    if (!date) {
        return "Not set";
    }

    const value = String(date).slice(0, 10);
    const parts = value.split("-").map(Number);

    if (parts.length !== 3 || parts.some(Number.isNaN)) {
        return value;
    }

    const formatted = new Date(parts[0], parts[1] - 1, parts[2]);

    return formatted.toLocaleDateString("en-US");
}

function getGoalProgress(goal) {
    const target = Number(goal.target_amount) || 0;

    // The backend includes contributions in total_saved.
    // Fall back to current_amount for older goal records.
    const saved = Number(
        goal.total_saved ?? goal.current_amount
    ) || 0;

    const remaining = Math.max(0, target - saved);

    const percentage = target > 0
        ? Math.min(100, Math.max(0, (saved / target) * 100))
        : 0;

    return {
        target,
        saved,
        remaining,
        percentage
    };
}

// Calculate the monthly savings needed using remaining calendar months.
function getMonthlySavings(remaining, endDate) {
    if (remaining <= 0) {
        return {
            amount: 0,
            message: "This savings goal has been completed."
        };
    }

    if (!endDate) {
        return {
            amount: null,
            message: "Add an end date to calculate the monthly savings needed."
        };
    }

    const parts = String(endDate).slice(0, 10).split("-").map(Number);

    if (parts.length !== 3 || parts.some(Number.isNaN)) {
        return {
            amount: null,
            message: "The end date could not be calculated."
        };
    }

    const deadline = new Date(
        parts[0],
        parts[1] - 1,
        parts[2]
    );

    deadline.setHours(0, 0, 0, 0);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (deadline < today) {
        return {
            amount: null,
            message: "The end date has passed. Consider updating your goal."
        };
    }

    // Include the current month and the deadline month.
    const monthsRemaining = Math.max(
        1,
        (deadline.getFullYear() - today.getFullYear()) * 12 +
        (deadline.getMonth() - today.getMonth()) + 1
    );

    const monthlyAmount = remaining / monthsRemaining;

    return {
        amount: monthlyAmount,
        message: `Save approximately ${formatMoney(monthlyAmount)} per month to reach this goal on time.`
    };
}

function createGoalCard(goal) {
    const progress = getGoalProgress(goal);

    const monthlySavings = getMonthlySavings(
        progress.remaining,
        goal.end_date || goal.target_date
    );

    const item = createElement("div", "goal-item");

    // Identify the card so it can be reopened after refreshing goals.
    item.dataset.goalId = String(goal.goal_id);

    const name = createElement("h3", "", goal.goal_name);

    const details = createElement("div", "goal-details");

    details.append(
        createElement(
            "p",
            "",
            `Target amount: ${formatMoney(progress.target)}`
        ),
        createElement(
            "p",
            "",
            `Total saved: ${formatMoney(progress.saved)}`
        ),
        createElement(
            "p",
            "",
            `Remaining: ${formatMoney(progress.remaining)}`
        ),
        createElement(
            "p",
            "",
            `Starting amount: ${formatMoney(goal.starting_amount ?? goal.current_amount)}`
        ),
        createElement(
            "p",
            "",
            `Start date: ${formatDate(goal.start_date)}`
        ),
        createElement(
            "p",
            "",
            `End date: ${formatDate(goal.end_date || goal.target_date)}`
        )
    );

    const progressHeader = createElement("div", "goal-progress-header");

    const progressLabel = createElement("span", "", "Goal progress");

    const percentage = createElement(
        "strong",
        "",
        `${progress.percentage.toFixed(1)}%`
    );

    if (progress.remaining === 0) {
        percentage.classList.add("goal-completed");
    }

    progressHeader.append(progressLabel, percentage);

    const progressContainer = createElement(
        "div",
        "goal-progress-container"
    );

    const progressBar = createElement("div", "goal-progress-bar");

    progressBar.style.width = `${progress.percentage}%`;

    progressBar.setAttribute("role", "progressbar");
    progressBar.setAttribute(
        "aria-valuenow",
        progress.percentage.toFixed(1)
    );
    progressBar.setAttribute("aria-valuemin", "0");
    progressBar.setAttribute("aria-valuemax", "100");
    progressBar.setAttribute(
        "aria-label",
        `${goal.goal_name} progress`
    );

    progressContainer.appendChild(progressBar);

    const savingsInfo = createElement("div", "goal-savings-info");

    savingsInfo.append(
        createElement(
            "p",
            "",
            `Amount remaining: ${formatMoney(progress.remaining)}`
        ),
        createElement(
            "p",
            "",
            monthlySavings.amount === null
                ? monthlySavings.message
                : `Monthly savings needed: ${formatMoney(monthlySavings.amount)}`
        )
    );

    const insight = createElement("div", "goal-insight");
    const insightText = createElement("p");

    if (progress.remaining === 0) {
        insight.classList.add("success");
        insightText.textContent =
            `Congratulations! You reached your ${goal.goal_name} savings goal.`;
    } else if (monthlySavings.amount === null) {
        insight.classList.add("warning");
        insightText.textContent = monthlySavings.message;
    } else if (progress.percentage >= 75) {
        insight.classList.add("success");
        insightText.textContent =
            `You're close! You have completed ${progress.percentage.toFixed(1)}% of this goal.`;
    } else if (progress.percentage < 25) {
        insightText.textContent =
            `You're getting started. Keep saving toward your ${goal.goal_name} goal.`;
    } else {
        insightText.textContent =
            `You have completed ${progress.percentage.toFixed(1)}% of this goal. Keep going!`;
    }

    insight.appendChild(insightText);

    // Track Progress button.
    const trackButton = createElement(
        "button",
        "track-progress-button",
        "Track Progress"
    );

    trackButton.type = "button";

    const progressPanel = createElement(
        "div",
        "goal-contribution-panel"
    );

    progressPanel.hidden = true;

    const contributionTitle = createElement(
        "h4",
        "",
        "Add a Savings Contribution"
    );

    const contributionForm = createElement(
        "form",
        "contribution-form"
    );

    const amountLabel = createElement(
        "label",
        "",
        "Contribution Amount"
    );

    const amountInput = createElement("input");
    amountInput.type = "number";
    amountInput.name = "amount";
    amountInput.min = "0.01";
    amountInput.step = "0.01";
    amountInput.required = true;
    amountInput.placeholder = "Enter amount";

    amountLabel.appendChild(amountInput);

    const dateLabel = createElement(
        "label",
        "",
        "Contribution Date"
    );

    const dateInput = createElement("input");
    dateInput.type = "date";
    dateInput.name = "contribution_date";
    dateInput.required = true;
    dateInput.value = getLocalDate();

    if (goal.start_date) {
        dateInput.min = String(goal.start_date).slice(0, 10);
    }

    if (goal.end_date || goal.target_date) {
        dateInput.max = String(
            goal.end_date || goal.target_date
        ).slice(0, 10);
    }

    dateLabel.appendChild(dateInput);

    const addContributionButton = createElement(
        "button",
        "",
        "Save Contribution"
    );

    addContributionButton.type = "submit";

    const contributionMessage = createElement(
        "p",
        "contribution-message"
    );

    contributionForm.append(
        amountLabel,
        dateLabel,
        addContributionButton,
        contributionMessage
    );

    const historyTitle = createElement(
        "h4",
        "",
        "Contribution History"
    );

    const historyList = createElement(
        "div",
        "contribution-history"
    );

    progressPanel.append(
        contributionTitle,
        contributionForm,
        historyTitle,
        historyList
    );

    trackButton.addEventListener("click", async () => {
        progressPanel.hidden = !progressPanel.hidden;

        if (!progressPanel.hidden) {
            await loadContributionHistory(
                goal.goal_id,
                historyList,
                contributionMessage
            );
        }
    });

    contributionForm.addEventListener("submit", async event => {
        event.preventDefault();

        contributionMessage.textContent = "";
        contributionMessage.className = "contribution-message";

        const amount = Number(amountInput.value);
        const contributionDate = dateInput.value;

        if (!Number.isFinite(amount) || amount <= 0) {
            contributionMessage.textContent =
                "Enter a contribution amount greater than zero.";
            contributionMessage.classList.add("error");
            return;
        }

        if (!contributionDate) {
            contributionMessage.textContent =
                "Please select a contribution date.";
            contributionMessage.classList.add("error");
            return;
        }

        if (
            goal.start_date &&
            contributionDate < String(goal.start_date).slice(0, 10)
        ) {
            contributionMessage.textContent =
                "The contribution date cannot be before the start date.";
            contributionMessage.classList.add("error");
            return;
        }

        const endDate = goal.end_date || goal.target_date;

        if (
            endDate &&
            contributionDate > String(endDate).slice(0, 10)
        ) {
            contributionMessage.textContent =
                "The contribution date cannot be after the end date.";
            contributionMessage.classList.add("error");
            return;
        }

        addContributionButton.disabled = true;

        try {
            const response = await fetch(
                `/api/goals/${goal.goal_id}/contributions`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        amount,
                        contribution_date: contributionDate
                    })
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.message || "Could not save contribution."
                );
            }

            // Refresh the goals so the saved amount and progress update.
            await loadGoals();

            // Show the success message outside the refreshed goal card.
            goalMessage.textContent =
                "Contribution saved successfully!";

            goalMessage.className = "message success";

            // Reopen the updated goal's contribution panel.
            const updatedGoalCard = Array.from(
                goalsList.querySelectorAll(".goal-item")
            ).find(card =>
                card.dataset.goalId === String(goal.goal_id)
            );

            if (updatedGoalCard) {
                const updatedTrackButton = updatedGoalCard.querySelector(
                    ".track-progress-button"
                );

                if (updatedTrackButton) {
                    updatedTrackButton.click();
                }
            }

        } catch (error) {
            console.error("Save contribution error:", error);

            contributionMessage.textContent =
                error.message || "Could not save contribution.";

            contributionMessage.className =
                "contribution-message error";

        } finally {
            addContributionButton.disabled = false;
        }
    });

    item.append(
        name,
        details,
        progressHeader,
        progressContainer,
        savingsInfo,
        insight,
        trackButton,
        progressPanel
    );

    return item;
}

async function loadContributionHistory(
    goalId,
    historyList,
    messageElement
) {
    historyList.replaceChildren();

    try {
        const response = await fetch(
            `/api/goals/${goalId}/contributions`
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.message || "Could not load contribution history."
            );
        }

        const contributions = data.contributions || [];

        if (contributions.length === 0) {
            historyList.textContent =
                "No contributions have been recorded yet.";
            return;
        }

        const total = Number(data.total_contributions) ||
            contributions.reduce(
                (sum, contribution) =>
                    sum + (Number(contribution.amount) || 0),
                0
            );

        historyList.appendChild(
            createElement(
                "p",
                "contribution-total",
                `Total contributions: ${formatMoney(total)}`
            )
        );

        contributions.forEach(contribution => {
            const historyItem = createElement(
                "div",
                "contribution-history-item"
            );

            historyItem.append(
                createElement(
                    "span",
                    "",
                    formatDate(contribution.contribution_date)
                ),
                createElement(
                    "strong",
                    "",
                    formatMoney(contribution.amount)
                )
            );

            historyList.appendChild(historyItem);
        });

    } catch (error) {
        console.error("Load contribution history error:", error);

        messageElement.textContent =
            error.message || "Could not load contribution history.";

        messageElement.classList.add("error");
    }
}

function displayGoalSummary(goals) {
    const summary = createElement("div", "goals-summary-grid");

    const totalSaved = goals.reduce(
        (total, goal) => total + getGoalProgress(goal).saved,
        0
    );

    const totalRemaining = goals.reduce(
        (total, goal) => total + getGoalProgress(goal).remaining,
        0
    );

    const activeGoals = goals.filter(
        goal => getGoalProgress(goal).remaining > 0
    ).length;

    const cards = [
        {
            title: "Total Saved",
            value: formatMoney(totalSaved)
        },
        {
            title: "Total Remaining",
            value: formatMoney(totalRemaining)
        },
        {
            title: "Active Goals",
            value: String(activeGoals)
        }
    ];

    cards.forEach(card => {
        const summaryCard = createElement(
            "div",
            "goal-summary-card"
        );

        summaryCard.append(
            createElement("h3", "", card.title),
            createElement("strong", "", card.value)
        );

        summary.appendChild(summaryCard);
    });

    goalsList.appendChild(summary);
}

async function loadGoals() {
    try {
        const response = await fetch("/api/goals", {
            cache: "no-store"
        });

        const data = await response.json();

        if (!response.ok) {
            if (response.status === 401) {
                goalMessage.textContent =
                    "Please log in to view your savings goals.";

                goalsList.replaceChildren();
                return;
            }

            throw new Error(
                data.message || "Could not load savings goals."
            );
        }

        goalsList.replaceChildren();

        if (!data.goals || data.goals.length === 0) {
            goalsList.textContent = "No savings goals yet.";
            return;
        }

        displayGoalSummary(data.goals);

        data.goals.forEach(goal => {
            goalsList.appendChild(createGoalCard(goal));
        });

    } catch (error) {
        console.error("Load savings goals error:", error);

        goalMessage.textContent =
            "Could not load savings goals. Please try again.";

        goalMessage.className = "message error";
    }
}

// Create a new savings goal.
goalForm.addEventListener("submit", async event => {
    event.preventDefault();

    const formData = new FormData(goalForm);

    const goal = {
        goal_name: formData.get("goal_name")?.toString().trim(),
        target_amount: formData.get("target_amount"),
        current_amount: formData.get("current_amount"),
        start_date: formData.get("start_date"),
        end_date: formData.get("end_date")
    };

    goalMessage.textContent = "";
    goalMessage.className = "message";

    const targetAmount = Number(goal.target_amount);
    const startingAmount = Number(goal.current_amount);

    if (!goal.goal_name) {
        goalMessage.textContent = "Please enter a goal name.";
        goalMessage.className = "message error";
        return;
    }

    if (!Number.isFinite(targetAmount) || targetAmount <= 0) {
        goalMessage.textContent =
            "Please enter a target amount greater than zero.";
        goalMessage.className = "message error";
        return;
    }

    if (
        !Number.isFinite(startingAmount) ||
        startingAmount < 0
    ) {
        goalMessage.textContent =
            "Please enter a valid starting amount.";
        goalMessage.className = "message error";
        return;
    }

    if (!goal.start_date || !goal.end_date) {
        goalMessage.textContent =
            "Please select both a start date and an end date.";
        goalMessage.className = "message error";
        return;
    }

    if (goal.end_date < goal.start_date) {
        goalMessage.textContent =
            "The end date cannot be before the start date.";
        goalMessage.className = "message error";
        return;
    }

    try {
        const response = await fetch("/api/goals", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(goal)
        });

        const data = await response.json();

        if (!response.ok) {
            if (response.status === 401) {
                goalMessage.textContent =
                    "Please log in before saving a goal.";
                goalMessage.className = "message error";
                return;
            }

            throw new Error(
                data.message || "Could not save savings goal."
            );
        }

        goalMessage.textContent =
            "Savings goal saved successfully!";

        goalMessage.className = "message success";

        goalForm.reset();

        // Restore the default start date after resetting the form.
        if (startDateInput && endDateInput) {
            startDateInput.value = getLocalDate();
            endDateInput.value = "";

            endDateInput.min = startDateInput.value;
            startDateInput.max = "";
        }

        await loadGoals();

    } catch (error) {
        console.error("Save savings goal error:", error);

        goalMessage.textContent =
            error.message || "Could not save savings goal. Please try again.";

        goalMessage.className = "message error";
    }
});

// Initialize the page.
setupGoalDateInputs();
loadGoals();
