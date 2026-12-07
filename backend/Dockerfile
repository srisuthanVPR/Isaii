FROM node:22

WORKDIR /app

COPY package.json ./

COPY backend/ ./backend/

WORKDIR /app/backend

RUN npm ci --omit=dev

EXPOSE 5000

CMD ["npm", "start"]