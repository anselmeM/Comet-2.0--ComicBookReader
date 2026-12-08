import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

import { guardPrismaSchema, normalize } from './guard-prisma-schema';

const postgresSchema = `generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")
  directUrl = env("DIRECT_URL")
}

model User {
  id String @id
  metadata Json?
}
`;

const sqliteSchema = postgresSchema
  .replace('provider  = "postgresql"', 'provider = "sqlite"')
  .replace(
    '  url       = env("DATABASE_URL")\n  directUrl = env("DIRECT_URL")',
    '  url      = "file:./dev.db"',
  )
  .replace('metadata Json?', 'metadata String?');

const tempDirectories: string[] = [];

function git(cwd: string, args: string[]) {
  execFileSync('git', args, { cwd, stdio: 'ignore' });
}

function createRepository() {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'comet-prisma-guard-'));
  tempDirectories.push(cwd);

  git(cwd, ['init', '-b', 'main']);
  git(cwd, ['config', 'user.email', 'test@example.com']);
  git(cwd, ['config', 'user.name', 'Test User']);
  fs.mkdirSync(path.join(cwd, 'prisma'));
  fs.writeFileSync(path.join(cwd, 'prisma/schema.prisma'), postgresSchema);
  git(cwd, ['add', 'prisma/schema.prisma']);
  git(cwd, ['commit', '-m', 'initial']);
  return cwd;
}

afterEach(() => {
  for (const directory of tempDirectories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

describe('guardPrismaSchema', () => {
  it('normalizes provider and metadata storage differences', () => {
    expect(normalize(postgresSchema)).toBe(normalize(sqliteSchema));
  });

  it('restores a staged SQLite schema and the working file to PostgreSQL', () => {
    const cwd = createRepository();
    const schemaPath = path.join(cwd, 'prisma/schema.prisma');
    fs.writeFileSync(schemaPath, sqliteSchema);
    git(cwd, ['add', '--', 'prisma/schema.prisma']);

    const messages: string[] = [];
    const result = guardPrismaSchema({
      cwd,
      schemaPath,
      log: (message) => messages.push(message),
    });

    expect(result).toBe(0);
    expect(messages.join('\n')).toContain('Restored staged and working');
    expect(normalize(fs.readFileSync(schemaPath, 'utf-8'))).toBe(normalize(postgresSchema));
    expect(
      normalize(
        execFileSync('git', ['show', ':prisma/schema.prisma'], {
          cwd,
          encoding: 'utf-8',
        }),
      ),
    ).toBe(normalize(postgresSchema));
  });

  it('fails safely when a staged SQLite schema differs from HEAD', () => {
    const cwd = createRepository();
    const schemaPath = path.join(cwd, 'prisma/schema.prisma');
    fs.writeFileSync(schemaPath, sqliteSchema.replace('model User', 'model DifferentUser'));
    git(cwd, ['add', '--', 'prisma/schema.prisma']);

    let errorText = '';
    const result = guardPrismaSchema({
      cwd,
      schemaPath,
      error: (message) => {
        errorText = message;
      },
    });

    expect(result).toBe(1);
    expect(errorText).toContain('staged prisma/schema.prisma is SQLite-flavored');
  });
});
