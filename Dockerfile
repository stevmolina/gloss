FROM node:24-alpine AS build
WORKDIR /app
RUN npm i -g pnpm@10
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN node build.mjs
FROM node:24-alpine
WORKDIR /app
COPY --chown=node:node --from=build /app/dist ./dist
COPY --chown=node:node site ./site
COPY --chown=node:node server.mjs chatgpt.mjs account.mjs together.mjs prompts.mjs package.json ./
ENV NODE_ENV=production PORT=8080 DATA=/data
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8080/health || exit 1
CMD ["node","server.mjs"]
