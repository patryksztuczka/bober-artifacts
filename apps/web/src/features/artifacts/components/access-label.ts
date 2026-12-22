import type { Access } from "@bober-artifacts/domain/artifacts/artifact";

import { m } from "../../../paraglide/messages.js";

const LABELS = { owner: m.access_owner, editor: m.access_editor, viewer: m.access_viewer };

export const accessLabel = (access: Access) => LABELS[access]();
