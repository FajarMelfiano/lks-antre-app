# Antre — frontend

Static dashboard (HTML, CSS, vanilla JavaScript) served by nginx on port **80**. The page calls the backend with relative paths only (`/api/...` and `/api/notify/...`), so it needs **no environment variables**: the Application Load Balancer routes the requests to the right service.

- Health check path: `/` (returns `index.html`, HTTP 200)
- Container port: `80/TCP`
