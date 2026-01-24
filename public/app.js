const app = {
    user: null, // can be user obj or { candidate: 'name', role: 'candidate' }

    init: async () => {
        // Check if logged in
        try {
            const res = await fetch('/api/me');
            if (res.ok) {
                const data = await res.json();
                app.user = data.user || { username: data.candidate, role: data.role };
                app.showDashboard();
            } else {
                app.showLogin();
            }
        } catch (e) {
            app.showLogin();
        }

        // Attach Login Listener if we are on login page
        const loginForm = document.getElementById('login-form');
        if (loginForm) {
            loginForm.addEventListener('submit', app.handleLogin);
        }
    },

    startCandidate: async (form) => {
        const name = form.name.value;
        try {
            const res = await fetch('/api/candidate-login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name })
            });
            if (res.ok) {
                window.location.href = 'dashboard.html';
            } else {
                alert("Erreur lors du démarrage.");
            }
        } catch (e) {
            alert("Erreur réseau");
        }
    },

    handleLogin: async (e) => {
        e.preventDefault();
        const username = e.target.username.value;
        const password = e.target.password.value;
        const errorDiv = document.getElementById('login-error');

        try {
            const res = await fetch('/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password })
            });

            if (res.ok) {
                window.location.href = 'dashboard.html';
            } else {
                const data = await res.json();
                errorDiv.innerText = data.error || 'Erreur de connexion';
            }
        } catch (err) {
            errorDiv.innerText = 'Erreur réseau';
        }
    },

    logout: async () => {
        await fetch('/api/logout', { method: 'POST' });
        window.location.href = 'index.html';
    },

    showLogin: () => {
        // If we are not on index.html, redirect
        if (!window.location.pathname.endsWith('index.html') && window.location.pathname !== '/') {
            window.location.href = 'index.html';
        }
    },

    showDashboard: async () => {
        // Logic to populate dashboard.html
        if (document.getElementById('questionnaire-list')) {
            app.loadQuestionnaires();
        }

        // Setup Greeting
        const usernameDisplay = document.getElementById('username-display');
        if (usernameDisplay && app.user) {
            const prefix = app.user.role === 'candidate' ? 'Candidat' : 'Officier';
            usernameDisplay.innerText = `${prefix} ${app.user.username || app.user.candidate}`;
        }

        // Show Admin controls
        if (app.user && app.user.role === 'admin') {
            const adminControls = document.getElementById('admin-controls');
            if (adminControls) adminControls.classList.remove('hidden');
        }

        // Show Results Link for Admin/Examiner
        if (app.user && (app.user.role === 'admin' || app.user.role === 'examinateur')) {
            const resultsLink = document.getElementById('nav-results');
            if (resultsLink) resultsLink.classList.remove('hidden');
        }
    },

    loadQuestionnaires: async () => {
        const listContainer = document.getElementById('questionnaire-list');
        listContainer.innerHTML = '<p>Chargement...</p>';

        try {
            const res = await fetch('/api/questionnaires');
            if (!res.ok) throw new Error('Failed to load');
            const data = await res.json();

            if (data.length === 0) {
                listContainer.innerHTML = '<p>Aucun questionnaire disponible.</p>';
                return;
            }

            listContainer.innerHTML = '';
            data.forEach(q => {
                const div = document.createElement('div');
                div.className = 'card';
                const isPublished = q.is_published === 1;
                div.innerHTML = `
                    <h3>${q.title}</h3>
                    <p>${q.description || ''}</p>
                    <p>Temps limite: ${q.time_limit_seconds > 0 ? q.time_limit_seconds + ' sec' : 'Aucun'}</p>
                    ${!isPublished && app.user.role !== 'admin' ? '<p style="color:orange">En attente de publication</p>' : ''}
                    
                    ${isPublished || app.user.role === 'admin' ?
                        `<button class="primary" onclick="window.location.href='quiz.html?id=${q.id}'">Commencer l'examen</button>` :
                        '<button class="secondary" disabled>Non disponible</button>'
                    }
                    
                    ${app.user.role === 'admin' ? `
                        <div style="margin-top:10px; border-top:1px solid #333; padding-top:10px;">
                            <small style="color:#666;">ID: ${q.id}</small> <br>
                            <span style="color:${isPublished ? 'lightgreen' : 'orange'}">Status: ${isPublished ? 'Publié' : 'Brouillon'}</span>
                            <div style="float:right;">
                                <button onclick="app.togglePublish(${q.id}, ${!isPublished})" style="border-color:${isPublished ? 'orange' : 'lightgreen'}; color:${isPublished ? 'orange' : 'lightgreen'}; padding:5px 10px; font-size:0.8rem; margin-right:5px;">
                                    ${isPublished ? 'Dépublier' : 'Publier'}
                                </button>
                                <button onclick="app.deleteQuestionnaire(${q.id})" style="color:red; border-color:red; padding:5px 10px; font-size:0.8rem;">Supprimer</button>
                            </div>
                        </div>
                    ` : ''}
                `;
                listContainer.appendChild(div);
            });
        } catch (e) {
            listContainer.innerHTML = '<p>Erreur lors du chargement des questionnaires.</p>';
        }
    },

    togglePublish: async (id, newState) => {
        try {
            const res = await fetch(`/api/questionnaires/${id}/publish`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ is_published: newState })
            });
            if (res.ok) {
                app.loadQuestionnaires();
            } else {
                alert("Erreur lors de la mise à jour.");
            }
        } catch (e) {
            alert("Erreur réseau");
        }
    },

    deleteQuestionnaire: async (id) => {
        if (!confirm("Êtes-vous sûr de vouloir supprimer ce questionnaire ? Cette action est irréversible et supprimera tous les résultats associés.")) return;

        try {
            const res = await fetch(`/api/questionnaires/${id}`, { method: 'DELETE' });
            if (res.ok) {
                alert("Questionnaire supprimé.");
                app.loadQuestionnaires();
            } else {
                alert("Erreur lors de la suppression.");
            }
        } catch (e) {
            alert("Erreur réseau.");
        }
    },

    createUser: async (form) => {
        const username = form.username.value;
        const password = form.password.value;
        const role = form.role.value;
        const msgSpan = document.getElementById('create-user-msg');

        try {
            const res = await fetch('/api/users', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password, role })
            });

            const data = await res.json();
            if (res.ok) {
                msgSpan.style.color = 'lightgreen';
                msgSpan.innerText = 'Utilisateur créé avec succès!';
                form.reset();
                setTimeout(() => { msgSpan.innerText = ''; }, 3000);
            } else {
                msgSpan.style.color = 'red';
                msgSpan.innerText = data.error || 'Erreur';
            }
        } catch (e) {
            msgSpan.style.color = 'red';
            msgSpan.innerText = 'Erreur réseau';
        }
    },

    // Quiz Logic
    currentQuiz: null,
    answers: {}, // map question_id -> { choice_id, answer_text }

    initQuiz: async () => {
        const urlParams = new URLSearchParams(window.location.search);
        const id = urlParams.get('id');
        if (!id) {
            alert("Aucun ID de questionnaire spécifié");
            window.location.href = 'dashboard.html';
            return;
        }

        try {
            const res = await fetch(`/api/questionnaires/${id}`);
            if (!res.ok) throw new Error('Error');
            app.currentQuiz = await res.json();
            app.renderQuiz();
            app.startTimer();
        } catch (e) {
            alert("Impossible de charger le questionnaire");
            window.location.href = 'dashboard.html';
        }
    },

    renderQuiz: () => {
        document.getElementById('quiz-title').innerText = app.currentQuiz.title;
        const container = document.getElementById('questions-container');
        container.innerHTML = '';

        app.currentQuiz.questions.forEach((q, index) => {
            const qDiv = document.createElement('div');
            qDiv.className = 'card question-block';
            qDiv.innerHTML = `<h4>Question ${index + 1}: ${q.text}</h4>`;

            if (q.type === 'qcm_unique' || q.type === 'qcm_multiple') {
                q.choices.forEach(c => {
                    const label = document.createElement('label');
                    label.className = 'choice-label';
                    // Using radio for both for simplicity in this MVP unless multiple is strict
                    const inputType = q.type === 'qcm_multiple' ? 'checkbox' : 'radio';
                    label.innerHTML = `
                        <input type="${inputType}" name="q_${q.id}" value="${c.id}" onchange="app.recordAnswer(${q.id}, '${q.type}', this)">
                        ${c.text}
                    `;
                    qDiv.appendChild(label);
                });
            } else if (q.type === 'open' || q.type === 'custom') {
                qDiv.innerHTML += `
                    <textarea rows="3" onchange="app.recordAnswer(${q.id}, '${q.type}', this)"></textarea>
                `;
            }

            container.appendChild(qDiv);
        });
    },

    recordAnswer: (qId, type, inputElement) => {
        if (!app.answers[qId]) app.answers[qId] = {};

        if (type === 'qcm_unique') {
            app.answers[qId] = { question_id: qId, choice_id: inputElement.value };
        } else if (type === 'qcm_multiple') {
            // Basic handling: just taking the last checked one for MVP submission structure 
            // OR (Better) we need to update the structure to handle array logic.
            // Given the Submit API expects single choice_id per response row in this MVP iteration:
            // I will stick to single Choice for simplicity.
            app.answers[qId] = { question_id: qId, choice_id: inputElement.value };
        } else {
            app.answers[qId] = { question_id: qId, answer_text: inputElement.value };
        }
    },

    startTimer: () => {
        if (!app.currentQuiz.time_limit_seconds || app.currentQuiz.time_limit_seconds === 0) return;

        let timeLeft = app.currentQuiz.time_limit_seconds;
        const timerDisplay = document.getElementById('timer-display');

        const interval = setInterval(() => {
            timeLeft--;
            const minutes = Math.floor(timeLeft / 60);
            const seconds = timeLeft % 60;
            timerDisplay.innerText = `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;

            if (timeLeft <= 0) {
                clearInterval(interval);
                alert("Temps écoulé! Envoi des réponses...");
                app.submitQuiz();
            }
        }, 1000);
    },

    submitQuiz: async () => {
        const payload = {
            questionnaire_id: app.currentQuiz.id,
            answers: Object.values(app.answers)
        };

        try {
            const res = await fetch('/api/submit', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            // Changed as requested: No pop-up with score.
            if (res.ok) {
                window.location.href = 'dashboard.html';
            } else {
                alert("Erreur lors de l'envoi");
            }
        } catch (e) {
            alert("Erreur lors de l'envoi");
        }
    },

    // Results logic
    initResults: async () => {
        const container = document.getElementById('results-container');
        try {
            const res = await fetch('/api/results');
            if (!res.ok) throw new Error("Unauthorized");
            const data = await res.json();

            let html = '<table style="width:100%; text-align:left; border-collapse:collapse;">';
            html += '<tr><th>Agent/Candidat</th><th>Examen</th><th>Score</th><th>Date</th><th>Action</th></tr>';
            data.forEach(row => {
                html += `<tr>
                <td style="padding:10px;border-bottom:1px solid #333">${row.identity || 'Inconnu'}</td>
                <td style="padding:10px;border-bottom:1px solid #333">${row.questionnaire_title}</td>
                <td style="padding:10px;border-bottom:1px solid #333">${row.score}</td>
                <td style="padding:10px;border-bottom:1px solid #333">${new Date(row.start_time).toLocaleString()}</td>
                <td style="padding:10px;border-bottom:1px solid #333">
                    <button style="padding:5px 10px; font-size:0.8rem;" onclick="app.viewSubmissionDetails(${row.id})">Détails</button>
                </td>
               </tr>`;
            });
            html += '</table>';
            html += '<div id="details-view" class="card hidden" style="margin-top:20px; border:1px solid gold;"></div>';
            container.innerHTML = html;
        } catch (e) {
            container.innerHTML = "Impossible de charger les résultats.";
        }
    },

    // --- Dynamic Questionnaire Creation Logic ---

    addQuestionField: () => {
        const list = document.getElementById('new-questions-list');
        const qIdx = list.children.length;
        const div = document.createElement('div');
        div.className = 'question-block card';
        div.style.backgroundColor = '#172a45';
        div.setAttribute('data-q-idx', qIdx);

        div.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center;">
                <h4>Question #${qIdx + 1}</h4>
                <button type="button" onclick="app.removeElement(this.parentElement.parentElement)" style="color:red; border-color:red;">Supprimer</button>
            </div>
            <input type="text" class="q-text" placeholder="Intitulé de la question" required>
            <input type="number" class="q-points" placeholder="Points" value="1" style="width:100px;">
            <select class="q-type" onchange="app.toggleChoices(this, ${qIdx})">
                <option value="qcm_unique">QCM (Choix Unique)</option>
                <option value="qcm_multiple">QCM (Choix Multiples)</option>
                <option value="open">Question Ouverte</option>
                <option value="custom">Autre</option>
            </select>
            
            <div class="choices-container" id="choices-container-${qIdx}">
                <label>Réponses possibles :</label>
                <div class="choices-list"></div>
                <button type="button" onclick="app.addChoiceField(${qIdx})">+ Choix</button>
            </div>
        `;
        list.appendChild(div);
        // Add default choice for QCM
        app.addChoiceField(qIdx);
        app.addChoiceField(qIdx);
    },

    toggleChoices: (select, qIdx) => {
        const container = document.getElementById(`choices-container-${qIdx}`);
        if (select.value === 'open' || select.value === 'custom') {
            container.classList.add('hidden');
        } else {
            container.classList.remove('hidden');
        }
    },

    addChoiceField: (qIdx) => {
        const container = document.querySelector(`#choices-container-${qIdx} .choices-list`);
        const div = document.createElement('div');
        div.style.display = 'flex';
        div.style.gap = '10px';
        div.style.marginBottom = '5px';
        div.innerHTML = `
            <input type="text" class="c-text" placeholder="Réponse" required>
            <label style="display:flex; align-items:center;">
                <input type="checkbox" class="c-correct"> Correct ?
            </label>
            <button type="button" onclick="app.removeElement(this.parentElement)">X</button>
        `;
        container.appendChild(div);
    },

    removeElement: (el) => {
        el.remove();
    },

    submitNewQuestionnaire: async (form) => {
        const title = form.title.value;
        const description = form.description.value;
        const time_limit_seconds = parseInt(form.time_limit.value) || 0;

        // Gather questions
        const questions = [];
        const qBlocks = document.querySelectorAll('#new-questions-list .question-block');

        qBlocks.forEach(block => {
            const text = block.querySelector('.q-text').value;
            const points = parseInt(block.querySelector('.q-points').value) || 1;
            const type = block.querySelector('.q-type').value;

            const qObj = { text, type, points, choices: [] };

            if (type === 'qcm_unique' || type === 'qcm_multiple') {
                const cBlocks = block.querySelectorAll('.choices-list > div');
                cBlocks.forEach(cBlock => {
                    const cText = cBlock.querySelector('.c-text').value;
                    const cCorrect = cBlock.querySelector('.c-correct').checked;
                    qObj.choices.push({ text: cText, is_correct: cCorrect });
                });
            }
            questions.push(qObj);
        });

        try {
            const res = await fetch('/api/questionnaires', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ title, description, time_limit_seconds, questions })
            });

            if (res.ok) {
                alert('Questionnaire créé avec succès !');
                form.reset();
                document.getElementById('new-questions-list').innerHTML = '';
                document.getElementById('create-quiz-form-container').classList.add('hidden');
                app.loadQuestionnaires();
            } else {
                alert('Erreur lors de la création');
            }
        } catch (e) {
            alert('Erreur réseau');
        }
    },

    viewSubmissionDetails: async (submissionId) => {
        const detailsDiv = document.getElementById('details-view');
        detailsDiv.innerHTML = 'Chargement...';
        detailsDiv.classList.remove('hidden');
        detailsDiv.scrollIntoView({ behavior: 'smooth' });

        try {
            const res = await fetch(`/api/submissions/${submissionId}`);
            if (!res.ok) throw new Error("Err");
            const details = await res.json();

            let html = `<h3>Détails de la soumission #${submissionId}</h3>`;
            details.forEach(row => {
                html += `<div style="margin-bottom:15px; border-bottom:1px solid #444; padding-bottom:10px;">
                    <strong>Q: ${row.question_text}</strong> <small>(${row.question_type})</small><br>`;

                if (row.question_type === 'qcm_unique' || row.question_type === 'qcm_multiple') {
                    html += `Reponse: ${row.choice_text} ${row.choice_is_correct ? '<span style="color:green">✔</span>' : '<span style="color:red">✘</span>'}`;
                } else {
                    html += `Reponse: <em>${row.answer_text || '(Vide)'}</em>`;
                }
                html += `</div>`;
            });
            html += `<button onclick="document.getElementById('details-view').classList.add('hidden')">Fermer</button>`;
            detailsDiv.innerHTML = html;
        } catch (e) {
            detailsDiv.innerHTML = "Erreur lors du chargement des détails.";
        }
    }
};

// Auto init based on page
document.addEventListener('DOMContentLoaded', () => {
    app.init();
    if (window.location.pathname.endsWith('quiz.html')) {
        app.initQuiz();
    }
    if (window.location.pathname.endsWith('results.html')) {
        app.initResults();
    }
});
