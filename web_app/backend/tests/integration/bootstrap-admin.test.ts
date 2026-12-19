import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { expect, inject, it } from 'vitest';
import { verifyPassword } from '../../src/modules/auth/auth.crypto.js';

it('bootstraps exactly one admin without promoting an existing user or resetting credentials', async () => {
  const pool = new Pool({ connectionString: inject('databaseUrl') });
  const schema = `bootstrap_${randomUUID().replaceAll('-', '')}`;
  const target = new URL(inject('databaseUrl'));
  target.searchParams.set('options', `-csearch_path=${schema}`);
  const table = `${schema}.users`;
  const phoneA = '+201000000001';
  const phoneB = '+201000000002';
  const password = 'Synthetic-first-password!';
  function run(phone: string, input: string) {
    return new Promise<string>((resolve, reject) => {
      const child = execFile(process.execPath, ['--import', 'tsx', 'src/db/bootstrap-admin.ts'], {
        env: { ...process.env, DATABASE_URL: target.href, BOOTSTRAP_ADMIN_NAME: 'Test Admin', BOOTSTRAP_ADMIN_PHONE: phone },
      }, (error, stdout, stderr) => error ? reject(new Error(stderr)) : resolve(stdout));
      child.stdin!.end(`${input}\n`);
    });
  }
  try {
    await pool.query(`create schema ${schema}`);
    await pool.query(`create table ${table} (like public.users including all)`);
    await pool.query(`insert into ${table} (name, phone, role) values ('Existing customer', $1, 'customer')`, ['+201000000003']);
    await expect(run('+201000000003', password)).rejects.toThrow('No account was changed');
    const results = await Promise.all([run(phoneA, password), run(phoneB, password)]);
    expect(results.filter((line) => line.includes('created.'))).toHaveLength(1);
    const first = (await pool.query(`select * from ${table} where role = 'admin'`)).rows;
    expect(first).toHaveLength(1);
    expect(await verifyPassword(password, first[0].password_hash)).toBe(true);
    expect(await run(first[0].phone, 'Different-password-for-retry!')).toContain('No changes made');
    expect((await pool.query(`select * from ${table} where role = 'admin'`)).rows).toEqual(first);
    expect((await pool.query(`select role from ${table} where phone = $1`, ['+201000000003'])).rows).toEqual([{ role: 'customer' }]);
  } finally {
    await pool.end(); // The integration harness removes this run's entire test database.
  }
});
