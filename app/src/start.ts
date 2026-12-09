import { createStart } from "@tanstack/react-start";

// Sessions travel in an httpOnly cookie, so server function calls need no extra middleware.
export const startInstance = createStart(() => ({}));
