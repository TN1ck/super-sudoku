import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import type {Plugin} from "vite-plus";

const DEFAULT_PRECACHE_EXTENSIONS = new Set([".js", ".css", ".html", ".ico", ".png", ".svg", ".webmanifest"]);
const DEFAULT_FONT_ORIGINS = ["https://fonts.googleapis.com", "https://fonts.gstatic.com"];

export interface PwaManifestIcon {
  src: string;
  sizes: string;
  type: string;
}

export interface PwaManifest {
  name: string;
  short_name: string;
  description: string;
  theme_color: string;
  background_color: string;
  display: string;
  start_url: string;
  scope: string;
  lang?: string;
  icons: PwaManifestIcon[];
}

export interface PwaPluginOptions {
  manifest: PwaManifest;
  precacheExtensions?: Iterable<string>;
  fontOrigins?: string[];
}

export function collectPrecacheFiles(dir: string, extensions: ReadonlySet<string>): string[] {
  const results: string[] = [];

  const walk = (currentDir: string) => {
    const entries = fs.readdirSync(currentDir, {withFileTypes: true}).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (entry.name.startsWith(".")) {
        continue;
      }
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
        continue;
      }
      if (!entry.isFile()) {
        continue;
      }
      const relPath = path.relative(dir, fullPath).split(path.sep).join("/");
      if (relPath === "sw.js") {
        continue;
      }
      if (extensions.has(path.extname(entry.name).toLowerCase())) {
        results.push(relPath === "index.html" ? "/" : `/${relPath}`);
      }
    }
  };

  if (fs.existsSync(dir)) {
    walk(dir);
  }

  return results;
}

export function computePrecacheVersion(dir: string, urls: readonly string[]): string {
  const hash = crypto.createHash("sha256");
  for (const url of urls) {
    const relPath = url === "/" ? "index.html" : url.replace(/^\//, "");
    const filePath = path.join(dir, relPath);
    hash.update(url);
    hash.update("\0");
    hash.update(fs.readFileSync(filePath));
    hash.update("\0");
  }
  return hash.digest("hex").slice(0, 16);
}

export function generateServiceWorker(options: {
  version: string;
  precacheUrls: readonly string[];
  fontOrigins: readonly string[];
}): string {
  const precacheName = `super-sudoku-precache-${options.version}`;
  return [
    `const PRECACHE_NAME = ${JSON.stringify(precacheName)};`,
    `const FONT_CACHE_NAME = "google-fonts-cache";`,
    `const FONT_ORIGINS = ${JSON.stringify(options.fontOrigins)};`,
    `const PRECACHE_URLS = ${JSON.stringify(options.precacheUrls)};`,
    `const PRECACHE_URL_SET = new Set(PRECACHE_URLS);`,
    `const PRECACHE_BATCH_SIZE = 6;`,
    "",
    `async function cleanResponse(response) {`,
    `  if (!response.redirected) {`,
    `    return response;`,
    `  }`,
    `  const body = await response.arrayBuffer();`,
    `  return new Response(body, {`,
    `    headers: response.headers,`,
    `    status: response.status,`,
    `    statusText: response.statusText,`,
    `  });`,
    `}`,
    "",
    `async function precacheUrl(cache, url) {`,
    `  const request = new Request(url, {`,
    `    cache: url.startsWith("/assets/") ? "default" : "reload",`,
    `  });`,
    `  const response = await fetch(request);`,
    `  if (!response.ok) {`,
    `    throw new Error(\`Precache request failed for \${url}: \${response.status}\`);`,
    `  }`,
    `  await cache.put(url, await cleanResponse(response));`,
    `}`,
    "",
    `async function precacheAll(cache, urls) {`,
    `  for (let i = 0; i < urls.length; i += PRECACHE_BATCH_SIZE) {`,
    `    await Promise.all(urls.slice(i, i + PRECACHE_BATCH_SIZE).map((url) => precacheUrl(cache, url)));`,
    `  }`,
    `}`,
    "",
    `self.addEventListener("install", (event) => {`,
    `  event.waitUntil(`,
    `    caches`,
    `      .open(PRECACHE_NAME)`,
    `      .then((cache) => precacheAll(cache, PRECACHE_URLS))`,
    `      .then(() => self.skipWaiting()),`,
    `  );`,
    `});`,
    "",
    `self.addEventListener("activate", (event) => {`,
    `  event.waitUntil(`,
    `    caches`,
    `      .keys()`,
    `      .then((keys) =>`,
    `        Promise.all(`,
    `          keys`,
    `            .filter((key) => key !== PRECACHE_NAME && key !== FONT_CACHE_NAME)`,
    `            .map((key) => caches.delete(key)),`,
    `        ),`,
    `      )`,
    `      .then(() => self.clients.claim()),`,
    `  );`,
    `});`,
    "",
    `self.addEventListener("fetch", (event) => {`,
    `  const {request} = event;`,
    `  if (request.method !== "GET") {`,
    `    return;`,
    `  }`,
    "",
    `  const url = new URL(request.url);`,
    "",
    `  if (FONT_ORIGINS.includes(url.origin)) {`,
    `    event.respondWith(`,
    `      caches.open(FONT_CACHE_NAME).then((cache) =>`,
    `        cache.match(request).then((cached) => {`,
    `          if (cached) {`,
    `            return cached;`,
    `          }`,
    `          return fetch(request).then((response) => {`,
    `            if (response.ok || response.type === "opaque") {`,
    `              cache.put(request, response.clone());`,
    `            }`,
    `            return response;`,
    `          });`,
    `        }),`,
    `      ),`,
    `    );`,
    `    return;`,
    `  }`,
    "",
    `  if (url.origin !== self.location.origin) {`,
    `    return;`,
    `  }`,
    "",
    `  if (request.mode === "navigate") {`,
    `    if (url.pathname === "/" || url.pathname === "/index.html") {`,
    `      event.respondWith(`,
    `        caches`,
    `          .open(PRECACHE_NAME)`,
    `          .then((cache) => cache.match("/"))`,
    `          .then((cached) => (cached ? cleanResponse(cached) : fetch(request))),`,
    `      );`,
    `    }`,
    `    return;`,
    `  }`,
    "",
    `  if (!PRECACHE_URL_SET.has(url.pathname)) {`,
    `    return;`,
    `  }`,
    "",
    `  event.respondWith(`,
    `    caches`,
    `      .open(PRECACHE_NAME)`,
    `      .then((cache) => cache.match(url.pathname))`,
    `      .then((cached) => (cached ? cleanResponse(cached) : fetch(request))),`,
    `  );`,
    `});`,
    "",
  ].join("\n");
}

const REGISTER_SW_SOURCE = `if ("serviceWorker" in navigator) {
  window.addEventListener("load", async () => {
    try {
      await navigator.serviceWorker.register("/sw.js", {scope: "/", updateViaCache: "none"});
    } catch (error) {
      // Offline support is optional. Keep the game usable when registration is blocked.
      console.warn("Service worker registration failed", error);
    }
  });
}
`;

export function pwaPlugin(options: PwaPluginOptions): Plugin {
  const precacheExtensions = options.precacheExtensions
    ? new Set(Array.from(options.precacheExtensions, (ext) => ext.toLowerCase()))
    : DEFAULT_PRECACHE_EXTENSIONS;
  const fontOrigins = options.fontOrigins ?? DEFAULT_FONT_ORIGINS;
  let outDir = "dist";

  return {
    name: "super-sudoku-pwa",
    apply: "build",

    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },

    transformIndexHtml() {
      return [
        {tag: "link", attrs: {rel: "manifest", href: "/manifest.webmanifest"}, injectTo: "head"},
        {tag: "script", attrs: {src: "/registerSW.js"}, injectTo: "head"},
      ];
    },

    closeBundle() {
      fs.mkdirSync(outDir, {recursive: true});
      fs.writeFileSync(path.join(outDir, "manifest.webmanifest"), JSON.stringify(options.manifest), "utf8");
      fs.writeFileSync(path.join(outDir, "registerSW.js"), REGISTER_SW_SOURCE, "utf8");

      const precacheUrls = collectPrecacheFiles(outDir, precacheExtensions);
      const version = computePrecacheVersion(outDir, precacheUrls);
      const swSource = generateServiceWorker({version, precacheUrls, fontOrigins});
      fs.writeFileSync(path.join(outDir, "sw.js"), swSource, "utf8");
    },
  };
}
