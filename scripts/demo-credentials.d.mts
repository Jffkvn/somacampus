export function getDemoPassword(email: string, credentialsFile?: string): string;
export function createDemoUserIfMissing(
  admin: { createUser(attributes: Record<string, unknown>): Promise<{ data: { user: { id: string } | null }; error: unknown }> },
  existing: { id: string } | undefined,
  attributes: { email: string; [key: string]: unknown },
  passwordFor?: (email: string) => string,
): Promise<{ user: { id: string }; created: boolean }>;
