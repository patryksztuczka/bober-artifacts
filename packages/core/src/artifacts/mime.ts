import type { FilePath } from "@bober-artifacts/domain/artifacts/artifact";

const UTF8 = "; charset=utf-8";

const TEXT_TYPES = new Map([
  ["css", "text/css"],
  ["csv", "text/csv"],
  ["htm", "text/html"],
  ["html", "text/html"],
  ["ics", "text/calendar"],
  ["js", "text/javascript"],
  ["json", "application/json"],
  ["map", "application/json"],
  ["md", "text/markdown"],
  ["mjs", "text/javascript"],
  ["svg", "image/svg+xml"],
  ["txt", "text/plain"],
  ["vtt", "text/vtt"],
  ["webmanifest", "application/manifest+json"],
  ["xml", "application/xml"],
]);

const BINARY_TYPES = new Map([
  ["aac", "audio/aac"],
  ["avif", "image/avif"],
  ["bmp", "image/bmp"],
  ["flac", "audio/flac"],
  ["gif", "image/gif"],
  ["glb", "model/gltf-binary"],
  ["ico", "image/x-icon"],
  ["jpeg", "image/jpeg"],
  ["jpg", "image/jpeg"],
  ["m4a", "audio/mp4"],
  ["mov", "video/quicktime"],
  ["mp3", "audio/mpeg"],
  ["mp4", "video/mp4"],
  ["ogg", "audio/ogg"],
  ["otf", "font/otf"],
  ["pdf", "application/pdf"],
  ["png", "image/png"],
  ["ttf", "font/ttf"],
  ["wasm", "application/wasm"],
  ["wav", "audio/wav"],
  ["webm", "video/webm"],
  ["webp", "image/webp"],
  ["woff", "font/woff"],
  ["woff2", "font/woff2"],
  ["zip", "application/zip"],
]);

export const mimeOf = (path: FilePath): string => {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const extension = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  const text = name.includes(".") ? TEXT_TYPES.get(extension) : undefined;

  if (text !== undefined) return `${text}${UTF8}`;

  return (
    (name.includes(".") ? BINARY_TYPES.get(extension) : undefined) ?? "application/octet-stream"
  );
};

export const isTextMime = (mime: string) => mime.endsWith(UTF8);
