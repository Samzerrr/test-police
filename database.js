const { Pool } = require('pg');
require('dotenv').config();

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
    console.error("DATABASE_URL is not set in .env file");
    process.exit(1);
}

const pool = new Pool({
    connectionString,
    ssl: (process.env.RENDER || connectionString.includes('render.com')) ? { rejectUnauthorized: false } : false
});

pool.on('connect', () => {
    // console.log('Connected to the PostgreSQL database'); // Optional logging
});

pool.on('error', (err) => {
    console.error('Unexpected error on idle client', err);
    process.exit(-1);
});

module.exports = {
    query: (text, params) => pool.query(text, params),
    pool: pool // Export pool if needed for transactions
};
