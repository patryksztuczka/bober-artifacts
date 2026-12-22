import { Button } from "@bober-artifacts/ui/components/button";
import { Link, Outlet, useNavigate } from "react-router";

import { authClient } from "../features/auth/index.ts";
import { m } from "../paraglide/messages.js";
import { Wordmark } from "../shared/brand/wordmark.tsx";

export const AppLayout = () => {
  const navigate = useNavigate();
  const session = authClient.useSession();

  const signOut = async () => {
    await authClient.signOut();
    await navigate("/sign-in");
  };

  return (
    <div className="mx-auto flex min-h-svh max-w-[768px] flex-col gap-10 px-6 py-7">
      <header className="flex min-h-9 items-center justify-between gap-4">
        <h1>
          <Link to="/" className="text-[24px]">
            <Wordmark />
          </Link>
        </h1>
        {session.data === null ? undefined : (
          <nav className="flex min-w-0 items-center gap-4">
            <span className="hidden truncate text-sm text-muted-foreground sm:block">
              {session.data.user.email}
            </span>
            <Button variant="outline" size="sm" onClick={signOut}>
              {m.nav_sign_out()}
            </Button>
          </nav>
        )}
      </header>
      <main className="flex-1 pb-10">
        <Outlet />
      </main>
    </div>
  );
};
