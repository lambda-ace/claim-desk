FROM node:22-alpine AS frontend-build

WORKDIR /src/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.11-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    CLAIM_DESK_ENVIRONMENT=production

RUN addgroup --system claimdesk \
    && adduser --system --ingroup claimdesk claimdesk

WORKDIR /app
COPY backend/requirements.txt /app/backend/requirements.txt
RUN python -m pip install --no-cache-dir --upgrade pip \
    && python -m pip install --no-cache-dir -r /app/backend/requirements.txt

COPY backend/ /app/backend/
COPY --from=frontend-build /src/frontend/dist /app/backend/static
RUN rm -f /app/backend/claim_desk.db \
    && chown -R claimdesk:claimdesk /app

USER claimdesk
WORKDIR /app/backend
CMD ["python", "-m", "scripts.start_production"]
