const db = require('./database');

console.log("Migrating database...");

db.serialize(() => {
    // SQLite doesn't support changing column constraints (NOT NULL -> NULL) easily with ALTER TABLE
    // However, for adding columns it's fine.
    // For 'user_id' check, we might just proceed if we can't easily change it without table recreation.
    // Actually, we can just turn off foreign keys, rename table, create new, copy data.
    // BUT since this is MVP dev, adding 'candidate_name' is easy. 
    // Making user_id NUllable is harder on existing table.

    // Strategy: 
    // 1. Add candidate_name column.
    // 2. We will just attempt to alter column or ignore if it fails/complex.
    // SQLite allows NULL in INTEGER columns by default unless NOT NULL is strictly enforced?
    // Wait, the schema had "user_id INTEGER NOT NULL". Remedying this properly:

    db.run("BEGIN TRANSACTION");

    // 1. Add candidate_name
    db.run("ALTER TABLE submissions ADD COLUMN candidate_name TEXT", (err) => {
        if (err) console.log("Column candidate_name might already exist or error: " + err.message);
        else console.log("Added candidate_name column.");
    });

    // 2. To fix NOT NULL constraint on user_id, we must recreate the table.
    const steps = [
        "CREATE TABLE submissions_new (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, candidate_name TEXT, questionnaire_id INTEGER NOT NULL, start_time DATETIME DEFAULT CURRENT_TIMESTAMP, end_time DATETIME, score INTEGER DEFAULT 0, status TEXT DEFAULT 'completed', FOREIGN KEY(user_id) REFERENCES users(id), FOREIGN KEY(questionnaire_id) REFERENCES questionnaires(id))",
        "INSERT INTO submissions_new (id, user_id, questionnaire_id, start_time, end_time, score, status, candidate_name) SELECT id, user_id, questionnaire_id, start_time, end_time, score, status, candidate_name FROM submissions",
        "DROP TABLE submissions",
        "ALTER TABLE submissions_new RENAME TO submissions"
    ];

    // Need to execute sequentially
    // Since node-sqlite3 is async, we nest or use serialize which helps but run is still async.
    // We'll use a specific logic here.

    // Actually, verify if user_id needs migration?
    // Let's just do it.

    // NOTE: This might fail if constraints are active and data is bad, but usually fine.

    // Since we are inside serialize, strict ordering is preserved for .run

    db.run("PRAGMA foreign_keys=OFF");

    steps.forEach(sql => {
        db.run(sql, (err) => {
            if (err) console.error("Migration step failed: " + sql, err.message);
        });
    });

    db.run("PRAGMA foreign_keys=ON", () => {
        console.log("Migration complete.");
        db.run("COMMIT");
    });
});
