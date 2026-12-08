# Deploy to Cloud Run

This runbook deploys the frontend to Cloud Run with Cloud SQL for PostgreSQL. It works in an empty project: set the variables in step 1 and run each block in order from `frontend/`. Secret values come from the shell and are never written to files.

```mermaid
flowchart LR
  A[Build and push images] --> B[Run migrate job]
  B -->|success| C[Deploy service]
  B -->|failure| D[Stop: traffic stays on the old revision]
```

## 1. Settings

Needs the gcloud CLI, Docker and Node 24. Sign in once with `gcloud auth login`.

```sh
export PROJECT_ID=qwiklabs-gcp-00-1216275f54af   # the project to deploy to
export REGION=us-central1
export REPO=careatlas                            # Artifact Registry repository
export INSTANCE=careatlas-db                      # Cloud SQL instance
export SERVICE=careatlas-web                     # Cloud Run service
export JOB=careatlas-web-migrate                 # Cloud Run job
export SA_NAME=careatlas-web                     # service account

gcloud config set project "$PROJECT_ID"
export PROJECT_NUMBER=$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')
export SA="$SA_NAME@$PROJECT_ID.iam.gserviceaccount.com"
export CONNECTION="$PROJECT_ID:$REGION:$INSTANCE"
export REGISTRY="$REGION-docker.pkg.dev/$PROJECT_ID/$REPO"
export SERVICE_URL="https://$SERVICE-$PROJECT_NUMBER.$REGION.run.app"
export TAG=$(git rev-parse --short HEAD)
```

## 2. Preflight

Check that the account can create what follows, then enable the APIs. Stop if any API fails to enable.

```sh
gcloud projects get-iam-policy "$PROJECT_ID" \
  --flatten='bindings[].members' \
  --filter="bindings.members:user:$(gcloud config get-value account)" \
  --format='value(bindings.role)'
gcloud services enable run.googleapis.com sqladmin.googleapis.com \
  secretmanager.googleapis.com artifactregistry.googleapis.com iam.googleapis.com
```

## 3. One-time setup

### Artifact Registry

```sh
gcloud artifacts repositories create "$REPO" --repository-format=docker --location="$REGION"
gcloud auth configure-docker "$REGION-docker.pkg.dev" --quiet
```

### Cloud SQL

PostgreSQL 17 defaults to the Enterprise Plus edition, which has no shared-core tier, so the edition is set explicitly. Creating the instance takes about 10 minutes.

```sh
gcloud sql instances create "$INSTANCE" --database-version=POSTGRES_17 \
  --edition=enterprise --tier=db-f1-micro --region="$REGION" \
  --backup-start-time=08:00
gcloud sql databases create careatlas --instance="$INSTANCE"

DB_PASSWORD=$(openssl rand -hex 24)   # alphanumeric, so the URL needs no encoding
gcloud sql users create careatlas --instance="$INSTANCE" --password="$DB_PASSWORD"
```

### Secrets

Run this in the same shell as the Cloud SQL block, so `DB_PASSWORD` is still set. The Google client values come from `.env.local`.

```sh
# Prisma's migration engine rejects an empty host, so the host is localhost and the socket goes in ?host=.
printf %s "postgresql://careatlas:$DB_PASSWORD@localhost/careatlas?host=/cloudsql/$CONNECTION" \
  | gcloud secrets create careatlas-database-url --data-file=-
openssl rand -base64 32 | tr -d '\n' \
  | gcloud secrets create careatlas-auth-secret --data-file=-
grep '^AUTH_GOOGLE_SECRET=' .env.local | cut -d= -f2- | tr -d '\n' \
  | gcloud secrets create careatlas-google-secret --data-file=-
unset DB_PASSWORD
```

### Service account

The service and the migrate job run as this account. It can connect to Cloud SQL and read only these three secrets.

```sh
gcloud iam service-accounts create "$SA_NAME" --display-name="CareAtlas web"
gcloud projects add-iam-policy-binding "$PROJECT_ID" \
  --member="serviceAccount:$SA" --role=roles/cloudsql.client --condition=None
for secret in careatlas-database-url careatlas-auth-secret careatlas-google-secret; do
  gcloud secrets add-iam-policy-binding "$secret" \
    --member="serviceAccount:$SA" --role=roles/secretmanager.secretAccessor
done
```

## 4. Release

Run these for the first deploy and for every release after it.

### Build and push

Cloud Run runs `linux/amd64`, so Macs with Apple silicon cross-build. If that is too slow, `gcloud builds submit` builds in the cloud instead.

```sh
docker buildx build --platform linux/amd64 -t "$REGISTRY/careatlas-web:$TAG" --push .
docker buildx build --platform linux/amd64 --target migrate \
  -t "$REGISTRY/careatlas-web-migrate:$TAG" --push .
```

### Migrate

`--wait` returns an error if a migration fails. Stop there: the service keeps serving the previous revision.

```sh
gcloud run jobs deploy "$JOB" --image="$REGISTRY/careatlas-web-migrate:$TAG" \
  --region="$REGION" --service-account="$SA" \
  --set-cloudsql-instances="$CONNECTION" \
  --set-secrets=DATABASE_URL=careatlas-database-url:latest \
  --max-retries=0 --task-timeout=5m --wait
```

### Deploy the service

```sh
gcloud run deploy "$SERVICE" --image="$REGISTRY/careatlas-web:$TAG" \
  --region="$REGION" --service-account="$SA" --allow-unauthenticated \
  --set-cloudsql-instances="$CONNECTION" \
  --set-secrets=DATABASE_URL=careatlas-database-url:latest,AUTH_SECRET=careatlas-auth-secret:latest,AUTH_GOOGLE_SECRET=careatlas-google-secret:latest \
  --set-env-vars="AUTH_GOOGLE_ID=$(grep '^AUTH_GOOGLE_ID=' .env.local | cut -d= -f2-),AUTH_URL=$SERVICE_URL,AUTH_TRUST_HOST=true" \
  --min-instances=0 --max-instances=2 --memory=512Mi --cpu=1
```

## 5. Google sign-in (first deploy only)

In the Google Cloud console of the project that owns the OAuth client, open **APIs & Services > Credentials** and edit the client:

- Authorized JavaScript origin: `$SERVICE_URL`
- Authorized redirect URI: `$SERVICE_URL/api/auth/callback/google`

Under **OAuth consent screen**, publish the app (**In production**). In **Testing**, only listed test users can sign in. The app asks only for email and profile, so it needs no Google verification.

## 6. Verify

```sh
curl -s -o /dev/null -w '%{http_code}\n' "$SERVICE_URL/"            # 200
curl -s "$SERVICE_URL/api/v1/me"                                      # 401 contract error
curl -s -o /dev/null -w '%{redirect_url}\n' "$SERVICE_URL/dashboard"  # /signin?callbackUrl=...
E2E_BASE_URL="$SERVICE_URL" npx playwright test --grep-invert "signed in|signed-in|dashboard"
```

Then sign in with Google at `$SERVICE_URL`, with an account that is not an OAuth test user. The header shows your name, **Start planning** opens `/dashboard`, and **Sign out** returns to `/`.

## Roll back

Send all traffic to the previous revision. Migrations only add to the schema during the pilot, so older revisions keep working.

```sh
gcloud run revisions list --service="$SERVICE" --region="$REGION"
gcloud run services update-traffic "$SERVICE" --region="$REGION" --to-revisions=<REVISION>=100
```
