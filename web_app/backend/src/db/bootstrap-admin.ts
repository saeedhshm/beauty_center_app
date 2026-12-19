import { readFileSync } from 'node:fs';
import { eq, sql } from 'drizzle-orm';
import { parseEnv } from '../config/env.js';
import { hashPassword } from '../modules/auth/auth.crypto.js';
import { registrationSchema } from '../modules/auth/auth.validation.js';
import { createDatabase } from './client.js';
import { users } from './schema/core.js';

async function bootstrap() {
  const env = parseEnv(process.env);
  if (process.stdin.isTTY) throw new Error('Provide the initial password via a private file or pipe on stdin.');
  const name = registrationSchema.shape.name.safeParse(process.env.BOOTSTRAP_ADMIN_NAME);
  const phone = registrationSchema.shape.phone.safeParse(process.env.BOOTSTRAP_ADMIN_PHONE);
  const password = registrationSchema.shape.password.safeParse(readFileSync(0, 'utf8').replace(/\r?\n$/, ''));
  if (!name.success || !phone.success || !password.success || /[\r\n]/.test(password.data)) {
    throw new Error('Check BOOTSTRAP_ADMIN_NAME, BOOTSTRAP_ADMIN_PHONE and the single-line password (12–128 characters).');
  }
  const passwordHash = await hashPassword(password.data);
  const database = createDatabase(env, () => {});
  try {
    const result = await database.db.transaction(async (tx) => {
      // Serialize the empty-admin check with other operators and account writes.
      await tx.execute(sql`lock table ${users} in share row exclusive mode`);
      const [existing] = await tx.select({ id: users.id }).from(users).where(eq(users.role, 'admin')).limit(1);
      if (existing) return 'existing';
      const [created] = await tx.insert(users).values({
        name: name.data, phone: phone.data, role: 'admin', passwordHash, phoneVerifiedAt: new Date(),
      }).onConflictDoNothing({ target: users.phone }).returning({ id: users.id });
      return created ? 'created' : 'phone-in-use';
    });
    if (result === 'phone-in-use') {
      console.error('Phone already belongs to an account. No account was changed.');
      process.exitCode = 1;
    } else {
      console.log(result === 'created' ? 'First administrator created.' : 'An administrator already exists. No changes made.');
    }
  } catch {
    throw new Error('Administrator bootstrap failed. Check the target database, migrations and operator permissions.');
  } finally {
    await database.close();
  }
}

bootstrap().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Administrator bootstrap failed.');
  process.exitCode = 1;
});
