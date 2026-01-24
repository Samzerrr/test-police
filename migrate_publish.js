const sqlite3 = require('sqlite3').verbose();
const db = new sqlite3.Database('./database.db', (err) => {
    if (err) {
        console.error('Error opening database:', err.message);
    } else {
        console.log('Connected to the SQLite database.');
        addPublishedColumn();
    }
});

function addPublishedColumn() {
    db.run("ALTER TABLE questionnaires ADD COLUMN is_published BOOLEAN DEFAULT 0", (err) => {
        if (err) {
            console.log('Column is_published might already exist or error:', err.message);
        } else {
            console.log('Added is_published column to questionnaires.');
        }
    });

    // Optional: Set existing questionnaires to published? Or deleted ones?
    // Since we cleared DB, it's fine.
    db.close();
}
