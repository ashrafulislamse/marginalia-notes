# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim

# better-sqlite3 ships prebuilt binaries, but keep the toolchain so a source
# build still works on platforms without a matching prebuild.
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json* ./
COPY server/package.json server/package.json
COPY web/package.json web/package.json
RUN npm install

COPY . .

# Build the Vue SPA into web/dist; the Express server serves that folder.
RUN npm run build

ENV NODE_ENV=production
ENV PORT=3000
ENV DB_FILE=/app/data/notes.db

RUN mkdir -p /app/data
EXPOSE 3000

CMD ["npm", "start"]
