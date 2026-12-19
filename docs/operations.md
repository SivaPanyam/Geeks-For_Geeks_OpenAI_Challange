# Operations Guide

## Start

Install the locked dependencies with `npm ci`. Set `PORT` and a strong `ADMIN_KEY`, then run `npm start`. Place the service behind an HTTPS reverse proxy in any non-local environment.

## Backup and recovery

Back up `data/db.json` before deployments and before manual data corrections. Restore only while the service is stopped, validate JSON syntax, then run `npm test` before bringing the service back online.

## Monitoring

Monitor process uptime, HTTP 4xx/5xx rates, free disk space, and the size/validity of `data/db.json`. A malformed or concurrently overwritten JSON store can stop every API route that reads it.

## Production readiness gap

The JSON store has no transactional concurrency control. For multi-user or financial production use, migrate to a managed transactional database, add authentication and role authorization, introduce structured logs and backups, and keep secrets in the deployment platform.
