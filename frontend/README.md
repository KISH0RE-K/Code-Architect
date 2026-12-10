# Code Architect Frontend
Professional modular React + Vite frontend.

## Structure
- `src/App.jsx` — routes and authentication guard
- `src/layout/` — sidebar and application shell
- `src/components/` — reusable UI components
- `src/pages/` — individual pages
- `src/context/` — shared authentication/project state
- `src/services/api.js` — backend API functions
- `src/styles/` — global styles

## Run
1. `npm install`
2. Copy `.env.example` to `.env`
3. `npm run dev`
4. Open http://localhost:5173

Backend base URL defaults to `http://localhost:1234/api`.
Check `src/services/api.js` and adjust endpoint paths to match your Spring Boot controllers.
