# ShowTime - Book My Show Style Full Stack App

Node.js, Express.js, MongoDB/Mongoose, JWT + bcrypt, RBAC, Nodemailer, Socket.IO, EventEmitter.

## Quick start

```
npm install
npm run seed
npm start
```

Open http://localhost:5000

Seed accounts
- Admin: admin@showtime.com / Admin@123
- User: user@showtime.com / User@123

## Environment variables

| Key | Purpose |
|---|---|
| PORT | Server port (local only) |
| MONGO_URI | MongoDB connection string (use MongoDB Atlas for Vercel) |
| JWT_SECRET / JWT_EXPIRES_IN | JWT signing |
| EMAIL_USER / EMAIL_PASS | Gmail address and app password for booking emails. Leave blank to print emails in the console |
| ADMIN_EMAIL / ADMIN_PASSWORD | Seeded admin account |

Gmail app password: Google Account > Security > 2-Step Verification > App passwords.

## Folder structure

```
server.js            local server with Socket.IO
api/index.js         Vercel serverless entry
vercel.json
src/
  app.js, seed.js
  config/db.js
  models/            User, Show, Booking, Message
  middleware/        auth.js (protect, authorize), error.js
  controllers/       auth, show, booking
  routes/            auth, shows, bookings
  sockets/           Socket.IO server
  utils/             events (EventEmitter bus), mailer, helpers
public/              index.html, style.css, app.js
```

## REST API

Protected routes need `Authorization: Bearer <token>`

| Method | Endpoint | Access | Description |
|---|---|---|---|
| POST | /api/auth/signup | Public | Register (role is always `user`) |
| POST | /api/auth/login | Public | Login, returns JWT |
| GET | /api/auth/me | Auth | Current user |
| GET | /api/shows | Public | List (q, city, category, page, limit, past) |
| GET | /api/shows/:id | Public | Show details |
| POST | /api/shows | Admin | Create show |
| PUT | /api/shows/:id | Admin | Update show |
| DELETE | /api/shows/:id | Admin | Delete show and cancel its bookings |
| GET | /api/shows/:id/messages | Public | Last 30 chat messages |
| POST | /api/shows/:id/messages | Auth | Post a chat message |
| POST | /api/bookings | Auth | Book seats `{ "showId": "...", "seats": [1,2] }` |
| GET | /api/bookings/mine | Auth | My bookings |
| GET | /api/bookings | Admin | All bookings |
| PATCH | /api/bookings/:id/cancel | Owner/Admin | Cancel and release seats |
| GET | /api/health | Public | Health check |

## Real-time

Controllers emit events on a shared EventEmitter (`src/utils/events.js`); the Socket.IO layer broadcasts them.

Server to client: `seats:updated`, `booking:status`, `admin:booking`, `chat:history`, `chat:message`, `presence`, `show:deleted`.
Client to server: `show:join`, `show:leave`, `chat:send`.

Vercel runs serverless functions, which cannot keep WebSocket connections open. When Socket.IO is unavailable, the browser automatically falls back to polling every 5 seconds (seat map and chat via the REST endpoints). For the live WebSocket demo, run `npm start` locally or host on Render/Railway.

## Deploy to Vercel

1. Create a free MongoDB Atlas cluster, allow access from anywhere (0.0.0.0/0) and copy the connection string.
2. Run `npm run seed` locally with `MONGO_URI` set to the Atlas string to load sample data.
3. Push the project to GitHub (`.env` is git-ignored).
4. In Vercel choose Add New > Project, import the repo, keep the defaults.
5. Add environment variables: `MONGO_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `EMAIL_USER`, `EMAIL_PASS`.
6. Deploy.

## Design notes for viva

- Double-booking prevention: one atomic `findOneAndUpdate` with `$nin` on `bookedSeats`.
- RBAC: `protect` verifies the JWT, `authorize('admin')` checks the role. Signup ignores any `role` in the body.
- Request flow: route > `protect`/`authorize` > controller > model > EventEmitter > Socket.IO, then Nodemailer.
- Password hashing uses bcryptjs, a pure JavaScript bcrypt that installs cleanly on Vercel.
