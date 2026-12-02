# Quick start (60 seconds)

## Just want to see the app?
Run the build, then open the single file:
```bash
npm run build
# open dist/AestheticIQ.html in any browser
```
(Or if you already have a built `dist/AestheticIQ.html`, just open it.)

## Want to edit it?
```bash
npm run dev        # http://localhost:4173
```
Edit anything in `src/js/` or `src/css/`, refresh the browser. When done:
```bash
npm run build      # regenerates dist/AestheticIQ.html
```

## Want the real CV backend?
```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000   # http://localhost:8000/docs
```

No Node? The front-end has **no runtime dependencies** — you can also just open
`src/index.html` through any static file server, or run the one included:
`node scripts/dev-server.js`.
