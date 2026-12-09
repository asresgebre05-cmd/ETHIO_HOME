# Linux installation

Install Python 3.12+, Node.js 22+, npm, PostgreSQL 16+, and (for Android) Flutter plus Java 17 and Android command-line tools.

```sh
python3 -m pip install -r backend/requirements.txt
cd backend
python3 manage.py migrate
python3 manage.py createsuperuser
python3 manage.py runserver
```

In a second terminal:

```sh
cd website
npm ci
VITE_API_URL=http://localhost:8000/api npm run dev
```

To run containers, copy `.env.example` to `.env`, set generated secrets, install Docker Compose, then run `docker compose up --build`. Use HTTPS in deployment.
