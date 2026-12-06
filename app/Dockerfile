# Static web export of the Expo app, served by nginx on :8080.
# Build context is the repo root (see docker-compose.yml): docker build -f app/Dockerfile .

# ---- build ----
FROM node:22 AS build
WORKDIR /repo/app
COPY app/package.json app/package-lock.json* ./
RUN if [ -f package-lock.json ]; then npm ci --no-audit --no-fund; else npm install --no-audit --no-fund; fi
COPY assets /repo/assets
COPY app/ ./
ARG EXPO_PUBLIC_API_URL=http://localhost:4000
ENV EXPO_PUBLIC_API_URL=${EXPO_PUBLIC_API_URL} \
    EXPO_NO_TELEMETRY=1 \
    CI=1
RUN npx expo export --platform web --output-dir dist

# ---- serve ----
FROM nginx:1.27-alpine
RUN rm -f /etc/nginx/conf.d/default.conf \
 && printf '%s\n' \
  'server {' \
  '  listen 8080;' \
  '  server_name _;' \
  '  root /usr/share/nginx/html;' \
  '  index index.html;' \
  '  gzip on;' \
  '  gzip_types text/css application/javascript application/json image/svg+xml;' \
  '  location /_expo/ { expires 1y; add_header Cache-Control "public, immutable"; try_files $uri =404; }' \
  '  location /assets/ { expires 7d; try_files $uri =404; }' \
  '  location / { try_files $uri $uri.html $uri/ /index.html; }' \
  '}' > /etc/nginx/conf.d/app.conf
COPY --from=build /repo/app/dist /usr/share/nginx/html
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
