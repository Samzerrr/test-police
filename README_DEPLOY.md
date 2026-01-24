# Guide d'Installation et de Déploiement

Ce projet a été migré vers PostgreSQL pour être compatible avec des hébergeurs comme Render.

## 1. Installation Locale (Sur votre PC)

Pour faire fonctionner le site sur votre ordinateur :

1.  **Prérequis** :
    *   Node.js installé.
    *   PostgreSQL installé et en cours d'exécution.
2.  **Créer une base de données** :
    *   Ouvrez pgAdmin ou votre terminal et créez une DB vide (ex: `site_examen`).
3.  **Configurer l'environnement** :
    *   Créez un fichier `.env` à la racine (copiez `.env.example`).
    *   Mettez votre URL de connexion :
        `DATABASE_URL=postgres://postgres:password@localhost:5432/site_examen`
4.  **Lancer** :
    ```bash
    npm install
    npm run init-db  # Crée les tables et l'admin par défaut
    node seed_data.js # (Optionnel) Ajoute des données de test
    npm start
    ```
    *   Compte Admin par défaut : `admin` / `password123`

---

## 2. Hébergement Gratuit sur Render

Render est parfait pour héberger ce projet gratuitement.

### Étape A : Mettre le code sur GitHub
1.  Créez un compte sur GitHub.
2.  Créez un nouveau repository (privé ou public).
3.  Envoyez vos fichiers actuels sur ce repository.

### Étape B : Créer la Base de Données
1.  Aller sur [Render Dashboard](https://dashboard.render.com/).
2.  Cliquer sur **New +** -> **PostgreSQL**.
3.  Nom : `site-examen-db`.
4.  Database : Laisser par défaut ou mettre un nom.
5.  User : Laisser par défaut.
6.  Region : Choisir `Frankfurt` (plus proche).
7.  **Instance Type** : Choisir **Free**.
8.  Cliquer sur **Create Database**.
9.  Une fois créée, copiez l'**Internal Database URL** (ressemble à `postgres://user:pass@host/db`).

### Étape C : Créer le Site Web
1.  Sur le Dashboard Render, **New +** -> **Web Service**.
2.  Connectez votre compte GitHub et choisissez votre repository.
3.  **Runtime** : Node.
4.  **Build Command** : `npm install`
5.  **Start Command** : `npm start` (Cela lancera l'init puis le serveur).
6.  **Instance Type** : **Free**.
7.  **Environment Variables** (Section avancée) :
    *   Ajouter une variable `DATABASE_URL`.
    *   Coller l'**Internal Database URL** copiée à l'étape B.
    *   Ajouter `NODE_VERSION` avec la valeur `20`.
8.  Cliquer sur **Create Web Service**.

Votre site sera en ligne quelques minutes après !
