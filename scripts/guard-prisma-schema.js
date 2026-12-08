const fs = require('fs');
const path = require('path');
const { execFileSync: defaultExecFileSync } = require('child_process');

// Guards against committing the SQLite-flavored schema.prisma that
// scripts/prisma-provider-switch.js writes for local development.
// Production deploys build with a PostgreSQL DATABASE_URL and a SQLite
// schema committed to the repo would break them.

function readFileSafe(p) {
  try {
    return fs.readFileSync(p, 'utf-8');
  } catch {
    return null;
  }
}

function gitShow(rev, relPath, cwd, execFileSync = defaultExecFileSync) {
  try {
    // execFileSync runs git directly with an argv array and no shell, so the
    // revision/path are passed as literal arguments and never parsed as shell
    // syntax (no command substitution, globbing or word splitting).
    const spec = rev.startsWith(':')
      ? `${rev}${relPath === 'prisma/schema.prisma' ? '' : `:${relPath}`}`
      : `${rev}:${relPath}`;
    return execFileSync('git', ['show', spec], {
      cwd,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
      shell: false,
    });
  } catch {
    return null;
  }
}

// Remove the datasource block and the metadata column type so we can compare
// schema logic independent of the provider flip.
function normalize(schema) {
  return (schema || '')
    .replace(/\r\n/g, '\n')
    .replace(/datasource\s+db\s*\{[^}]*\}/, 'DATASOURCE')
    .replace(/metadata\s+(Json|String)\?/g, 'metadata   META?')
    .trim();
}

function restoreFile(schemaPath, content) {
  // core.autocrlf is typically true on Windows: git stores LF but checks out
  // CRLF. Write CRLF so the restored file matches the working-tree convention.
  const restored = content.replace(/\r\n/g, '\n').replace(/\n/g, '\r\n');
  fs.writeFileSync(schemaPath, restored);
  return restored;
}

function guardPrismaSchema({
  cwd = path.join(__dirname, '..'),
  schemaPath = path.join(cwd, 'prisma/schema.prisma'),
  execFileSync = defaultExecFileSync,
  log = console.log,
  error = console.error,
} = {}) {
  const current = readFileSafe(schemaPath);
  if (!current) {
    log('✅ prisma/schema.prisma not found, skipping guard.');
    return 0;
  }

  const staged = gitShow(':prisma/schema.prisma', 'prisma/schema.prisma', cwd, execFileSync);
  const committed = gitShow('HEAD', 'prisma/schema.prisma', cwd, execFileSync);
  const inspected = staged ?? committed;

  if (inspected && /provider\s*=\s*"sqlite"/.test(inspected)) {
    if (committed !== null && normalize(inspected) === normalize(committed)) {
      restoreFile(schemaPath, committed);
      execFileSync('git', ['add', '--', 'prisma/schema.prisma'], {
        cwd,
        stdio: 'ignore',
        shell: false,
      });
      log(
        '✅ Restored staged and working prisma/schema.prisma to the committed PostgreSQL version ' +
          '(the dev script had flipped it to SQLite).',
      );
      return 0;
    }

    error(
      [
        '❌ The staged prisma/schema.prisma is SQLite-flavored AND differs from the committed version.',
        '   The dev script flips this file for local development; committing it would break',
        '   production deploys. Resolve before committing:',
        '',
        '   git restore --staged prisma/schema.prisma',
        '   git restore prisma/schema.prisma',
      ].join('\n'),
    );
    return 1;
  }

  if (/provider\s*=\s*"sqlite"/.test(current)) {
    if (inspected && normalize(current) === normalize(inspected)) {
      restoreFile(schemaPath, inspected);
      log('✅ Restored prisma/schema.prisma to the staged PostgreSQL version.');
      return 0;
    }

    error(
      [
        '❌ prisma/schema.prisma is SQLite-flavored in the working tree.',
        '   It must not remain SQLite-flavored before committing.',
        '',
        '   git restore prisma/schema.prisma',
      ].join('\n'),
    );
    return 1;
  }

  log('✅ prisma/schema.prisma is PostgreSQL-flavored (safe to commit).');
  return 0;
}

module.exports = { normalize, guardPrismaSchema };

if (require.main === module) {
  process.exitCode = guardPrismaSchema();
}
