import { implement } from "@bober-artifacts/capability";
import { ArtifactsService } from "@bober-artifacts/core/artifacts";
import {
  GetArtifact,
  ListArtifacts,
  OpenArtifact,
  PublishArtifact,
  PublishVersion,
  ReadArtifactFile,
  RemoveArtifact,
  RequestUpload,
  RestoreVersion,
  ShareArtifact,
  UnshareArtifact,
  UpdateArtifact,
} from "@bober-artifacts/domain/artifacts/artifacts.contracts";
import { CurrentUser } from "@bober-artifacts/domain/identity/current-user";
import { CurrentViewer } from "@bober-artifacts/domain/identity/current-viewer";
import type { User } from "@bober-artifacts/domain/identity/user";
import { Effect } from "effect";

const asUser = <A, E>(
  run: (artifacts: typeof ArtifactsService.Service, user: User) => Effect.Effect<A, E>,
) =>
  Effect.gen(function* () {
    const user = yield* CurrentUser;
    const artifacts = yield* ArtifactsService;

    return yield* run(artifacts, user);
  });

export const ArtifactsCapabilities = [
  implement(ListArtifacts, () =>
    asUser((service, user) => service.list(user).pipe(Effect.map((artifacts) => ({ artifacts })))),
  ),
  implement(GetArtifact, (input) => asUser((service, user) => service.get(user, input))),
  implement(ReadArtifactFile, (input) => asUser((service, user) => service.readFile(user, input))),
  implement(PublishArtifact, (input) => asUser((service, user) => service.publish(user, input))),
  implement(PublishVersion, (input) =>
    asUser((service, user) => service.publishVersion(user, input)),
  ),
  implement(RestoreVersion, (input) =>
    asUser((service, user) => service.restoreVersion(user, input)),
  ),
  implement(RequestUpload, (input) =>
    asUser((service, user) => service.requestUpload(user, input)),
  ),
  implement(UpdateArtifact, (input) => asUser((service, user) => service.update(user, input))),
  implement(ShareArtifact, (input) =>
    asUser((service, user) =>
      service.share(user, input).pipe(Effect.map((grants) => ({ grants }))),
    ),
  ),
  implement(UnshareArtifact, (input) =>
    asUser((service, user) =>
      service.unshare(user, input).pipe(Effect.map((grants) => ({ grants }))),
    ),
  ),
  implement(RemoveArtifact, (input) => asUser((service, user) => service.remove(user, input))),
] as const;

export const ViewingCapabilities = [
  implement(OpenArtifact, (input) =>
    Effect.gen(function* () {
      const viewer = yield* CurrentViewer;
      const artifacts = yield* ArtifactsService;

      return yield* artifacts.open(viewer, input);
    }),
  ),
] as const;
