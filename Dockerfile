# Generic image: HTTP server with everything it needs (Chromium, Ghostscript as
# WebAssembly, fonts) and no brand but the neutral one. Brands are added in /brands.

# Dependencies are fetched on the machine that builds, for the target architecture.
FROM --platform=$BUILDPLATFORM node:24-trixie-slim AS deps
ARG TARGETARCH
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --os=linux --libc=glibc --cpu="$(echo "$TARGETARCH" | sed 's/amd64/x64/')" \
  # Only used for debugging; and of Mermaid, only the browser bundle is needed.
  && find node_modules -name '*.map' -delete \
  && find node_modules/mermaid/dist -type f ! -name mermaid.min.js -delete

FROM node:24-trixie-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends chromium fonts-noto-color-emoji tini \
  && rm -rf /var/lib/apt/lists/* \
  && mkdir /brands

WORKDIR /app
COPY --from=deps /app/node_modules node_modules
COPY . .

# Chromium's own sandbox needs privileges that containers do not have: the container
# is the sandbox, hence the unprivileged user (and see compose.yaml).
ENV NODE_ENV=production \
  HOME=/tmp \
  CHROME_PATH=/usr/bin/chromium \
  CHROME_NO_SANDBOX=1 \
  MD_PDF_BRANDS_DIR=/brands \
  MD_PDF_HOST=0.0.0.0 \
  MD_PDF_PORT=3000
LABEL org.opencontainers.image.source=https://github.com/alustrement/mcp-md-pdf-generator \
  org.opencontainers.image.licenses=AGPL-3.0-or-later
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.MD_PDF_PORT}/health`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
ENTRYPOINT ["tini", "--", "node", "bin/cli.mjs"]
CMD ["serve"]
