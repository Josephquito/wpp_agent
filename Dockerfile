FROM node:22-alpine
WORKDIR /app

# El esquema de Prisma debe estar ANTES de `npm ci`: el postinstall ejecuta `prisma generate`
COPY package*.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci --include=dev

COPY . .
RUN npm run build

ENV NODE_ENV=production
EXPOSE 3000
CMD ["node", "dist/main"]
