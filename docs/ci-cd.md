# CI and deployment

Every push and pull request runs syntax checks, a production dependency audit, Compose validation, migrations, the anonymized seed, and the complete test suite against an isolated PostgreSQL 17 service. The workflow runs with read-only repository permissions and does not expose deployment secrets to pull requests.

Production deployment is a separate job in the same workflow. It runs only when manually dispatched on `main`, after the checks pass. Configure the GitHub `production` environment with required reviewers and restrict deployment branches to `main`. Add `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` as environment secrets. Use a newly issued, narrowly scoped Vercel token; never store tokens in source, workflow inputs, or logs.

Configure `DATABASE_URL` (Supabase transaction pooler), `ADMIN_KEY`, and `NODE_ENV=production` in Vercel's production environment. `DIRECT_URL` is for separately controlled migration and seed operations; Supabase API keys do not substitute for database connection strings. Avoid putting initial admin credentials in Vercel unless explicitly needed there. Run migrations separately with a reviewed backup and `DIRECT_URL`; deploys do not migrate or seed production automatically.

After setup, select **Actions → Test → Run workflow**, choose `main`, and confirm the protected environment approval. The job pulls production project settings, builds, and deploys the prebuilt output. Verify `/health` and `/ready` on the deployment. If Vercel Git integration already deploys `main` automatically, configure it to prevent parallel, ungated production deployments before relying on this workflow. Roll back using Vercel's deployment controls and follow the database recovery procedure in [operations.md](operations.md).

This pipeline is a foundation, not a substitute for branch protection, secret rotation, production monitoring, offsite backup and restore drills, login rate limiting, and security review.
