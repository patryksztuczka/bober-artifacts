import { createBrowserRouter } from "react-router";
import type { RouteObject } from "react-router";

import { ArtifactPage, ArtifactsPage } from "../features/artifacts/index.ts";
import {
  ConsentPage,
  redirectSignedIn,
  requireSession,
  SignInPage,
} from "../features/auth/index.ts";
import { AppLayout } from "./app-layout.tsx";
import { NotFoundPage, RouteError } from "./route-error.tsx";
import { SessionLayout } from "./session-layout.tsx";

export const routes: Array<RouteObject> = [
  {
    hydrateFallbackElement: <div className="min-h-svh" />,
    errorElement: <RouteError />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { path: "sign-in", loader: redirectSignedIn, element: <SignInPage /> },
          {
            middleware: [requireSession],
            element: <SessionLayout />,
            children: [
              { index: true, element: <ArtifactsPage /> },
              { path: "oauth/consent", element: <ConsentPage /> },
            ],
          },
          { path: "*", element: <NotFoundPage /> },
        ],
      },
      {
        element: <SessionLayout />,
        children: [{ path: "a/:id", element: <ArtifactPage /> }],
      },
    ],
  },
];

export const router = createBrowserRouter(routes);
