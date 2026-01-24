const db = require('./database');
const bcrypt = require('bcrypt');

const args = process.argv.slice(2);

if (args.length < 3) {
    console.log("Usage: node create_user.js <username> <password> <role>");
    console.log("Roles: admin, examinateur, user");
    process.exit(1);
}

const [username, password, role] = args;

const validRoles = ['admin', 'examinateur', 'user'];
if (!validRoles.includes(role)) {
    console.error("Invalid role. Styles available: " + validRoles.join(', '));
    process.exit(1);
}

const saltRounds = 10;

bcrypt.hash(password, saltRounds, (err, hash) => {
    if (err) {
        console.error("Error hashing password:", err);
        return;
    }

    db.run("INSERT INTO users (username, password_hash, role) VALUES (?, ?, ?)",
        [username, hash, role],
        (err) => {
            if (err) {
                if (err.message.includes('UNIQUE constraint failed')) {
                    console.error("Error: Username already exists.");
                } else {
                    console.error("Database error:", err.message);
                }
            } else {
                console.log(`User '${username}' created successfully with role '${role}'.`);
            }
        }
    );
});
