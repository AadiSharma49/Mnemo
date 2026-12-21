# Deploying Mnemo

## Environment variables

Copy `.env.example` and set real values. Production also needs:

- `ENCRYPTION_SECRET`: generate a new one for production and never change it,
  or saved user API keys become unreadable.
- `NEXT_PUBLIC_SITE_URL` and `NEXT_PUBLIC_APP_URL`: your real domain.
- Production Clerk keys.

## Database

Schema changes are versioned in `prisma/migrations/` and applied with
`npm run db:deploy`. The deploy does **not** run it: a build that can't reach the
database would block the whole site. Run it yourself from your computer (it
uses the `DATABASE_URL` in `.env`) **before** deploying a change that adds a
migration:

```bash
npm run db:deploy
```

To run it automatically instead, add `npm run db:deploy &&` back to
`buildCommand` in `vercel.json`, or run it from CI with a `DATABASE_URL` secret.

**New, empty database:** nothing extra to do.

**Database created earlier with `prisma db push`:** tell Prisma once which part
already exists, then apply the rest:

```bash
npx prisma migrate resolve --applied 0_init
npm run db:deploy
```

The first command only records `0_init` as done; it changes none of your tables.
Until you run it, `db:deploy` stops with error `P3005` and changes nothing.

**Changing the schema:** edit `prisma/schema.prisma`, then add a new folder under
`prisma/migrations/` containing the SQL. Preview that SQL with:

```bash
npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --script
```

Read it before committing. The search index (`1_vector_index`) is hand-written,
so remove any statement that would drop it. Don't use `prisma db push` any more:
it drops that index.

## Public "try it" page

Off unless `PUBLIC_TRY_ENABLED="true"`. It spends your AI key, so set a spending
limit with your AI provider too.
