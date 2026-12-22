<a id="top"></a>

<h1 align="center">site-status</h1>
<p align="center">A public status page for the sites I run.</p>

<p align="center">
  <a href="https://github.com/Jevoel16/site-status/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/Jevoel16/site-status/ci.yml?branch=main&label=CI&style=flat"></a>
  <img alt="Version 0.1.0" src="https://img.shields.io/badge/version-0.1.0-blue?style=flat">
  <img alt="Node.js 26" src="https://img.shields.io/badge/Node.js-26-blue?style=flat">
  <img alt="MySQL 8" src="https://img.shields.io/badge/MySQL-8-blue?style=flat">
</p>

![Status page with sample data: GPA Calculator is down, the other sites have 60 days of history](docs/images/hero.png)

<p align="center">
  <a href="#about">About</a> · <a href="#screenshots">Screenshots</a> · <a href="#features">Features</a> · <a href="#tech-stack">Tech Stack</a> · <a href="#architecture">Architecture</a> · <a href="#getting-started">Getting Started</a> · <a href="#configuration">Configuration</a>
</p>

---

## About

site-status requests each of my live sites every 10 minutes, records what came back, and shows the result on one public page. A site counts as down only after two failed checks in a row, and the page also says when its own checker has stopped. The choices behind it are in [docs/decisions.md](docs/decisions.md).

## Screenshots

The data in these is made up with `npm run db:sample`.

<details><summary><b>Screenshots</b></summary>
<table>
<tr>
<td width="50%" align="center"><b>All sites up, dark</b><br><a href="docs/images/all-up.png"><img src="docs/images/all-up.png" width="100%" alt="Dark page with the headline All 7 sites are up"></a></td>
<td width="50%" align="center"><b>Phone</b><br><a href="docs/images/phone.png"><img src="docs/images/phone.png" width="100%" alt="Status page at phone width with one site down"></a></td>
</tr>
<tr>
<td width="50%" align="center"><b>The checker has stopped</b><br><a href="docs/images/stale.png"><img src="docs/images/stale.png" width="100%" alt="Page headed No fresh data, with each site shown as Was up"></a></td>
<td width="50%" align="center"><b>Before the first check</b><br><a href="docs/images/no-data.png"><img src="docs/images/no-data.png" width="100%" alt="Page headed No checks yet"></a></td>
</tr>
</table>
</details>

## Features

- Current state of every site, with response time and 60 days of uptime
- One failed check never counts as an outage. It takes two in a row
- Each outage is recorded with its start, end and cause
- The page says so when the checker itself has stopped, so old data never passes as current
- Works by keyboard and screen reader, in light and dark

## Tech Stack

| Layer    | Tools                                                 |
| -------- | ----------------------------------------------------- |
| Page     | HTML rendered on the server, plain CSS                |
| Server   | Node.js 26.13.1, TypeScript 6.0.3                     |
| Database | MySQL 8.0 locally, TiDB when deployed (mysql2 3.27.0) |
| Schedule | GitHub Actions                                        |

## Architecture

```mermaid
flowchart LR
  Actions[GitHub Actions, every 10 min] --> Checker
  Checker -->|GET| Sites[Monitored sites]
  Checker --> Machine[State machine] --> DB[(MySQL)]
  Browser --> Page[Status page] --> DB
```

The checker and the page never call each other. They only share the database. The states are listed in [docs/state-machines.md](docs/state-machines.md).

## Getting Started

Needs Node.js 26 and MySQL 8, with the databases from [docs/local-setup.md](docs/local-setup.md) and the Local block of `.env.example` saved as `.env`.

```bash
npm install
npm run dev
```

Open http://localhost:3020. `npm run check` runs the checker once, and `npm run db:sample` replaces the local data with 60 made-up days.

## Configuration

The monitored sites and the timings are in [src/sites.ts](src/sites.ts). Everything else is an environment variable, listed in `.env.example`.

<details><summary><b>Environment variables</b></summary>

| Key                 | Used by          | What it is                                                      |
| ------------------- | ---------------- | --------------------------------------------------------------- |
| `DATABASE_URL`      | page and checker | `mysql://user:password@host:port/database`                      |
| `DATABASE_TLS`      | page and checker | `true` for TiDB, `false` for local MySQL                        |
| `SITE_URL`          | page             | Public address of this page, for the canonical link and sitemap |
| `PORT`              | page, locally    | Defaults to 3020                                                |
| `TEST_DATABASE_URL` | tests            | A database the tests may empty. Its name must end in `_test`    |

</details>

<details><summary><b>Scripts</b></summary>

| Script                                | What it does                                     |
| ------------------------------------- | ------------------------------------------------ |
| `npm run dev`                         | Creates the tables if needed and starts the page |
| `npm run check`                       | Checks every site once                           |
| `npm run db:sample`                   | Replaces local data with sample history          |
| `npm test`                            | Runs the tests                                   |
| `npm run build` and `npm start`       | Compiles to `dist/` and runs it                  |
| `npm run lint`, `typecheck`, `format` | Code checks                                      |

</details>

<p align="right"><a href="#top">Back to top</a></p>
