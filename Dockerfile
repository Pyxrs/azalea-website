# Azalea website: Bun server (server/) + Svelte page built by Vite (web/ -> dist/).
FROM oven/bun:1.5.0-slim AS build
WORKDIR /src
COPY package.json bun.lock bunfig.toml ./
RUN bun install --frozen-lockfile --production
COPY web ./web
RUN bun run build && chmod -R a+rX dist

FROM oven/bun:1.5.0-slim
WORKDIR /app
COPY server ./server
COPY --from=build /src/dist ./dist
ENV AZALEA_DIST=/app/dist PORT=8080
EXPOSE 8080
HEALTHCHECK --interval=60s --timeout=5s --start-period=60s \
  CMD ["bun", "-e", "const r = await fetch('http://127.0.0.1:8080/healthz'); if (!r.ok) process.exit(1)"]
ENTRYPOINT ["bun", "--no-install", "/app/server/main.ts"]
