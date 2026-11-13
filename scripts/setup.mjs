// One-time project setup: creates server/.env, builds the database and adds sample data.
// Safe to re-run: an existing .env is kept and existing data is never overwritten.
import { execSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const envPath = join(root, 'server', '.env');
const examplePath = join(root, 'server', '.env.example');

if (existsSync(envPath)) {
  console.log('server/.env already exists, keeping it.');
} else {
  const secret = randomBytes(48).toString('hex');
  const contents = readFileSync(examplePath, 'utf8').replace('change-me-to-a-long-random-string', secret);
  writeFileSync(envPath, contents);
  console.log('Created server/.env with a random JWT secret.');
}

const run = (command) => execSync(command, { cwd: join(root, 'server'), stdio: 'inherit' });

run('npx prisma generate');
run('npx prisma migrate deploy');
run('npm run db:seed');

console.log('\nSetup complete. Start the app with: npm run dev');
