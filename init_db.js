const fs = require('fs');
const path = require('path');
const db = require('./database');
const bcrypt = require('bcrypt');

const schemaPath = path.resolve(__dirname, 'schema.sql');
const schemaSql = fs.readFileSync(schemaPath, 'utf8');

console.log('Initializing database...');

(async () => {
    try {
        await db.query(schemaSql);
        console.log('Schema applied successfully.');

        // Seed Admin User
        const adminUsername = 'admin';
        const adminPassword = 'password123'; // Change this in production!

        const res = await db.query("SELECT id FROM users WHERE username = $1", [adminUsername]);

        if (res.rows.length === 0) {
            console.log('Creating default admin user...');
            const saltRounds = 10;
            const hash = await bcrypt.hash(adminPassword, saltRounds);

            await db.query("INSERT INTO users (username, password_hash, role) VALUES ($1, $2, $3)",
                [adminUsername, hash, 'admin']
            );
            console.log(`Default admin created. Username: ${adminUsername}, Password: ${adminPassword}`);
        } else {
            console.log('Admin user already exists.');
        }

    } catch (err) {
        console.error('Error initializing database:', err);
        process.exit(1);
    } finally {
        process.exit(0);
    }
})();
