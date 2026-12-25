# NagarBook — Local Services & Area Directory

A mobile-first Progressive Web App (PWA) for saving important people in your city or town — plumbers, electricians, carpenters, AC technicians, mechanics, doctors, tutors, key makers, emergency contacts, and more — with full contact details, addresses, city/town filtering, user accounts, bookmarks, and past reviews.

## Tech Stack
- **Backend**: Zero-dependency Node.js 22 HTTP server + built-in SQLite (`node:sqlite`)
- **Auth**: Password hashing via `scrypt` (`timingSafeEqual`) + bearer session tokens stored in SQLite
- **Frontend**: Semantic HTML, handcrafted Vanilla CSS design system (light & dark mode), Vanilla JS, installable PWA (`manifest.json` + `sw.js`)

## Run Locally
```bash
cd nagarbook
npm start
```
Then open `http://localhost:3000`.

### Demo Account
- **Email**: `demo@nagarbook.in`
- **Password**: `demo1234`

## API Endpoints
- `POST /api/auth/register` — Create user account
- `POST /api/auth/login` — Sign in and receive session token
- `POST /api/auth/logout` — Revoke session token
- `GET /api/auth/me` — Current user, stats, and bookmark IDs
- `GET /api/cities` / `POST /api/cities` — City & town list + add city
- `GET /api/providers?city=&category=&q=&available=&sort=` — Search & filter directory
- `GET /api/providers/:id` — Full profile with past reviews
- `POST /api/providers` — Add a new contact (auth required)
- `PUT /api/providers/:id` — Edit contact (creator only)
- `DELETE /api/providers/:id` — Delete contact (creator only)
- `POST /api/providers/:id/reviews` — Post a review & rating (auth required)
- `GET /api/bookmarks` / `POST /api/bookmarks/:providerId` — Saved contacts (auth required)

## Next Steps for Mobile Stores & Cloud Hosting
- Install directly on iOS / Android home screen via Safari/Chrome **"Add to Home Screen"**.
- Wrap as native iOS/Android binaries using **Capacitor** or deploy to a cloud host with a persistent database (e.g., Cloud Run + Firestore or PostgreSQL) when ready to go public.
