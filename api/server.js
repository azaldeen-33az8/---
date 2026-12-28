// Vercel function: the login and admin API (/api/auth/*, /api/admin/*). Lessons are static files behind middleware.js.
import { createApp } from '../server/src/app.js';
import { createPool } from '../server/src/db.js';

export default createApp(createPool());
