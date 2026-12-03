# boiler.spunto.net: the site (site/), built with Boiler and served by `boiler start` on 8080.
# Built and pushed by .github/workflows/site.yml; run by Spunto Cloud (org Hammerbot, project « Spunto Boiler »,
# service `site`), which switches to each new image once /healthz answers.
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/boiler/package.json packages/boiler/
COPY packages/create-boiler/package.json packages/create-boiler/
COPY packages/create-boiler/template/package.json packages/create-boiler/template/
COPY examples/carnet/package.json examples/carnet/
COPY site/package.json site/
COPY tests/e2e/fixture/package.json tests/e2e/fixture/
RUN npm ci --no-audit --no-fund
COPY packages/boiler packages/boiler
COPY site site
RUN npm run build -w @spunto/boiler && npm run build -w boiler-site && npm prune --omit=dev --no-audit --no-fund

FROM node:24-slim
WORKDIR /app/site
ENV NODE_ENV=production PORT=8080
COPY --from=build /app/node_modules /app/node_modules
COPY --from=build /app/packages/boiler/package.json /app/packages/boiler/package.json
COPY --from=build /app/packages/boiler/dist /app/packages/boiler/dist
COPY --from=build /app/site/package.json /app/site/package.json
COPY --from=build /app/site/dist /app/site/dist
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD node -e "fetch('http://127.0.0.1:8080/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "/app/packages/boiler/dist/bin/boiler.js", "start"]
