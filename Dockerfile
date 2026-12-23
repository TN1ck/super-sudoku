FROM --platform=$BUILDPLATFORM docker.io/library/node:24.22.3-trixie-slim@sha256:4d00acb4bcc42c454c4eb801526f7ad7f772ea3bd4fd168c5cc2e384abcbb9d4 AS build

WORKDIR /app

COPY package.json package-lock.json .npmrc ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build

FROM docker.io/library/alpine:3.24.4@sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf

LABEL org.opencontainers.image.title="Super Sudoku" \
      org.opencontainers.image.description="Play over 30,000 Sudoku puzzles ranging from easy to evil" \
      org.opencontainers.image.licenses="MIT" \
      org.opencontainers.image.source="https://github.com/TN1ck/super-sudoku"

RUN apk upgrade --no-cache \
    && apk add --no-cache nginx \
    && test "$(id -u nginx):$(id -g nginx)" = "101:102" \
    && rm -f /etc/nginx/http.d/default.conf

COPY docker/nginx.conf /etc/nginx/nginx.conf
COPY --from=build /app/dist/ /usr/share/nginx/html/

USER 101:102
EXPOSE 8080
STOPSIGNAL SIGQUIT
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD ["wget", "-q", "-O", "/dev/null", "http://127.0.0.1:8080/"]
CMD ["nginx", "-e", "/dev/stderr", "-g", "daemon off;"]
