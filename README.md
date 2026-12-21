# Krikbuzz Live

Production-oriented cricket data, AI intelligence, and realtime fan experience platform.

## Architecture

- **Frontend (`apps/web`)**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4
- **Backend (`apps/api`)**: Node.js, Express, TypeScript, Prisma, PostgreSQL, Redis (with in-memory fallback), WebSockets (`/ws`), JWT authentication
- **Shared (`packages/shared`)**: Cricsheet JSON types, competition configs, attribution metadata
- **Database (`packages/db`)**: Normalized PostgreSQL schema via Prisma
- **Data Pipeline (`scripts/`)**: Programmatic Cricsheet downloader, safe extractor, validator, idempotent importer, statistics engine, and data quality reporter

## Quick Start

1. Start PostgreSQL and Redis:
   ```bash
   docker compose up -d
   ```
2. Install dependencies and push schema:
   ```bash
   npm install
   npm run db:generate
   npm run db:push
   ```
3. Download, extract, validate, and import Cricsheet historical data:
   ```bash
   npm run data:download -- --competition ipl
   npm run data:extract -- --competition ipl
   npm run data:validate -- --competition ipl
   npm run data:import -- --competition ipl --limit 50
   npm run data:stats
   npm run data:report
   ```
4. Run API and Web in development:
   ```bash
   npm run dev
   ```

## Data Attribution

Historical match data is sourced from [Cricsheet](https://cricsheet.org/) under the [Open Data Commons Attribution License (ODC-By v1.0)](https://opendatacommons.org/licenses/by/1-0/).
