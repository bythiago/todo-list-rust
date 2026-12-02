# syntax=docker/dockerfile:1

ARG RUST_VERSION=1.99
ARG NODE_VERSION=24

FROM node:${NODE_VERSION}-bookworm-slim AS frontend

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY resources ./resources
COPY public ./public
COPY vite.config.ts tsconfig.json ./
RUN npm run build

FROM rust:${RUST_VERSION}-slim-bookworm AS builder

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends build-essential cmake pkg-config libssl-dev \
    && rm -rf /var/lib/apt/lists/*

COPY Cargo.* build.rs ./
COPY src ./src
COPY database ./database

RUN cargo build --release \
    && install -Dm755 "target/release/$(grep -m1 '^name = ' Cargo.toml | cut -d'"' -f2)" /usr/local/bin/app

FROM debian:bookworm-slim AS runtime

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl libssl3 tzdata \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --create-home --uid 1000 laravel

WORKDIR /var/www/html

COPY --from=builder /usr/local/bin/app /usr/local/bin/app
COPY --from=frontend /app/public ./public
COPY resources/views ./resources/views

RUN mkdir -p storage/app/private storage/app/public storage/logs \
    && chown -R laravel:laravel storage

USER laravel

ENV APP_ENV=production \
    APP_DEBUG=false \
    SERVER_HOST=0.0.0.0 \
    SERVER_PORT=8000

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD curl -fsS http://127.0.0.1:8000/up || exit 1

ENTRYPOINT ["app"]
