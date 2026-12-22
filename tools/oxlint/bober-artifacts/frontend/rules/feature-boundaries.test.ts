import { tester } from "../../../rule-tester.ts";
import { featureBoundariesRule } from "./feature-boundaries.ts";

const artifactsPage = "apps/web/src/features/artifacts/components/artifacts-page.tsx";

const router = "apps/web/src/app/router.tsx";

const queryClient = "apps/web/src/shared/query-client.ts";

const upward = { messageId: "upward" };

const feature = { messageId: "feature" };

tester.run("@bober-artifacts/frontend/feature-boundaries", featureBoundariesRule, {
  valid: [
    {
      code: 'import { artifactsQuery } from "../api/artifacts.queries.ts";',
      filename: artifactsPage,
    },
    {
      code: 'import { NewArtifactForm } from "../forms/new-artifact-form.tsx";',
      filename: artifactsPage,
    },
    { code: 'import { authClient } from "../../auth/index.ts";', filename: artifactsPage },
    { code: 'import { authClient } from "../../auth";', filename: artifactsPage },
    {
      code: 'import { queryClient } from "../../../shared/query-client.ts";',
      filename: artifactsPage,
    },
    { code: 'import { runPromise } from "../../../runtime.ts";', filename: artifactsPage },
    { code: 'import { ArtifactsPage } from "../features/artifacts/index.ts";', filename: router },
    { code: 'import { queryClient } from "../shared/query-client.ts";', filename: router },
    {
      code: 'import { Button } from "@bober-artifacts/ui/components/button";',
      filename: queryClient,
    },
    { code: 'import { cn } from "./cn.ts";', filename: queryClient },
    { code: 'import { router } from "./app/router.tsx";', filename: "apps/web/src/main.tsx" },
    {
      code: 'import { ArtifactsHttpClientLayer } from "./features/artifacts/api/artifacts-http-client.ts";',
      filename: "apps/web/src/runtime.ts",
    },
    {
      code: 'import { x } from "../features/artifacts/api/artifacts.queries.ts";',
      filename: "apps/api/src/app.layer.ts",
    },
  ],
  invalid: [
    {
      code: 'import { SignInPage } from "../../auth/forms/sign-in-form.tsx";',
      filename: artifactsPage,
      errors: [feature],
    },
    {
      code: 'export { authClient } from "../../auth/api/auth-client.ts";',
      filename: artifactsPage,
      errors: [feature],
    },
    {
      code: 'import { ArtifactsPage } from "../features/artifacts/components/artifacts-page.tsx";',
      filename: router,
      errors: [feature],
    },
    {
      code: 'import { artifactsQuery } from "./features/artifacts/api/artifacts.queries.ts";',
      filename: "apps/web/src/main.tsx",
      errors: [feature],
    },
    {
      code: 'import { router } from "../../../app/router.tsx";',
      filename: artifactsPage,
      errors: [upward],
    },
    {
      code: 'import { ArtifactsPage } from "../features/artifacts/index.ts";',
      filename: queryClient,
      errors: [upward],
    },
    {
      code: 'import { AppLayout } from "../../app/app-layout.tsx";',
      filename: "apps/web/src/shared/i18n/language-switcher.tsx",
      errors: [upward],
    },
    {
      code: 'const page = await import("../../auth/forms/sign-in-form.tsx");',
      filename: artifactsPage,
      errors: [feature],
    },
  ],
});
