// Vercel entry point. Vercel's Express preset looks for a root index.ts that imports
// express and exports the app. Migrations and seeds run in the build step (vercel.json),
// not here, so a cold start only builds the app. src/index.ts stays the entry for
// Render, Docker and local runs.
import 'express';
import { createApp } from './src/app';

export = createApp();
