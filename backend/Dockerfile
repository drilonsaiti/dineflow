FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci
COPY prisma ./prisma
COPY scripts ./scripts
COPY tsconfig.json nest-cli.json ./
COPY src ./src
RUN npm run prisma:generate && npm run build
EXPOSE 4000
CMD ["sh", "-c", "npm run prisma:deploy && npm start"]
