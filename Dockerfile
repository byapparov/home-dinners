FROM node:20-alpine
# psql applies the database migrations when the planner starts.
RUN apk add --no-cache postgresql16-client
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server.mjs ./
COPY public ./public
COPY db ./db
COPY deploy/start.sh ./deploy/start.sh
USER node
ENV HOME_COOKING_HOST=0.0.0.0 HOME_COOKING_PORT=3005
EXPOSE 3005
CMD ["sh", "deploy/start.sh"]
