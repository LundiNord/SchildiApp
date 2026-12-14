# Push container for SchildiApp: delivers Web Push and Android (FCM) notifications for PocketBase (see README).
FROM node:22-alpine

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY app.mjs fcm.mjs safe-agent.mjs server.mjs keys.mjs ./

USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:8080/health || exit 1
CMD ["node", "server.mjs"]
