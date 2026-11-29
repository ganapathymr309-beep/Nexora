process.env.NODE_ENV = 'test'
const fs = require('fs')
const os = require('os')
const path = require('path')
const crypto = require('crypto')
const SQLiteDatabase = require('better-sqlite3')
const importSqlite = require('./import-sqlite')
const accountStore = require('../src/database')

async function main() {
  const sourcePath = path.join(os.tmpdir(), `nexora-import-test-${crypto.randomUUID()}.sqlite`)
  const source = new SQLiteDatabase(sourcePath)
  try {
    source.exec(`
      CREATE TABLE users (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, username TEXT NOT NULL,
        password_hash TEXT NOT NULL, college TEXT DEFAULT '', degree TEXT DEFAULT '',
        graduation_year TEXT DEFAULT '', role TEXT DEFAULT 'student', created_at TEXT, updated_at TEXT
      );
      CREATE TABLE resume_uploads (
        id TEXT PRIMARY KEY, user_id TEXT, original_filename TEXT, mime_type TEXT,
        size_bytes INTEGER, content BLOB, created_at TEXT
      );
    `)
    source.prepare(`
      INSERT INTO users (id,name,email,username,password_hash) VALUES (?,?,?,?,?)
    `).run('import-user', 'Imported User', 'import@example.com', 'imported', 'hash')
    const resumeContent = Buffer.from('%PDF-1.4 import fixture')
    source.prepare('INSERT INTO resume_uploads VALUES (?,?,?,?,?,?,?)')
      .run('upload-1', 'import-user', 'resume.pdf', 'application/pdf', resumeContent.length,
        resumeContent, '2025-01-01T00:00:00.000Z')

    await accountStore.ready
    const firstImport = await importSqlite(sourcePath)
    const repeatedImport = await importSqlite(sourcePath)
    const user = await accountStore.database.prepare('SELECT email FROM users WHERE id=?')
      .get('import-user')
    const upload = await accountStore.database.prepare('SELECT content FROM resume_uploads WHERE id=?')
      .get('upload-1')
    const usersCount = await accountStore.database.prepare(
      'SELECT COUNT(*) AS count FROM users WHERE id=?'
    ).get('import-user')
    const uploadsCount = await accountStore.database.prepare(
      'SELECT COUNT(*) AS count FROM resume_uploads WHERE id=?'
    ).get('upload-1')

    if (firstImport.users !== 1 || firstImport.resume_uploads !== 1 ||
      repeatedImport.users !== 1 || user?.email !== 'import@example.com' ||
      !upload?.content.equals(resumeContent) ||
      Number(usersCount.count) !== 1 || Number(uploadsCount.count) !== 1) {
      throw new Error('SQLite import did not preserve data idempotently')
    }
    console.log('SQLite import checks passed: user, binary resume, repeated import')
  } finally {
    source.close()
    await accountStore.database.close()
    fs.rmSync(sourcePath, { force: true })
  }
}

main().catch(error => {
  console.error(`SQLite import checks failed: ${error.message}`)
  process.exitCode = 1
})
