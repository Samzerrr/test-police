const express = require('express');
const session = require('express-session');
const bodyParser = require('body-parser');
const bcrypt = require('bcrypt');
const path = require('path');
const db = require('./database');
const pgSession = require('connect-pg-simple')(session);

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Session Setup
app.use(session({
    store: new pgSession({
        pool: db.pool,                // Connection pool
        tableName: 'session'   // Use custom table name (optional, default is 'session')
    }),
    secret: process.env.SESSION_SECRET || 'lspd-secret-key-change-in-production', // Use env var in production
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 24 * 60 * 60 * 1000 } // 1 day
}));

// Middleware to check if user is logged in (User OR Candidate)
const isAuthenticated = (req, res, next) => {
    if (req.session.user || req.session.isCandidate) {
        next();
    } else {
        res.status(401).json({ error: 'Unauthorized' });
    }
};

// Middleware to check roles
const hasRole = (roles) => {
    return (req, res, next) => {
        const userRole = req.session.user ? req.session.user.role : 'candidate';
        if (roles.includes(userRole)) {
            next();
        } else {
            res.status(403).json({ error: 'Forbidden' });
        }
    };
};

// --- AUTH ROUTES ---

// Candidate Start
app.post('/api/candidate-login', (req, res) => {
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: 'Nom requis' });

    req.session.isCandidate = true;
    req.session.candidateName = name;
    req.session.user = null;
    res.json({ message: 'Session started', name: name });
});

app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;

    try {
        const result = await db.query("SELECT * FROM users WHERE username = $1", [username]);
        const user = result.rows[0];

        if (!user) return res.status(401).json({ error: 'Identifiants invalides' });

        const match = await bcrypt.compare(password, user.password_hash);
        if (match) {
            req.session.user = { id: user.id, username: user.username, role: user.role };
            req.session.isCandidate = false;
            res.json({ message: 'Login successful', user: req.session.user });
        } else {
            res.status(401).json({ error: 'Identifiants invalides' });
        }
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Database error' });
    }
});

app.post('/api/logout', (req, res) => {
    req.session.destroy(err => {
        if (err) return res.status(500).json({ error: 'Could not log out' });
        res.json({ message: 'Logout successful' });
    });
});

app.get('/api/me', (req, res) => {
    if (req.session.user) {
        res.json({ user: req.session.user });
    } else if (req.session.isCandidate) {
        res.json({ candidate: req.session.candidateName, role: 'candidate' });
    } else {
        res.status(401).json({ error: 'Not logged in' });
    }
});

// Create User (Admin only)
app.post('/api/users', isAuthenticated, hasRole(['admin']), async (req, res) => {
    const { username, password, role } = req.body;

    if (!['admin', 'examinateur', 'user'].includes(role)) {
        return res.status(400).json({ error: 'Invalid role' });
    }

    try {
        const saltRounds = 10;
        const hash = await bcrypt.hash(password, saltRounds);

        await db.query(
            "INSERT INTO users (username, password_hash, role) VALUES ($1, $2, $3)",
            [username, hash, role]
        );
        res.json({ message: 'Utilisateur créé' });
    } catch (err) {
        if (err.code === '23505') { // Unique violation in Postgres
            return res.status(400).json({ error: 'Utilisateur existant' });
        }
        console.error(err);
        res.status(500).json({ error: 'Database error' });
    }
});


// --- API ROUTES ---

// Create Questionnaire (Admin only)
app.post('/api/questionnaires', isAuthenticated, hasRole(['admin']), async (req, res) => {
    const { title, description, time_limit_seconds, questions } = req.body;
    const client = await db.pool.connect();

    try {
        await client.query("BEGIN");

        const qRes = await client.query(
            "INSERT INTO questionnaires (title, description, time_limit_seconds, created_by) VALUES ($1, $2, $3, $4) RETURNING id",
            [title, description, time_limit_seconds || 0, req.session.user.id]
        );
        const questionnaireId = qRes.rows[0].id;

        if (questions && questions.length > 0) {
            for (let index = 0; index < questions.length; index++) {
                const q = questions[index];
                const quesRes = await client.query(
                    "INSERT INTO questions (questionnaire_id, text, type, points, time_limit_seconds, order_index) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
                    [questionnaireId, q.text, q.type, q.points || 1, q.time_limit_seconds || 0, index]
                );
                const questionId = quesRes.rows[0].id;

                if (q.choices && q.choices.length > 0) {
                    for (const c of q.choices) {
                        await client.query(
                            "INSERT INTO choices (question_id, text, is_correct) VALUES ($1, $2, $3)",
                            [questionId, c.text, c.is_correct ? true : false]
                        );
                    }
                }
            }
        }

        await client.query("COMMIT");
        res.json({ message: 'Questionnaire created', id: questionnaireId });

    } catch (err) {
        await client.query("ROLLBACK");
        console.error("Transaction Error:", err);
        res.status(500).json({ error: 'Failed to create questionnaire' });
    } finally {
        client.release();
    }
});

// Delete Questionnaire (Admin only)
app.delete('/api/questionnaires/:id', isAuthenticated, hasRole(['admin']), async (req, res) => {
    const qId = req.params.id;
    const client = await db.pool.connect();

    try {
        await client.query("BEGIN");

        // Cascading deletes handled by foreign keys ideally, but keeping logic explicit if preferred
        // Actually, with ON DELETE CASCADE defined in schema.sql for Postgres, we just delete the questionnaire!
        // Postgres Foreign Keys with ON DELETE CASCADE are much more reliable than SQLite's enabled-by-pragma ones.

        // We still need to delete submissions manually if they don't cascade (Submissions -> Questionnaire)
        // Check schema:
        // FOREIGN KEY(questionnaire_id) REFERENCES questionnaires(id) -- No cascade on submissions?
        // Wait, schema says: `FOREIGN KEY(questionnaire_id) REFERENCES questionnaires(id)` (No ON DELETE CASCADE for submissions)
        // But Responses -> Submissions (ON DELETE CASCADE)
        // So deleting submissions is enough to delete responses.

        // 1. Delete Submissions
        await client.query("DELETE FROM submissions WHERE questionnaire_id = $1", [qId]);

        // 2. Delete Questionnaire (Cascades to questions -> choices)
        await client.query("DELETE FROM questionnaires WHERE id = $1", [qId]);

        await client.query("COMMIT");
        res.json({ message: 'Questionnaire deleted' });
    } catch (err) {
        await client.query("ROLLBACK");
        console.error(err);
        res.status(500).json({ error: 'Failed to delete questionnaire' });
    } finally {
        client.release();
    }
});

app.get('/api/questionnaires', isAuthenticated, async (req, res) => {
    const userRole = req.session.user ? req.session.user.role : 'candidate';

    let queryText = "SELECT * FROM questionnaires ORDER BY created_at DESC";

    if (userRole === 'user' || userRole === 'candidate') {
        queryText = "SELECT * FROM questionnaires WHERE is_published = TRUE ORDER BY created_at DESC";
    }

    try {
        const result = await db.query(queryText);
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Database error' });
    }
});

// Publish/Unpublish Questionnaire
app.put('/api/questionnaires/:id/publish', isAuthenticated, hasRole(['admin']), async (req, res) => {
    const qId = req.params.id;
    const { is_published } = req.body;

    try {
        const result = await db.query("UPDATE questionnaires SET is_published = $1 WHERE id = $2", [is_published, qId]);
        if (result.rowCount === 0) return res.status(404).json({ error: 'Not found' });
        res.json({ message: 'Status updated' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Database error' });
    }
});

app.get('/api/questionnaires/:id', isAuthenticated, async (req, res) => {
    const qId = req.params.id;
    try {
        const qResult = await db.query("SELECT * FROM questionnaires WHERE id = $1", [qId]);
        const questionnaire = qResult.rows[0];

        if (!questionnaire) return res.status(404).json({ error: 'Questionnaire not found' });

        const questionsResult = await db.query("SELECT * FROM questions WHERE questionnaire_id = $1 ORDER BY order_index ASC", [qId]);
        const questions = questionsResult.rows;

        for (let q of questions) {
            const choicesResult = await db.query("SELECT id, text, is_correct FROM choices WHERE question_id = $1", [q.id]);
            const choices = choicesResult.rows;

            const userRole = req.session.user ? req.session.user.role : 'candidate';
            if (userRole === 'user' || userRole === 'candidate') {
                q.choices = choices.map(c => ({ id: c.id, text: c.text })); // Omit is_correct
            } else {
                q.choices = choices;
            }
        }

        res.json({ ...questionnaire, questions: questions });

    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Database error' });
    }
});

// Submit a Questionnaire Response
app.post('/api/submit', isAuthenticated, async (req, res) => {
    const { questionnaire_id, answers } = req.body;

    let userId = null;
    let candidateName = null;

    if (req.session.user) {
        userId = req.session.user.id;
    } else if (req.session.isCandidate) {
        candidateName = req.session.candidateName;
    } else {
        return res.status(401).json({ error: 'Identité inconnue' });
    }

    const client = await db.pool.connect();

    try {
        await client.query("BEGIN");

        const subRes = await client.query(
            "INSERT INTO submissions (user_id, candidate_name, questionnaire_id, status) VALUES ($1, $2, $3, $4) RETURNING id",
            [userId, candidateName, questionnaire_id, 'completed']
        );
        const submissionId = subRes.rows[0].id;

        // Fetch questions to calculate score
        const qData = await client.query(`
            SELECT q.id as q_id, q.type, q.points, c.id as c_id, c.is_correct 
            FROM questions q 
            LEFT JOIN choices c ON q.id = c.question_id 
            WHERE q.questionnaire_id = $1
        `, [questionnaire_id]);

        const questionsMap = {};
        qData.rows.forEach(r => {
            if (!questionsMap[r.q_id]) {
                questionsMap[r.q_id] = { type: r.type, points: r.points, choices: [] };
            }
            if (r.c_id) {
                questionsMap[r.q_id].choices.push({ id: r.c_id, is_correct: r.is_correct });
            }
        });

        let totalScore = 0;

        if (answers && answers.length > 0) {
            for (const ans of answers) {
                const qDef = questionsMap[ans.question_id];
                let pointsAwarded = 0;

                if (qDef) {
                    if (qDef.type === 'qcm_unique') {
                        const selectedChoice = qDef.choices.find(c => c.id == ans.choice_id);
                        if (selectedChoice && selectedChoice.is_correct) {
                            pointsAwarded = qDef.points;
                        }
                    } else if (qDef.type === 'qcm_multiple') {
                        // MVP: logic similar to previous
                        const selectedChoice = qDef.choices.find(c => c.id == ans.choice_id);
                        if (selectedChoice && selectedChoice.is_correct) pointsAwarded = qDef.points;
                    }
                }
                totalScore += pointsAwarded;

                await client.query(
                    "INSERT INTO responses (submission_id, question_id, answer_text, choice_id) VALUES ($1, $2, $3, $4)",
                    [submissionId, ans.question_id, ans.answer_text, ans.choice_id]
                );
            }
        }

        await client.query("UPDATE submissions SET score = $1 WHERE id = $2", [totalScore, submissionId]);
        await client.query("COMMIT");
        res.json({ message: 'Submission received' });

    } catch (err) {
        await client.query("ROLLBACK");
        console.error("Submission Error:", err);
        res.status(500).json({ error: 'Failed to submit response' });
    } finally {
        client.release();
    }
});

// Get Results (Admin/Examiner only)
app.get('/api/results', isAuthenticated, hasRole(['admin', 'examinateur']), async (req, res) => {
    const sql = `
        SELECT s.id, s.score, s.start_time, COALESCE(u.username, s.candidate_name) as identity, q.title as questionnaire_title
        FROM submissions s
        LEFT JOIN users u ON s.user_id = u.id
        JOIN questionnaires q ON s.questionnaire_id = q.id
        ORDER BY s.start_time DESC
    `;
    try {
        const result = await db.query(sql);
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Database error' });
    }
});

// Get Detailed Submission
app.get('/api/submissions/:id', isAuthenticated, hasRole(['admin', 'examinateur']), async (req, res) => {
    const submissionId = req.params.id;
    const sql = `
        SELECT
            q.text as question_text,
            q.type as question_type,
            q.points as max_points,
            r.answer_text,
            c.text as choice_text,
            c.is_correct as choice_is_correct,
            r.choice_id
        FROM responses r
        JOIN questions q ON r.question_id = q.id
        LEFT JOIN choices c ON r.choice_id = c.id
        WHERE r.submission_id = $1
    `;
    try {
        const result = await db.query(sql, [submissionId]);
        res.json(result.rows);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Database error' });
    }
});

// Start Server
app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
