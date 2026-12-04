const db = require("./db");

async function updateDatabase() {
    try {
        // Add notification preferences to the user table
        await db.execute(`
            ALTER TABLE user
            ADD COLUMN spending_notifications BOOLEAN NOT NULL DEFAULT TRUE,
            ADD COLUMN warning_threshold INT NOT NULL DEFAULT 80
        `);

        console.log("Database updated successfully!");

        // Verify the new columns
        const [rows] = await db.execute("DESCRIBE user");

        console.table(rows);

    } catch (error) {
        console.error("Database update failed:", error.message);
    } finally {
        await db.end();
    }
}

updateDatabase();
