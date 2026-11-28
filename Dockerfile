FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000
# No dependencies to install: the server uses only Node's standard library.
COPY package.json server.js ./
COPY public ./public
EXPOSE 3000
USER node
CMD ["node", "server.js"]
