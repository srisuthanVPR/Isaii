FROM node:22 AS builder

WORKDIR /app

COPY package.json ./
COPY frontend/ ./frontend/

WORKDIR /app/frontend

RUN npm ci

RUN npm run build

FROM nginx:latest

COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf

COPY --from=builder /app/frontend/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]