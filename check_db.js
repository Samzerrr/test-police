const db = require('./database');

db.get("SELECT * FROM questionnaires ORDER BY id DESC LIMIT 1", (err, row) => {
    if (err) console.error(err);
    else if (row) {
        console.log("=== Dernier Questionnaire en Base ===");
        console.log("ID:", row.id);
        console.log("Titre:", row.title);
        console.log("Temps:", row.time_limit_seconds);

        db.all("SELECT * FROM questions WHERE questionnaire_id = ?", [row.id], (err, questions) => {
            console.log(`Nombre de questions: ${questions.length}`);
            questions.forEach(q => {
                console.log(`- [${q.type}] ${q.text}`);
            });
        });
    } else {
        console.log("Aucun questionnaire trouvé.");
    }
});
