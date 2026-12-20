export function parseStatusEnv(text: string): Record<string, string>;
export function buildEnvLocal(status: Record<string, string>, existing?: string): string;
export function buildEnvAdmin(status: Record<string, string>): string;
