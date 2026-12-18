FROM node:22-alpine AS builder
WORKDIR /app

# Build frontend
COPY frontend/package*.json ./frontend/
RUN cd frontend && npm ci
COPY frontend ./frontend
RUN cd frontend && npm run build

# Build backend
COPY backend/package*.json ./backend/
RUN cd backend && npm ci
COPY backend ./backend
RUN cd backend && npm run build

# Production runtime
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production

COPY backend/package*.json ./backend/
RUN cd backend && npm ci --omit=dev

COPY --from=builder /app/backend/dist ./backend/dist
COPY --from=builder /app/backend/src/db/migrations ./backend/dist/db/migrations
COPY --from=builder /app/backend/src/db/seeds ./backend/dist/db/seeds
COPY --from=builder /app/frontend/dist ./frontend/dist

WORKDIR /app/backend
EXPOSE 4000
CMD ["node", "dist/index.js"]
