/**
 * Package version, read once from the package's own package.json.
 */

import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

export const { version: VERSION } = require("../../package.json") as { version: string };
