import {
  ENTRY_FILE,
  MAX_FILES_PER_VERSION,
  MAX_INLINE_BYTES,
} from "@bober-artifacts/domain/artifacts/artifact";
import type { ContentHash, FilePath, NewFile } from "@bober-artifacts/domain/artifacts/artifact";
import { InvalidFilesError } from "@bober-artifacts/domain/artifacts/artifact.errors";
import { Predicate, Result } from "effect";
import { Base64 } from "effect/encoding";

export interface InlineFile {
  readonly path: FilePath;
  readonly bytes: Uint8Array;
}

export interface UploadedFileRef {
  readonly path: FilePath;
  readonly sha256: ContentHash;
}

export interface SortedFiles {
  readonly inline: ReadonlyArray<InlineFile>;
  readonly uploaded: ReadonlyArray<UploadedFileRef>;
}

const utf8 = new TextEncoder();

const refuse = (reason: string) => Result.fail(new InvalidFilesError({ reason }));

const decodeBase64 = (path: FilePath, base64: string) =>
  Result.mapError(
    Base64.decode(base64),
    ({ message }) =>
      new InvalidFilesError({
        reason: `${path}: base64 is not valid (${message}). Send standard padded base64 of the file's bytes, without a "data:" prefix.`,
      }),
  );

export const sortFiles = (
  files: ReadonlyArray<NewFile>,
): Result.Result<SortedFiles, InvalidFilesError> => {
  const inline: Array<InlineFile> = [];
  const uploaded: Array<UploadedFileRef> = [];
  let inlineBytes = 0;

  for (const file of files) {
    if (Predicate.isTagged(file, "Uploaded")) {
      uploaded.push({ path: file.path, sha256: file.sha256 });

      continue;
    }

    const bytes = Predicate.isTagged(file, "Text")
      ? Result.succeed(utf8.encode(file.text))
      : decodeBase64(file.path, file.base64);

    if (Result.isFailure(bytes)) return Result.fail(bytes.failure);

    inlineBytes += bytes.success.byteLength;

    if (inlineBytes > MAX_INLINE_BYTES) {
      return refuse(
        `The inline files total more than ${MAX_INLINE_BYTES} bytes, reached at ${file.path}. Send large files through a requestUpload link and name them in publishVersion as {_tag:"Uploaded", path, sha256}.`,
      );
    }

    inline.push({ path: file.path, bytes: bytes.success });
  }

  return Result.succeed({ inline, uploaded });
};

const checkCollisions = (paths: ReadonlyArray<FilePath>) => {
  const seen = new Map<string, FilePath>();

  for (const path of paths) {
    const twin = seen.get(path.toLowerCase());

    if (twin === path) {
      return refuse(`${path} is sent twice. Send each path once.`);
    }

    if (twin !== undefined) {
      return refuse(
        `${twin} and ${path} differ only in upper and lower case. Rename one, or put the old path in removePaths.`,
      );
    }

    seen.set(path.toLowerCase(), path);
  }

  return Result.succeed(paths);
};

export const checkPaths = (
  paths: ReadonlyArray<FilePath>,
): Result.Result<ReadonlyArray<FilePath>, InvalidFilesError> => {
  if (paths.length > MAX_FILES_PER_VERSION) {
    return refuse(
      `The version would have ${paths.length} files; the most is ${MAX_FILES_PER_VERSION}. Inline scripts and styles into the pages, or drop files.`,
    );
  }

  if (!paths.some((path) => path === ENTRY_FILE)) {
    return refuse(
      `The version has no ${ENTRY_FILE}. Send the start page with the path "${ENTRY_FILE}", at the top level and in lower case.`,
    );
  }

  return checkCollisions(paths);
};
