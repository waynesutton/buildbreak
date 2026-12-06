import { exposeDeploymentQuery } from "@convex-dev/static-hosting";
import { components } from "./_generated/api";

// Public query used by @convex-dev/static-hosting/react for live deploy update prompts.
export const { getCurrentDeployment } = exposeDeploymentQuery(
  components.staticHosting,
);
