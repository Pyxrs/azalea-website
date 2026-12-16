# Azalea website: Deno server (server/) + Svelte page built by Vite (web/ -> dist/).
FROM denoland/deno:debian-2.9.9 AS build
WORKDIR /src
COPY deno.json ./
COPY web ./web
RUN deno install && deno task build && chmod -R a+rX dist

FROM denoland/deno:debian-2.9.9
WORKDIR /app
COPY server ./server
RUN deno cache server/main.ts
COPY --from=build /src/dist ./dist
ENV DENO_DIR=/deno-dir AZALEA_DIST=/app/dist PORT=8080
EXPOSE 8080
HEALTHCHECK --interval=60s --timeout=5s --start-period=60s \
  CMD ["deno", "eval", "const r = await fetch('http://127.0.0.1:8080/healthz'); if (!r.ok) Deno.exit(1)"]
ENTRYPOINT ["deno", "run", "--allow-net", "--allow-read", "--allow-write=/data", "--allow-env", "--allow-sys=hostname", "/app/server/main.ts"]
