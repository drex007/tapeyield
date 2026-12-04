import { createHash } from "node:crypto";
import { readdir, readFile, stat } from "node:fs/promises";
import { extname, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

const DIST_DIR = resolve("dist");
const CHUNK_MAX = 24_000;
const FILE_MAX = 8_400_000;
const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json"
};

export async function collectDewebFiles(root = DIST_DIR) {
  const files = [];
  async function walk(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const absolutePath = resolve(directory, entry.name);
      if (entry.isDirectory()) await walk(absolutePath);
      else if (entry.isFile()) files.push(absolutePath);
    }
  }
  await walk(root);
  return Promise.all(files.sort().map(async absolutePath => {
    const path = relative(root, absolutePath).split(sep).join("/");
    if (path === "sw.js" || path.startsWith(".tape/")) {
      throw new Error(`DeWEB reserved path cannot be published: ${path}`);
    }
    const size = (await stat(absolutePath)).size;
    if (size > FILE_MAX) throw new Error(`${path} exceeds the DeWEB 8,400,000-byte file limit`);
    const data = await readFile(absolutePath);
    return {
      path,
      absolutePath,
      size,
      contentType: MIME_TYPES[extname(path).toLowerCase()] || "application/octet-stream",
      sha256: `0x${createHash("sha256").update(data).digest("hex")}`,
      chunks: Math.max(1, Math.ceil(size / CHUNK_MAX))
    };
  }));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = await collectDewebFiles();
  const totalBytes = files.reduce((sum, file) => sum + file.size, 0);
  console.log(JSON.stringify({
    status: "ready",
    directory: DIST_DIR,
    fallbackPath: "index.html",
    fileCount: files.length,
    totalBytes,
    chunkSize: CHUNK_MAX,
    files: files.map(({ path, size, contentType, sha256, chunks }) => ({ path, size, contentType, sha256, chunks }))
  }, null, 2));
}
