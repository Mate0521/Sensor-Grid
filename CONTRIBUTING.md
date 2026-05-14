# Contributing to Sensor Grid

## Development Setup

1. Clone the repo
2. Install Docker Desktop
3. Run `docker compose up --build -d`

## Project Structure

```
sensor-grid/
├── agent/          # Python sensor simulation
├── client/         # React frontend (Vite)
├── server/         # Node.js API + WebSocket
├── monitoring/     # Grafana + Prometheus config
├── docker-compose.yml
└── Dockerfile
```

## Code Style

- JavaScript: Standard style, 2-space indent
- Python: PEP 8, 4-space indent
- Use `.editorconfig` for consistent formatting

## Commit Messages

Use conventional commits:
- `feat:` new feature
- `fix:` bug fix
- `docs:` documentation
- `chore:` maintenance
- `refactor:` code restructuring

## PR Process

1. Fork the repo
2. Create a feature branch
3. Submit a PR with description of changes
