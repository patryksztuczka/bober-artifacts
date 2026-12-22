import { GrantRole } from "@bober-artifacts/domain/artifacts/artifact";
import { NativeSelect } from "@bober-artifacts/ui/components/native-select";
import type { ComponentProps } from "react";

import { accessLabel } from "../components/access-label.ts";

export const RoleSelect = (props: ComponentProps<typeof NativeSelect>) => (
  <NativeSelect {...props}>
    {GrantRole.literals.toReversed().map((role) => (
      <option key={role} value={role}>
        {accessLabel(role)}
      </option>
    ))}
  </NativeSelect>
);
