import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** Local tooling only. Each account must have its own privately stored password. */
export function getDemoPassword(email, credentialsFile = process.env.SOMACAMPUS_DEMO_CREDENTIALS_FILE || '.env.demo-accounts.json') {
  let accounts;
  try {
    accounts = JSON.parse(readFileSync(resolve(credentialsFile), 'utf8'));
  } catch {
    throw new Error('Configure an ignored demo credentials JSON file with SOMACAMPUS_DEMO_CREDENTIALS_FILE.');
  }
  if (!accounts || typeof accounts !== 'object' || Array.isArray(accounts)) {
    throw new Error('Demo credentials must be an object indexed by account email.');
  }
  const entry = Object.hasOwn(accounts, email) ? accounts[email] : undefined;
  if (typeof entry?.password !== 'string' || entry.password.length < 12) {
    throw new Error('The requested demo account needs a private password of at least 12 characters.');
  }
  if (Object.values(accounts).filter((account) => account?.password === entry.password).length !== 1) {
    throw new Error('Each demo account must have a different password.');
  }
  return entry.password;
}

/** Seeding must never replace the credentials or metadata of an existing user. */
export async function createDemoUserIfMissing(admin, existing, attributes, passwordFor = getDemoPassword) {
  if (existing) return { user: existing, created: false };
  const { data, error } = await admin.createUser({
    ...attributes,
    password: passwordFor(attributes.email),
    email_confirm: true,
  });
  if (error || !data?.user) throw new Error('Could not create the demo account.');
  return { user: data.user, created: true };
}
