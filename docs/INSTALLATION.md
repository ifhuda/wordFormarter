# Installation guide

## Requirements
- Node.js **20.9+** (22 LTS recommended) and npm 10+
- Optional: Docker 24+ for container deployment
- Optional (verification only): LibreOffice and Python 3 with `python-docx`, to open exported test files from the command line

## Local install

```bash
git clone https://github.com/<you>/smart-word-formatter.git
cd smart-word-formatter
cp .env.example .env.local     # adjust limits if needed
npm install
npm run dev                    # http://localhost:3000
```

Production build without Docker:

```bash
npm run build
npm start                      # http://localhost:3000
```

## Docker

```bash
docker compose up -d --build   # http://localhost:3000
# or
docker build -t smart-word-formatter .
docker run -p 3000:3000 -e API_KEY=change-me smart-word-formatter
```

The image runs the tests during the build, so a broken engine fails the image build. It runs as a non-root user with a read-only filesystem (compose), and exposes `GET /api/health` for health checks.

## Verify the install

```bash
curl http://localhost:3000/api/health
curl -F file=@some.docx http://localhost:3000/api/analyze | head -c 400
```

Then open the app, click **Try sample document**, and download the formatted result.
