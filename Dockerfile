# Multi-stage build: the frontend has to be built BEFORE the backend, since
# vite.config.js outputs straight into backend/wwwroot, and the .NET publish
# step picks up whatever's sitting in wwwroot at that point and bundles it
# into the final app automatically.

# ---- Stage 1: build the React/Vite frontend ----
FROM node:20-slim AS frontend-build
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm install
COPY frontend/ ./
RUN npm run build
# Output now sits in /app/backend/wwwroot (per vite.config.js's outDir: '../backend/wwwroot')

# ---- Stage 2: build and publish the .NET backend ----
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS backend-build
WORKDIR /app/backend
COPY backend/*.csproj ./
RUN dotnet restore
COPY backend/ ./
# Pull in the frontend build output from stage 1 before publishing, so it
# gets bundled into the publish output along with everything else in wwwroot.
COPY --from=frontend-build /app/backend/wwwroot ./wwwroot
RUN dotnet publish -c Release -o /app/publish --no-restore

# ---- Stage 3: final runtime image ----
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
COPY --from=backend-build /app/publish ./

# Render assigns a port via the PORT env var (10000 by default) and expects
# the app bound to 0.0.0.0 on it. Shell form so $PORT is substituted at
# container start, not baked in at build time.
ENV ASPNETCORE_ENVIRONMENT=Production
CMD ASPNETCORE_URLS=http://0.0.0.0:$PORT dotnet Jamroom.Api.dll
