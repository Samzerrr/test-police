const db = require('./database');

console.log("Seeding sample questionnaire...");

const qData = {
    title: "Procédure d'Arrestation LSPD - Niveau 1",
    description: "Test de connaissances de base sur les procédures d'interpellation.",
    time_limit: 120, // 2 minutes
    questions: [
        {
            text: "Quelle est la première chose à faire lors d'un contrôle routier ?",
            type: "qcm_unique",
            points: 2,
            choices: [
                { text: "Sortir son arme immédiatement", is_correct: false },
                { text: "Communiquer sa position radio et la plaque du véhicule", is_correct: true },
                { text: "Demander au conducteur de sortir", is_correct: false }
            ]
        },
        {
            text: "Citez les droits Miranda.",
            type: "open",
            points: 5,
            choices: []
        },
        {
            text: "Dans quel cas l'usage de la force létale est-il autorisé ?",
            type: "qcm_unique",
            points: 3,
            choices: [
                { text: "Refus d'obtempérer", is_correct: false },
                { text: "Menace imminente pour la vie de l'officier ou d'autrui", is_correct: true },
                { text: "Insulte à agent", is_correct: false }
            ]
        }
    ]
};

(async () => {
    const client = await db.pool.connect();
    try {
        await client.query("BEGIN");

        // 1. Create Questionnaire (Created by Admin ID 1, assuming it exists)
        // Ensure ID 1 exists, or just use a placeholder if not enforcing FK strictly on seed (Postgres enforces FK!)
        // So we assume init-db run first and ID 1 exists.

        const qRes = await client.query(
            "INSERT INTO questionnaires (title, description, time_limit_seconds, created_by, is_published) VALUES ($1, $2, $3, $4, $5) RETURNING id",
            [qData.title, qData.description, qData.time_limit, 1, true]
        );
        const qId = qRes.rows[0].id;
        console.log("Created Questionnaire ID:", qId);

        // 2. Create Questions
        for (let i = 0; i < qData.questions.length; i++) {
            const q = qData.questions[i];
            const quesRes = await client.query(
                "INSERT INTO questions (questionnaire_id, text, type, points, order_index) VALUES ($1, $2, $3, $4, $5) RETURNING id",
                [qId, q.text, q.type, q.points, i]
            );
            const questionId = quesRes.rows[0].id;

            // 3. Create Choices
            if (q.choices && q.choices.length > 0) {
                for (const c of q.choices) {
                    await client.query(
                        "INSERT INTO choices (question_id, text, is_correct) VALUES ($1, $2, $3)",
                        [questionId, c.text, c.is_correct]
                    );
                }
            }
        }

        await client.query("COMMIT");
        console.log("Seeding complete.");

    } catch (err) {
        await client.query("ROLLBACK");
        console.error("Error seeding data:", err);
        process.exit(1);
    } finally {
        client.release();
        process.exit(0);
    }
})();
