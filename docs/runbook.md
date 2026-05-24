# Runbook

## Local Services

Start infrastructure:

```bash
docker compose -f infra/docker/docker-compose.yml up postgres redis
```

Start the web app:

```bash
npm install
npm run dev:frontend
```

Start the API gateway:

```bash
npm run dev:api
```

Start the ML/AI service:

```bash
cd backend/ml-ai
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
