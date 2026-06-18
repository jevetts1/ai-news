# Azure Container Apps Deployment

Signal Desk can stay in one GitHub repo while running as separate production services.

## Runtime Shape

Use one backend image for two Container Apps:

- `signal-desk-api`: public FastAPI HTTP service.
- `signal-desk-worker`: private background worker using the same image and `python -m signal_desk.worker`.
- `signal-desk-frontend`: optional frontend container serving the Vite build with nginx.

The API and worker should be separate containers at runtime because they have different lifecycle needs. The API handles short HTTP requests. The worker polls durable `sync_jobs` and can run long crawl/LLM work without tying up web requests.

## GitHub Actions Files

- `.github/workflows/deploy-backend.yml`
  - Builds `backend/Dockerfile`.
  - Pushes `signal-desk-backend:${{ github.sha }}` to Azure Container Registry.
  - Updates both the API and worker Container Apps to that exact image.

- `.github/workflows/deploy-frontend-container.yml`
  - Builds `frontend/Dockerfile`.
  - Pushes `signal-desk-frontend:${{ github.sha }}` to Azure Container Registry.
  - Updates the frontend Container App.

The workflows are path-aware, so backend commits do not rebuild the frontend container and frontend commits do not rebuild the backend image.

## Required GitHub Secrets

Configure these in GitHub repo settings under `Settings > Secrets and variables > Actions > Secrets`:

```text
AZURE_CLIENT_ID
AZURE_TENANT_ID
AZURE_SUBSCRIPTION_ID
SUPABASE_URL
SUPABASE_PUB_KEY
SUPABASE_SEC_KEY
LLM_CREDENTIAL_ENCRYPTION_KEY
VITE_SUPABASE_URL
VITE_SUPABASE_ANON_KEY
```

The `AZURE_*` values are for GitHub Actions OIDC login. Create them with an Azure app registration or federated credential for this repository.

## Required GitHub Variables

Configure these under `Settings > Secrets and variables > Actions > Variables`:

```text
AZURE_RESOURCE_GROUP=signal-desk-rg
ACR_NAME=<your-acr-name>
ACR_LOGIN_SERVER=<your-acr-name>.azurecr.io
BACKEND_API_APP_NAME=signal-desk-api
BACKEND_WORKER_APP_NAME=signal-desk-worker
FRONTEND_APP_NAME=signal-desk-frontend
CORS_ORIGINS=https://<your-frontend-url>
VITE_BACKEND_API_URL=https://<your-api-url>
```

## First-Time Azure Resource Setup

Create the resource group, registry, and Container Apps environment:

```bash
az login

az group create \
  --name signal-desk-rg \
  --location eastus

az acr create \
  --resource-group signal-desk-rg \
  --name <your-acr-name> \
  --sku Basic

az containerapp env create \
  --resource-group signal-desk-rg \
  --name signal-desk-env \
  --location eastus
```

Build the first backend image manually so the Container Apps can be created:

```bash
az acr build \
  --registry <your-acr-name> \
  --image signal-desk-backend:bootstrap \
  --file backend/Dockerfile \
  backend
```

Create the API app:

```bash
az containerapp create \
  --name signal-desk-api \
  --resource-group signal-desk-rg \
  --environment signal-desk-env \
  --image <your-acr-name>.azurecr.io/signal-desk-backend:bootstrap \
  --target-port 8000 \
  --ingress external \
  --min-replicas 1
```

Create the worker app with no public ingress:

```bash
az containerapp create \
  --name signal-desk-worker \
  --resource-group signal-desk-rg \
  --environment signal-desk-env \
  --image <your-acr-name>.azurecr.io/signal-desk-backend:bootstrap \
  --ingress disabled \
  --min-replicas 1 \
  --command python \
  --args "-m" "signal_desk.worker"
```

Build and create the frontend container app if you want the frontend on Container Apps:

```bash
az acr build \
  --registry <your-acr-name> \
  --image signal-desk-frontend:bootstrap \
  --file frontend/Dockerfile \
  --build-arg VITE_SUPABASE_URL="https://<your-project>.supabase.co" \
  --build-arg VITE_SUPABASE_ANON_KEY="<your-anon-key>" \
  --build-arg VITE_BACKEND_API_URL="https://<your-api-url>" \
  frontend

az containerapp create \
  --name signal-desk-frontend \
  --resource-group signal-desk-rg \
  --environment signal-desk-env \
  --image <your-acr-name>.azurecr.io/signal-desk-frontend:bootstrap \
  --target-port 80 \
  --ingress external \
  --min-replicas 1
```

## Automatic Updates

After the initial Azure resources and GitHub secrets/variables exist, every push to `main` updates production when matching paths change.

Backend changes under `backend/**`:

1. Build the backend image.
2. Push it to ACR with the commit SHA tag.
3. Update `signal-desk-api`.
4. Update `signal-desk-worker` with the same image and worker command.

Frontend changes under `frontend/**`:

1. Build the Vite app into an nginx image.
2. Push it to ACR with the commit SHA tag.
3. Update `signal-desk-frontend`.

## Notes

- Do not rely on the `latest` image tag for deployments. The workflows use `github.sha` so each deploy is traceable.
- The worker and API share code and image, but should be separate Container Apps.
- The worker should not have public ingress.
- Apply Supabase SQL from `backend/supabase/schema.sql` and `backend/supabase/rpcs.sql` before running production sync jobs.
- Set `CORS_ORIGINS` to the final deployed frontend URL, not localhost.
