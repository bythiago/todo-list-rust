# Todo List — Laravel for Rust

A small full-stack todo list built with [Laravel for Rust](https://laravel.com/rust/docs), Inertia v3, React 19, TypeScript, Tailwind CSS v4, PostgreSQL, and Redis.

The goal of this repository is to demonstrate the framework's core workflow in a real feature: migrations, typed models, request validation, resource handlers, Inertia pages, and feature tests.

## Features

- List all tasks.
- Add a task with validation.
- Mark a task as completed or reopen it.
- Delete a task.
- See how many tasks are still open.
- Responsive UI with a typed React/Inertia page.
- Automated feature tests covering the full request/database flow.
- Docker Compose stack with PostgreSQL, Redis, migrations, a queue worker, and a scheduler.

## Tech stack

| Layer | Technology |
| --- | --- |
| Backend | Rust + Laravel for Rust `0.1` |
| Frontend | Inertia v3 + React 19 + TypeScript |
| Styling | Tailwind CSS v4 |
| Database | PostgreSQL 17 |
| Cache / queues | Redis 7 |
| Build | Cargo + Vite Plus |
| Containers | Docker + Docker Compose |

## Getting started with Docker

```shell
docker compose up --build
```

The application is available at <http://localhost:8000>. The todo list is at <http://localhost:8000/todos>.

The Compose stack starts:

- `app` — the application server on port `8000`;
- `migrate` — runs migrations once before the app starts;
- `queue` — processes queued jobs;
- `scheduler` — runs scheduled tasks;
- `db` — PostgreSQL;
- `redis` — cache and queue backend.

Useful commands:

```shell
docker compose logs -f app
docker compose run --rm migrate
docker compose run --rm app inspire
docker compose down
```

For production, set `APP_ENV=production`, `APP_DEBUG=false`, a unique `APP_KEY`, a real `APP_URL`, and real database credentials instead of relying on the Compose defaults.

## Local development

Requirements: Rust `1.99`, Node.js `22.18+` or `24.11+`, and PostgreSQL.

```shell
cp .env.example .env
cargo run -- key:generate
cargo run -- migrate
npm install
npm run dev
```

`npm run dev` starts the Rust server, the queue worker, and Vite together.

## Tests and checks

The feature tests use PostgreSQL and `refresh_database`, so configure `DATABASE_URL` (or a `.env.testing`) before running them.

```shell
cargo test
cargo test todos
cargo clippy --all-targets
cargo fmt --check
```

Frontend checks:

```shell
npm run types:check
npm run check
npm run build
```

## Routes

| Method | URI | Action |
| --- | --- | --- |
| `GET` | `/todos` | List tasks |
| `POST` | `/todos` | Create a task |
| `PATCH` | `/todos/{todo}` | Complete or reopen a task |
| `DELETE` | `/todos/{todo}` | Delete a task |

## Project structure

```text
database/migrations/0001_01_01_000003_create_todos_table.rs
src/models/todo.rs
src/http/handlers/todos.rs
src/routes/web.rs
resources/js/pages/Todos/Index.tsx
tests/todos.rs
```

## Study guide

The step-by-step guide (in Brazilian Portuguese) explains the migration, model, validation, handlers, route model binding, Inertia page, and tests:

- [docs/todo-list.md](docs/todo-list.md)

## Scope

This is a public, global todo list: tasks are not linked to users and there is no authentication. The study guide includes suggestions for evolving it into a per-user list, adding editing and filters, and handling due dates.

## Repository

<https://github.com/bythiago/todo-list-rust>

## License

This project is open-sourced software licensed under the [MIT license](LICENSE.md).
