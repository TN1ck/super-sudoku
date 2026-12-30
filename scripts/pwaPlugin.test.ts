import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import {afterEach, describe, expect, it} from "vite-plus/test";
import {collectPrecacheFiles, computePrecacheVersion, generateServiceWorker} from "./pwaPlugin";

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "super-sudoku-pwa-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, {recursive: true, force: true});
  }
});

describe("pwaPlugin", () => {
  it("collects matching files deterministically while skipping dotfiles and sw.js", () => {
    const dir = createTempDir();
    fs.mkdirSync(path.join(dir, "assets"));
    fs.writeFileSync(path.join(dir, "index.html"), "<html></html>");
    fs.writeFileSync(path.join(dir, "sw.js"), "// sw");
    fs.writeFileSync(path.join(dir, ".DS_Store"), "noise");
    fs.writeFileSync(path.join(dir, "browserconfig.xml"), "<xml/>");
    fs.writeFileSync(path.join(dir, "manifest.webmanifest"), "{}");
    fs.writeFileSync(path.join(dir, "assets", "app.js"), "console.log(1);");
    fs.writeFileSync(path.join(dir, "assets", "style.css"), "body{}");

    const files = collectPrecacheFiles(dir, new Set([".js", ".css", ".html", ".webmanifest"]));
    expect(files).toEqual(["/assets/app.js", "/assets/style.css", "/index.html", "/manifest.webmanifest"]);
  });

  it("changes precache version hash whenever a precached file changes", () => {
    const dir = createTempDir();
    const indexPath = path.join(dir, "index.html");
    fs.writeFileSync(indexPath, "<html>v1</html>");

    const urls = ["/index.html"];
    const v1 = computePrecacheVersion(dir, urls);
    expect(v1).toMatch(/^[0-9a-f]{16}$/);

    fs.writeFileSync(indexPath, "<html>v2</html>");
    const v2 = computePrecacheVersion(dir, urls);
    expect(v2).not.toBe(v1);
  });

  it("generates a valid service worker script with precache list and font origins", () => {
    const sw = generateServiceWorker({
      version: "0123456789abcdef",
      precacheUrls: ["/index.html", "/assets/app.js"],
      fontOrigins: ["https://fonts.googleapis.com", "https://fonts.gstatic.com"],
    });

    expect(sw).toContain('const PRECACHE_NAME = "super-sudoku-precache-0123456789abcdef";');
    expect(sw).toContain('["/index.html","/assets/app.js"]');
    expect(sw).toContain("self.skipWaiting()");
    expect(sw).toContain("self.clients.claim()");
    expect(sw).toContain("https://fonts.googleapis.com");
    expect(sw).toContain("https://fonts.gstatic.com");
  });
});
