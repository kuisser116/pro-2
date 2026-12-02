FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY src ./src
COPY sql ./sql

ENV NODE_ENV=production
ENV PORT=4002
EXPOSE 4002

USER node
CMD ["node", "src/server.js"]
