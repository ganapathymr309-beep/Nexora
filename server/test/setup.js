const path = require('path')
const fs = require('fs')

const testDb = path.join(__dirname, '..', 'data', 'vitest.sqlite')
process.env.ACCOUNTS_DB_PATH = testDb
process.env.JWT_SECRET = 'vitest-secret-that-is-at-least-32-characters'
process.env.NODE_ENV = 'test'
process.env.RESET_DEMO_ENABLED = 'true'
delete process.env.GEMINI_API_KEY
delete process.env.MONGODB_URI

for (const suffix of ['', '-wal', '-shm']) {
  fs.rmSync(testDb + suffix, { force: true })
}
