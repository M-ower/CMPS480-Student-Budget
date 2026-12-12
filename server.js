
require("dotenv").config({
    path: require("path").join(
        require("os").homedir(),
        ".studentbudget-db.env"
    )
});

const express = require("express");
const db = require("./db");
const bcrypt = require("bcryptjs");
const session = require("express-session");

const app = express();
const PORT = process.env.PORT || 3000;

// Allow Express to read JSON data
app.use(express.json());

// Login sessions
app.use(session({
    name: "studentbudget.sid",
    secret: process.env.SESSION_SECRET || "studentbudget-local-dev-secret-2026",
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: "lax",
        secure: false,
        maxAge: 1000 * 60 * 60 * 2
    }
}));

// Protect all pages that require authentication
app.get([
    "/",
    "/index.html",
    "/budget.html",
    "/goals.html",
    "/analytics.html",
    "/profile.html"
], (req, res, next) => {

    res.setHeader("Cache-Control", "no-store");

    // Redirect users who are not logged in
    if (!req.session.userId) {
        return res.redirect("/login.html");
    }

    next();
});

// Allow only necessary frontend files
const allowedFiles = [
    "index.html",
    "login.html",
    "register.html",
    "budget.html",
    "analytics.html",
    "goals.html",
    "profile.html",
    "style.css",
    "app.js",
    "financial-planner.js",
    "profile.js",
    "goals.js"
];

app.use((req, res, next) => {
    const file = req.path === "/"
        ? "index.html"
        : req.path.substring(1);

    if (allowedFiles.includes(file)) {
        return res.sendFile(file, {
            root: __dirname
        });
    }

    next();
});

// Temporary database connection test
app.get("/api/db-status", async (req, res) => {
    try {
        await db.query("SELECT 1");

        res.json({
            success: true,
            message: "MySQL database connected successfully."
        });
    } catch (error) {
        console.error("Database connection error:", error.message);

        res.status(500).json({
            success: false,
            message: "Database connection failed."
        });
    }
});

// Temporary data for the project
let transactions = [];
let budget = {
    amount: 0
};

// ==============================
// TRANSACTIONS - MYSQL
// ==============================


// Validate a transaction date in YYYY-MM-DD format.
function isValidTransactionDate(date) {
    if (
        typeof date !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date)
    ) {
        return false;
    }

    const [year, month, day] = date.split("-").map(Number);

    const parsedDate = new Date(
        Date.UTC(year, month - 1, day)
    );

    return (
        parsedDate.getUTCFullYear() === year &&
        parsedDate.getUTCMonth() === month - 1 &&
        parsedDate.getUTCDate() === day
    );
}


// Add a transaction
app.post("/api/transactions", async (req, res) => {
    const {
        type,
        description,
        category,
        amount,
        date,
        repeatUntil
    } = req.body;

    const userId = req.session.userId;

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: "Please log in first."
        });
    }

    // Validate transaction information
    if (
        !["income", "expense"].includes(type) ||
        typeof description !== "string" ||
        !description.trim() ||
        description.trim().length > 100 ||
        typeof category !== "string" ||
        !category.trim() ||
        amount === null ||
        amount === undefined ||
        amount === "" ||
        !Number.isFinite(Number(amount)) ||
        Number(amount) <= 0
    ) {
        return res.status(400).json({
            success: false,
            message: "Please provide valid transaction information."
        });
    }

    // Use today's local date if no date was provided
    const today = new Date();

    const defaultDate =
        `${today.getFullYear()}-` +
        `${String(today.getMonth() + 1).padStart(2, "0")}-` +
        `${String(today.getDate()).padStart(2, "0")}`;

    const transactionDate = date === undefined
        ? defaultDate
        : date;

    // Validate the transaction date
    if (!isValidTransactionDate(transactionDate)) {
        return res.status(400).json({
            success: false,
            message: "Please provide a valid date in YYYY-MM-DD format."
        });
    }

    // Restrict supported transaction dates
    if (
        transactionDate < "2026-01-01" ||
        transactionDate > "2027-12-31"
    ) {
        return res.status(400).json({
            success: false,
            message: "Transaction date must be between January 2026 and December 2027."
        });
    }

    // Store the original transaction date
    const transactionDates = [transactionDate];

    // Generate dates for repeated transactions
    if (repeatUntil !== undefined) {
        const startMonth = transactionDate.slice(0, 7);

        if (
            typeof repeatUntil !== "string" ||
            !/^202[67]-(0[1-9]|1[0-2])$/.test(repeatUntil) ||
            repeatUntil < startMonth
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid repeat ending month."
            });
        }

        const [startYear, startMonthNumber, originalDay] =
            transactionDate.split("-").map(Number);

        let year = startYear;
        let month = startMonthNumber;

        while (true) {
            month++;

            if (month > 12) {
                month = 1;
                year++;
            }

            const currentMonth =
                year + "-" + String(month).padStart(2, "0");

            if (currentMonth > repeatUntil) {
                break;
            }

            // Handle months with fewer days
            const lastDay = new Date(year, month, 0).getDate();

            const day = Math.min(originalDay, lastDay);

            const newDate =
                currentMonth + "-" + String(day).padStart(2, "0");

            transactionDates.push(newDate);
        }
    }

    try {
        // Find the selected category
        const [categories] = await db.execute(
            `SELECT category_id
             FROM categories
             WHERE name = ?
               AND LOWER(type) = ?
             LIMIT 1`,
            [category.trim(), type]
        );

        if (categories.length === 0) {
            return res.status(400).json({
                success: false,
                message: "Category not found in database."
            });
        }

        // Prepare transaction records
        const transactionValues = transactionDates.map(
            function(currentDate) {
                return [
                    userId,
                    type,
                    description.trim(),
                    categories[0].category_id,
                    Number(amount),
                    `${currentDate} 12:00:00`
                ];
            }
        );

        // Generate SQL placeholders
        const placeholders = transactionValues
            .map(() => "(?, ?, ?, ?, ?, ?)")
            .join(", ");

        // Save all transactions in one database operation
        const [result] = await db.execute(
            `INSERT INTO transactions
                (
                    user_id,
                    type,
                    description,
                    category_id,
                    amount,
                    transaction_date
                )
             VALUES ${placeholders}`,
            transactionValues.flat()
        );

        res.status(201).json({
            success: true,
            message: "Transactions saved successfully.",
            createdCount: result.affectedRows,

            transaction: {
                id: result.insertId,
                type,
                description: description.trim(),
                category: category.trim(),
                amount: Number(amount),
                date: transactionDate
            }
        });

    } catch (error) {
        console.error("Transaction error:", error.message);

        res.status(500).json({
            success: false,
            message: "Could not save transaction."
        });
    }
});


// Get transactions for the selected month
app.get("/api/transactions", async (req, res) => {
    const userId = req.session.userId;

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: "Please log in first."
        });
    }

    // Get the current month using the server's local date
    const now = new Date();

    const currentMonth =
        now.getFullYear() + "-" +
        String(now.getMonth() + 1).padStart(2, "0");

    const month = req.query.month || currentMonth;

    // Allow months from January 2026 to December 2027
    if (
        typeof month !== "string" ||
        !/^202[67]-(0[1-9]|1[0-2])$/.test(month)
    ) {
        return res.status(400).json({
            success: false,
            message: "Please select a valid month between January 2026 and December 2027."
        });
    }

    const startDate = `${month}-01`;

    try {
        const [rows] = await db.execute(
            `SELECT
                t.transaction_id AS id,
                LOWER(t.type) AS type,
                t.description,
                c.name AS category,
                t.amount,
                DATE_FORMAT(
                    t.transaction_date,
                    '%Y-%m-%d'
                ) AS date
             FROM transactions t
             JOIN categories c
                ON t.category_id = c.category_id
             WHERE t.user_id = ?
               AND t.transaction_date >= ?
               AND t.transaction_date < DATE_ADD(?, INTERVAL 1 MONTH)
             ORDER BY
                t.transaction_date DESC,
                t.transaction_id DESC`,
            [userId, startDate, startDate]
        );

        const transactions = rows.map(row => ({
            ...row,
            amount: Number(row.amount)
        }));

        res.json({
            success: true,
            month,
            transactions
        });

    } catch (error) {
        console.error("Transaction error:", error.message);

        res.status(500).json({
            success: false,
            message: "Could not load transactions."
        });
    }
});


// Delete an individual transaction
app.delete("/api/transactions/:id", async (req, res) => {
    const userId = req.session.userId;
    const transactionId = Number(req.params.id);

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: "Please log in first."
        });
    }

    // Validate transaction ID
    if (
        !Number.isSafeInteger(transactionId) ||
        transactionId <= 0
    ) {
        return res.status(400).json({
            success: false,
            message: "Invalid transaction ID."
        });
    }

    try {
        const [result] = await db.execute(
            `DELETE FROM transactions
             WHERE transaction_id = ?
               AND user_id = ?`,
            [transactionId, userId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Transaction not found."
            });
        }

        res.json({
            success: true,
            message: "Transaction deleted successfully."
        });

    } catch (error) {
        console.error("Delete transaction error:", error.message);

        res.status(500).json({
            success: false,
            message: "Could not delete transaction."
        });
    }
});


// Clear transactions for the selected month
app.delete("/api/transactions", async (req, res) => {
    const userId = req.session.userId;

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: "Please log in first."
        });
    }

    // Require a selected month
    const month = req.query.month;

    // Allow months from January 2026 to December 2027
    if (
        typeof month !== "string" ||
        !/^202[67]-(0[1-9]|1[0-2])$/.test(month)
    ) {
        return res.status(400).json({
            success: false,
            message: "Please select a valid month between January 2026 and December 2027."
        });
    }

    const startDate = `${month}-01`;

    try {
        const [result] = await db.execute(
            `DELETE FROM transactions
             WHERE user_id = ?
               AND transaction_date >= ?
               AND transaction_date < DATE_ADD(?, INTERVAL 1 MONTH)`,
            [userId, startDate, startDate]
        );

        res.json({
            success: true,
            message: `Transactions cleared for ${month}.`,
            deletedCount: result.affectedRows
        });

    } catch (error) {
        console.error("Transaction error:", error.message);

        res.status(500).json({
            success: false,
            message: "Could not clear transactions."
        });
    }
});


// ==============================
// MONTHLY BUDGET
// ==============================


// Save or update a budget for the selected month
app.post("/api/budgets", async (req, res) => {
    const userId = req.session.userId;

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: "Please log in first."
        });
    }

    const amount = Number(req.body.amount);
    const month = req.body.month;

    // Validate budget amount
    if (!Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({
            success: false,
            message: "Please enter a valid budget amount."
        });
    }

    // Allow months from January 2026 to December 2027
    if (
        typeof month !== "string" ||
        !/^202[67]-(0[1-9]|1[0-2])$/.test(month)
    ) {
        return res.status(400).json({
            success: false,
            message: "Please select a valid month between January 2026 and December 2027."
        });
    }

    const startDate = `${month}-01`;

    // Debug: confirm which user's monthly budget is being saved
    console.log("[SAVE BUDGET]", {
        userId,
        month,
        amount,
        startDate
    });

    try {
        await db.execute(
            `INSERT INTO budgets (user_id, amount, budget_month)
             VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE
                amount = VALUES(amount)`,
            [userId, amount, startDate]
        );

        res.json({
            success: true,
            message: "Monthly budget saved successfully.",
            budget: {
                amount,
                month
            }
        });

    } catch (error) {
        console.error("Save budget error:", error.message);

        res.status(500).json({
            success: false,
            message: "Could not save your budget."
        });
    }
});


// Get the budget and spending for the selected month
app.get("/api/budgets", async (req, res) => {
    const userId = req.session.userId;

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: "Please log in first."
        });
    }

    // Get the current month using the server's local date
    const now = new Date();

    const currentMonth =
        now.getFullYear() + "-" +
        String(now.getMonth() + 1).padStart(2, "0");

    const month = req.query.month || currentMonth;

    // Allow months from January 2026 to December 2027
    if (
        typeof month !== "string" ||
        !/^202[67]-(0[1-9]|1[0-2])$/.test(month)
    ) {
        return res.status(400).json({
            success: false,
            message: "Please select a valid month between January 2026 and December 2027."
        });
    }

    const startDate = `${month}-01`;

    // Debug: confirm which user's monthly budget is being loaded
    console.log("[LOAD BUDGET]", {
        userId,
        month,
        startDate
    });

    try {
        const [budgetRows] = await db.execute(
            `SELECT amount
             FROM budgets
             WHERE user_id = ?
               AND budget_month = ?
             ORDER BY budget_id DESC
             LIMIT 1`,
            [userId, startDate]
        );

        const [spendingRows] = await db.execute(
            `SELECT COALESCE(SUM(amount), 0) AS spent
             FROM transactions
             WHERE user_id = ?
               AND LOWER(type) = 'expense'
               AND transaction_date >= ?
               AND transaction_date < DATE_ADD(?, INTERVAL 1 MONTH)`,
            [userId, startDate, startDate]
        );

        const amount = budgetRows.length > 0
            ? Number(budgetRows[0].amount)
            : 0;

        const spent = Number(spendingRows[0].spent);
        const remaining = amount - spent;

        res.json({
            success: true,
            month,
            budget: {
                amount,
                spent,
                remaining
            }
        });

    } catch (error) {
        console.error("Load budget error:", error.message);

        res.status(500).json({
            success: false,
            message: "Could not load your budget."
        });
    }
});


// ==============================
// SAVINGS GOALS - MYSQL
// MODULE 7: MULTI-MONTH SAVINGS TRACKING
// ==============================

// Validate a date in YYYY-MM-DD format.
function isValidGoalDate(date) {
    if (typeof date !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return false;
    }

    const [year, month, day] = date.split("-").map(Number);
    const parsedDate = new Date(Date.UTC(year, month - 1, day));

    return (
        parsedDate.getUTCFullYear() === year &&
        parsedDate.getUTCMonth() === month - 1 &&
        parsedDate.getUTCDate() === day
    );
}

// Convert database dates into YYYY-MM-DD format.
function formatGoalDate(date) {
    if (!date) {
        return null;
    }

    if (date instanceof Date) {
        return date.toISOString().slice(0, 10);
    }

    return String(date).slice(0, 10);
}

// Add a savings goal for the logged-in user.
app.post("/api/goals", async (req, res) => {
    const userId = req.session.userId;

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: "Please log in first."
        });
    }

    const {
        goal_name,
        target_amount,
        current_amount,
        start_date,
        end_date
    } = req.body;

    const name = typeof goal_name === "string"
        ? goal_name.trim()
        : "";

    const target = Number(target_amount);
    const current = Number(current_amount);

    if (
        !name ||
        name.length > 100 ||
        target_amount === "" ||
        !Number.isFinite(target) ||
        target <= 0 ||
        current_amount === "" ||
        !Number.isFinite(current) ||
        current < 0 ||
        !isValidGoalDate(start_date) ||
        !isValidGoalDate(end_date) ||
        end_date < start_date
    ) {
        return res.status(400).json({
            success: false,
            message: "Enter a valid goal name, amounts, start date, and end date. The end date must be on or after the start date."
        });
    }

    try {
        await db.execute(
            `INSERT INTO savings_goals
                (
                    user_id,
                    goal_name,
                    target_amount,
                    current_amount,
                    target_date,
                    start_date,
                    end_date
                )
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
                userId,
                name,
                target,
                current,
                end_date,
                start_date,
                end_date
            ]
        );

        res.status(201).json({
            success: true,
            message: "Savings goal saved successfully."
        });

    } catch (error) {
        console.error("Save goal error:", error.message);

        res.status(500).json({
            success: false,
            message: "Could not save your savings goal."
        });
    }
});


// Get savings goals belonging to the logged-in user.
// Include the total of all contributions for each goal.
app.get("/api/goals", async (req, res) => {
    const userId = req.session.userId;

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: "Please log in first."
        });
    }

    try {
        const [rows] = await db.execute(
            `SELECT
                g.goal_id,
                g.goal_name,
                g.target_amount,
                g.current_amount,
                g.target_date,
                g.start_date,
                g.end_date,
                COALESCE(SUM(c.amount), 0) AS contribution_total
             FROM savings_goals g
             LEFT JOIN savings_goal_contributions c
                ON g.goal_id = c.goal_id
                AND g.user_id = c.user_id
             WHERE g.user_id = ?
             GROUP BY
                g.goal_id,
                g.goal_name,
                g.target_amount,
                g.current_amount,
                g.target_date,
                g.start_date,
                g.end_date
             ORDER BY g.goal_id DESC`,
            [userId]
        );

        const goals = rows.map(goal => {
            const startingAmount = Number(goal.current_amount) || 0;
            const contributionTotal =
                Number(goal.contribution_total) || 0;

            return {
                ...goal,
                target_amount: Number(goal.target_amount),
                current_amount: startingAmount,
                starting_amount: startingAmount,
                contribution_total: contributionTotal,
                total_saved: startingAmount + contributionTotal,
                target_date: formatGoalDate(goal.target_date),
                start_date: formatGoalDate(goal.start_date),
                end_date: formatGoalDate(goal.end_date)
            };
        });

        res.json({
            success: true,
            goals
        });

    } catch (error) {
        console.error("Load goals error:", error.message);

        res.status(500).json({
            success: false,
            message: "Could not load savings goals."
        });
    }
});


// Record a savings contribution for a specific goal.
app.post("/api/goals/:goalId/contributions", async (req, res) => {
    const userId = req.session.userId;

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: "Please log in first."
        });
    }

    const goalId = Number(req.params.goalId);
    const amount = Number(req.body.amount);
    const contributionDate = req.body.contribution_date;

    if (
        !Number.isInteger(goalId) ||
        goalId <= 0 ||
        req.body.amount === "" ||
        !Number.isFinite(amount) ||
        amount <= 0 ||
        !isValidGoalDate(contributionDate)
    ) {
        return res.status(400).json({
            success: false,
            message: "Enter a valid contribution amount and date."
        });
    }

    try {
        const [goals] = await db.execute(
            `SELECT goal_id, start_date, end_date
             FROM savings_goals
             WHERE goal_id = ? AND user_id = ?`,
            [goalId, userId]
        );

        if (goals.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Savings goal not found."
            });
        }

        const goal = goals[0];
        const startDate = formatGoalDate(goal.start_date);
        const endDate = formatGoalDate(goal.end_date);

        if (
            (startDate && contributionDate < startDate) ||
            (endDate && contributionDate > endDate)
        ) {
            return res.status(400).json({
                success: false,
                message: "The contribution date must be within the goal start and end dates."
            });
        }

        await db.execute(
            `INSERT INTO savings_goal_contributions
                (goal_id, user_id, amount, contribution_date)
             VALUES (?, ?, ?, ?)`,
            [goalId, userId, amount, contributionDate]
        );

        res.status(201).json({
            success: true,
            message: "Savings contribution recorded successfully."
        });

    } catch (error) {
        console.error("Save contribution error:", error.message);

        res.status(500).json({
            success: false,
            message: "Could not record your savings contribution."
        });
    }
});


// Get contribution history for a specific goal.
app.get("/api/goals/:goalId/contributions", async (req, res) => {
    const userId = req.session.userId;

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: "Please log in first."
        });
    }

    const goalId = Number(req.params.goalId);

    if (!Number.isInteger(goalId) || goalId <= 0) {
        return res.status(400).json({
            success: false,
            message: "Invalid savings goal."
        });
    }

    try {
        const [goals] = await db.execute(
            `SELECT goal_id
             FROM savings_goals
             WHERE goal_id = ? AND user_id = ?`,
            [goalId, userId]
        );

        if (goals.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Savings goal not found."
            });
        }

        const [rows] = await db.execute(
            `SELECT
                contribution_id,
                amount,
                contribution_date,
                created_at
             FROM savings_goal_contributions
             WHERE goal_id = ? AND user_id = ?
             ORDER BY contribution_date DESC, contribution_id DESC`,
            [goalId, userId]
        );

        const contributions = rows.map(contribution => ({
            ...contribution,
            amount: Number(contribution.amount),
            contribution_date: formatGoalDate(
                contribution.contribution_date
            )
        }));

        const totalContributions = contributions.reduce(
            (total, contribution) => total + contribution.amount,
            0
        );

        res.json({
            success: true,
            contributions,
            total_contributions: totalContributions
        });

    } catch (error) {
        console.error("Load contribution history error:", error.message);

        res.status(500).json({
            success: false,
            message: "Could not load contribution history."
        });
    }
});

// ==============================
// ANALYTICS
// ==============================


app.get("/api/analytics", async (req, res) => {
    const userId = req.session.userId;

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: "Please log in first."
        });
    }

    const currentMonth = new Date().toISOString().slice(0, 7);
    const month = req.query.month || currentMonth;

    if (
        typeof month !== "string" ||
        !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)
    ) {
        return res.status(400).json({
            success: false,
            message: "Invalid month. Use YYYY-MM format."
        });
    }

    const startDate = `${month}-01`;

    // Get income and expenses for the selected month
    try {
        const [summaryRows] = await db.execute(
            `SELECT
                COALESCE(SUM(
                    CASE WHEN LOWER(type) = 'income'
                    THEN amount ELSE 0 END
                ), 0) AS income,
                COALESCE(SUM(
                    CASE WHEN LOWER(type) = 'expense'
                    THEN amount ELSE 0 END
                ), 0) AS expenses
             FROM transactions
             WHERE user_id = ?
               AND transaction_date >= ?
               AND transaction_date < DATE_ADD(?, INTERVAL 1 MONTH)`,
            [userId, startDate, startDate]
        );

        // Get expense totals by category for the selected month
        const [categoryRows] = await db.execute(
            `SELECT
                c.name AS category,
                SUM(t.amount) AS total
             FROM transactions t
             JOIN categories c
                ON t.category_id = c.category_id
             WHERE t.user_id = ?
               AND LOWER(t.type) = 'expense'
               AND t.transaction_date >= ?
               AND t.transaction_date < DATE_ADD(?, INTERVAL 1 MONTH)
             GROUP BY c.category_id, c.name
             ORDER BY total DESC`,
            [userId, startDate, startDate]
        );

        // Get the budget for the selected month
        const [budgetRows] = await db.execute(
            `SELECT amount
             FROM budgets
             WHERE user_id = ?
               AND budget_month = ?
             ORDER BY budget_id DESC
             LIMIT 1`,
            [userId, startDate]
        );

        // Get monthly spending for the selected month
        const [monthlyExpenseRows] = await db.execute(
            `SELECT COALESCE(SUM(amount), 0) AS spent
             FROM transactions
             WHERE user_id = ?
               AND LOWER(type) = 'expense'
               AND transaction_date >= ?
               AND transaction_date < DATE_ADD(?, INTERVAL 1 MONTH)`,
            [userId, startDate, startDate]
        );

        const income = Number(summaryRows[0].income);
        const expenses = Number(summaryRows[0].expenses);
        const balance = income - expenses;

        const monthlyBudget = budgetRows.length > 0
            ? Number(budgetRows[0].amount)
            : 0;

        const monthlyExpenses = Number(monthlyExpenseRows[0].spent);

        const categories = {};

        categoryRows.forEach(row => {
            categories[row.category] = Number(row.total);
        });

        res.json({
            success: true,
            month,
            analytics: {
                income,
                expenses,
                balance,
                monthlyBudget,
                remainingBudget: monthlyBudget - monthlyExpenses,
                categories
            }
        });

    } catch (error) {
        console.error("Analytics error:", error.message);

        res.status(500).json({
            success: false,
            message: "Could not load analytics."
        });
    }
});


// ==============================
// YEARLY ANALYTICS
// ==============================

app.get("/api/analytics/yearly", async (req, res) => {
    const userId = req.session.userId;

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: "Please log in first."
        });
    }

    const year = req.query.year;

    // Only allow 2026 and 2027
    if (!["2026", "2027"].includes(year)) {
        return res.status(400).json({
            success: false,
            message: "Please select a valid year."
        });
    }

    const startDate = `${year}-01-01`;
    const endDate = `${Number(year) + 1}-01-01`;

    try {
        // Get yearly income and expenses by month
        const [monthlyRows] = await db.execute(
            `SELECT
                MONTH(transaction_date) AS month,
                COALESCE(SUM(
                    CASE WHEN LOWER(type) = 'income'
                    THEN amount ELSE 0 END
                ), 0) AS income,
                COALESCE(SUM(
                    CASE WHEN LOWER(type) = 'expense'
                    THEN amount ELSE 0 END
                ), 0) AS expenses
             FROM transactions
             WHERE user_id = ?
               AND transaction_date >= ?
               AND transaction_date < ?
             GROUP BY MONTH(transaction_date)
             ORDER BY MONTH(transaction_date)`,
            [userId, startDate, endDate]
        );

        // Create all 12 months, including months with no transactions
        const monthlyData = Array.from(
            { length: 12 },
            (_, index) => ({
                month: index + 1,
                income: 0,
                expenses: 0
            })
        );

        monthlyRows.forEach(row => {
            const monthIndex = Number(row.month) - 1;

            monthlyData[monthIndex].income = Number(row.income);
            monthlyData[monthIndex].expenses = Number(row.expenses);
        });

        // Calculate yearly totals from the monthly data
        const income = monthlyData.reduce(
            (total, month) => total + month.income,
            0
        );

        const expenses = monthlyData.reduce(
            (total, month) => total + month.expenses,
            0
        );

        res.json({
            success: true,
            year: Number(year),
            analytics: {
                income,
                expenses,
                balance: income - expenses,
                monthlyData
            }
        });

    } catch (error) {
        console.error("Yearly analytics error:", error.message);

        res.status(500).json({
            success: false,
            message: "Could not load yearly analytics."
        });
    }
});

// ==============================
// LOGIN
// ==============================

app.post("/api/login", async (req, res) => {
    const { email, password } = req.body;

    if (
        typeof email !== "string" ||
        typeof password !== "string" ||
        !email.trim() ||
        !password
    ) {
        return res.status(400).json({
            success: false,
            message: "Email and password are required."
        });
    }

    try {
        const [users] = await db.execute(
            "SELECT user_id, email, password_hash FROM user WHERE email = ?",
            [email.trim().toLowerCase()]
        );

        if (users.length === 0) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        const user = users[0];

        const passwordMatches = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!passwordMatches) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        req.session.regenerate((error) => {
            if (error) {
                return res.status(500).json({
                    success: false,
                    message: "Could not create login session."
                });
            }

            req.session.userId = user.user_id;

            req.session.save((error) => {
                if (error) {
                    return res.status(500).json({
                        success: false,
                        message: "Could not save login session."
                    });
                }

                res.json({
                    success: true,
                    message: "Login successful.",
                    user: {
                        id: user.user_id,
                        email: user.email
                    }
                });
            });
        });

    } catch (error) {
        console.error("Login error:", error.message);

        res.status(500).json({
            success: false,
            message: "Login failed."
        });
    }
});

// ==============================
// LOGOUT
// ==============================

app.post("/api/logout", (req, res) => {
    req.session.destroy((error) => {
        if (error) {
            return res.status(500).json({
                success: false,
                message: "Could not log out."
            });
        }

        res.clearCookie("studentbudget.sid", {
            path: "/"
        });

        res.json({
            success: true,
            message: "Logged out successfully."
        });
    });
});

// ==============================
// REGISTER NEW USER (Login page)
// ==============================

app.post("/api/register", async (req, res) => {
    const { firstName, lastName, email, password } = req.body;

    // Validate registration information
    if (
        typeof firstName !== "string" ||
        typeof lastName !== "string" ||
        typeof email !== "string" ||
        typeof password !== "string" ||
        !firstName.trim() ||
        !lastName.trim() ||
        !email.trim() ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
        password.length < 12 ||
        firstName.length > 100 ||
        lastName.length > 100 ||
        email.length > 254
    ) {
        return res.status(400).json({
            success: false,
            message: "Enter valid details and a password of at least 12 characters."
        });
    }

    // Validate first and last names
    const namePattern = /^\p{L}[\p{L}\p{M}]*(?:[ '\u2019-]\p{L}[\p{L}\p{M}]*)*$/u;

    if (
        !namePattern.test(firstName.trim()) ||
        !namePattern.test(lastName.trim())
    ) {
        return res.status(400).json({
            success: false,
            message: "Please enter valid first and last names without numbers or invalid symbols."
        });
    }

    try {
        const normalizedEmail = email.trim().toLowerCase();

        const [existing] = await db.execute(
            "SELECT user_id FROM user WHERE email = ?",
            [normalizedEmail]
        );

        if (existing.length > 0) {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists."
            });
        }

        const passwordHash = await bcrypt.hash(password, 12);

        await db.execute(
            `INSERT INTO user
                (first_name, last_name, email, password_hash, created_at)
             VALUES (?, ?, ?, ?, NOW())`,
            [
                firstName.trim(),
                lastName.trim(),
                normalizedEmail,
                passwordHash
            ]
        );

        res.status(201).json({
            success: true,
            message: "Account created successfully! Redirecting to login..."
        });

    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists."
            });
        }

        console.error("Registration error:", error.message);

        res.status(500).json({
            success: false,
            message: "Could not create account."
        });
    }
});

// ==============================
// PROFILE - MYSQL
// ==============================

// Get logged-in user's profile
app.get("/api/profile", async (req, res) => {
    const userId = req.session.userId;

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: "Please log in first."
        });
    }

    try {
        const [rows] = await db.execute(
            `SELECT
                u.first_name,
                u.last_name,
                u.email,
                u.financial_priority,
                p.display_name,
                p.profile_image,
                p.bio
             FROM user u
             LEFT JOIN user_profiles p
                ON u.user_id = p.user_id
             WHERE u.user_id = ?`,
            [userId]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        res.json(rows[0]);

    } catch (error) {
        console.error("Profile error:", error.message);

        res.status(500).json({
            success: false,
            message: "Could not load profile."
        });
    }
});

// Save logged-in user's profile
app.put("/api/profile", async (req, res) => {
    const userId = req.session.userId;

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: "Please log in first."
        });
    }

    const { display_name, profile_image, bio } = req.body;

    if (
        typeof display_name !== "string" ||
        typeof profile_image !== "string" ||
        typeof bio !== "string" ||
        display_name.length > 100 ||
        profile_image.length > 255 ||
        bio.length > 255
    ) {
        return res.status(400).json({
            success: false,
            message: "Invalid profile information."
        });
    }

    try {
        const [existing] = await db.execute(
            "SELECT profile_id FROM user_profiles WHERE user_id = ?",
            [userId]
        );

        if (existing.length > 0) {
            await db.execute(
                `UPDATE user_profiles
                 SET display_name = ?, profile_image = ?, bio = ?
                 WHERE user_id = ?`,
                [
                    display_name.trim(),
                    profile_image.trim(),
                    bio.trim(),
                    userId
                ]
            );
        } else {
            await db.execute(
                `INSERT INTO user_profiles
                    (user_id, display_name, profile_image, bio)
                 VALUES (?, ?, ?, ?)`,
                [
                    userId,
                    display_name.trim(),
                    profile_image.trim(),
                    bio.trim()
                ]
            );
        }

        res.json({
            success: true,
            message: "Profile saved successfully."
        });

    } catch (error) {
        console.error("Profile error:", error.message);

        res.status(500).json({
            success: false,
            message: "Could not save profile."
        });
    }
});

// Save the logged-in user's financial preference
app.put("/api/profile/priority", async (req, res) => {
    const userId = req.session.userId;
    const { financial_priority } = req.body;

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: "Please log in first."
        });
    }

    const allowedPriorities = [
        "balanced",
        "save_more",
        "reduce_spending"
    ];

    if (!allowedPriorities.includes(financial_priority)) {
        return res.status(400).json({
            success: false,
            message: "Invalid financial priority."
        });
    }

    try {
        await db.execute(
            `UPDATE user
             SET financial_priority = ?
             WHERE user_id = ?`,
            [financial_priority, userId]
        );

        res.json({
            success: true,
            message: "Financial preference saved successfully.",
            financial_priority
        });

    } catch (error) {
        console.error("Financial preference error:", error.message);

        res.status(500).json({
            success: false,
            message: "Could not save financial preference."
        });
    }
});

// ==============================
// NOTIFICATION PREFERENCES
// ==============================

// Get the logged-in user's notification preferences
app.get("/api/profile/notifications", async (req, res) => {
    const userId = req.session.userId;

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: "Please log in first."
        });
    }

    try {
        const [rows] = await db.execute(
            `SELECT spending_notifications, warning_threshold
             FROM user
             WHERE user_id = ?`,
            [userId]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        res.json({
            success: true,
            spending_notifications:
                Number(rows[0].spending_notifications) === 1,
            warning_threshold:
                Number(rows[0].warning_threshold)
        });

    } catch (error) {
        console.error("Load notification preferences error:", error.message);

        res.status(500).json({
            success: false,
            message: "Could not load notification preferences."
        });
    }
});


// Save the logged-in user's notification preferences
app.put("/api/profile/notifications", async (req, res) => {
    const userId = req.session.userId;

    if (!userId) {
        return res.status(401).json({
            success: false,
            message: "Please log in first."
        });
    }

    const {
        spending_notifications,
        warning_threshold
    } = req.body || {};

    // Validate notification preferences
    if (
        typeof spending_notifications !== "boolean" ||
        ![70, 80, 90].includes(warning_threshold)
    ) {
        return res.status(400).json({
            success: false,
            message: "Invalid notification preferences."
        });
    }

    try {
        const [result] = await db.execute(
            `UPDATE user
             SET spending_notifications = ?,
                 warning_threshold = ?
             WHERE user_id = ?`,
            [
                spending_notifications ? 1 : 0,
                warning_threshold,
                userId
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "User not found."
            });
        }

        res.json({
            success: true,
            message: "Notification preferences saved successfully.",
            spending_notifications,
            warning_threshold
        });

    } catch (error) {
        console.error("Save notification preferences error:", error.message);

        res.status(500).json({
            success: false,
            message: "Could not save notification preferences."
        });
    }
});

// ==============================
// START SERVER
// ==============================

app.listen(PORT, () => {
    console.log(`Student Budget Tracker running at http://localhost:${PORT}`);
});
