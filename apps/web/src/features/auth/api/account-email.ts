import { useEffect, useState } from "react";

import { useAuthGateway } from "./auth-gateway-context.tsx";

export const useAccountEmail = (): string | null | undefined => {
  const gateway = useAuthGateway();
  const [email, setEmail] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    let mounted = true;

    gateway.accountEmail().then(
      (found) => {
        if (mounted) setEmail(found);
      },
      () => undefined,
    );

    return () => {
      mounted = false;
    };
  }, [gateway]);

  return email;
};
