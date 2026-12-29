# ─────────────────────────────────────────────────────────────────────────────
#  Sentinel Prime — React client (production build)
#  Multi-stage: install -> build with CRA -> serve the static bundle with nginx
# ─────────────────────────────────────────────────────────────────────────────

# ─── Stage 1: dependencies ─────────────────────────────────────────────────
FROM node:18-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit --no-fund || npm install --no-audit --no-fund

# ─── Stage 2: build ─────────────────────────────────────────────────────────
FROM node:18-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ARG REACT_APP_API_URL=http://localhost/api
ENV REACT_APP_API_URL=$REACT_APP_API_URL
ENV GENERATE_SOURCEMAP=false
RUN npm run build

# ─── Stage 3: serve ─────────────────────────────────────────────────────────
FROM nginx:alpine
COPY --from=build /app/build /usr/share/nginx/html
RUN printf 'server {\n\
  listen 80;\n\
  server_name _;\n\
  root /usr/share/nginx/html;\n\
  index index.html;\n\
  location / { try_files $uri $uri/ /index.html; }\n\
  location /healthz { return 200 "ok\\n"; }\n\
}\n' > /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
