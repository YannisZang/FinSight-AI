FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
COPY backend/api/package.json backend/api/package.json
COPY frontend/package.json frontend/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN npm install
COPY backend/api backend/api
COPY packages/shared packages/shared
WORKDIR /app/backend/api
RUN npm run build
EXPOSE 3001
CMD ["npm", "run", "start"]
