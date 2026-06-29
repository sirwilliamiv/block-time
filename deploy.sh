#!/usr/bin/env bash
# Deploy Block Time to Cloud Run. Build the image first:
#   gcloud builds submit --config=cloudbuild.yaml --project=block-time-prod .
# then run this.
set -euo pipefail

PROJECT=block-time-prod
REGION=us-east4
SERVICE=block-time
IMAGE="us-east4-docker.pkg.dev/${PROJECT}/block-time/web:${1:-latest}"
URL="https://block-time-4u7sv2246a-uk.a.run.app"
NEON_HOST="ep-summer-poetry-atcdxqlr-pooler.c-9.us-east-1.aws.neon.tech:5432"

# Non-secret config (safe to commit). Secrets come from Secret Manager by name.
ENV_VARS="NEXT_PUBLIC_WEBAPP_URL=${URL}"
ENV_VARS="${ENV_VARS},NEXTAUTH_URL=${URL}"
ENV_VARS="${ENV_VARS},DATABASE_HOST=${NEON_HOST}"
ENV_VARS="${ENV_VARS},CALCOM_TELEMETRY_DISABLED=1"
ENV_VARS="${ENV_VARS},NODE_ENV=production"

# Email secrets are optional — only wire them if they exist in Secret Manager.
SECRETS="DATABASE_URL=DATABASE_URL:latest"
SECRETS="${SECRETS},DATABASE_DIRECT_URL=DATABASE_DIRECT_URL:latest"
SECRETS="${SECRETS},NEXTAUTH_SECRET=NEXTAUTH_SECRET:latest"
SECRETS="${SECRETS},CALENDSO_ENCRYPTION_KEY=CALENDSO_ENCRYPTION_KEY:latest"
SECRETS="${SECRETS},CRON_API_KEY=CRON_API_KEY:latest"
for s in EMAIL_SERVER_HOST EMAIL_SERVER_PORT EMAIL_SERVER_USER EMAIL_SERVER_PASSWORD EMAIL_FROM EMAIL_FROM_NAME; do
  if gcloud secrets describe "$s" --project="$PROJECT" >/dev/null 2>&1; then
    SECRETS="${SECRETS},${s}=${s}:latest"
  fi
done

gcloud run deploy "$SERVICE" \
  --image="$IMAGE" \
  --project="$PROJECT" \
  --region="$REGION" \
  --platform=managed \
  --allow-unauthenticated \
  --port=3000 \
  --cpu=2 \
  --memory=2Gi \
  --min-instances=1 \
  --max-instances=4 \
  --timeout=300 \
  --set-env-vars="$ENV_VARS" \
  --set-secrets="$SECRETS"

echo "Deployed: $URL"
