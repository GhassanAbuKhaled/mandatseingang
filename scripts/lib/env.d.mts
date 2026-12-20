export function parseStatusEnv(text: string): Record<string, string>;
export function buildEnvLocal(
  status: Record<string, string>,
  existing?: string,
  neuesPasswort?: () => string,
): string;
export function secretKeyWarning(existing: string): string | null;
export function buildEnvAdmin(status: Record<string, string>): string;
