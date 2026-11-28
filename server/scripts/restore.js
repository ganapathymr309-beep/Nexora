require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') })
const fs = require('fs')
const path = require('path')
const accountStore = require('../src/database')

const source = process.argv[2]
if (!source) {
  console.error('Usage: npm run db:restore -- <backup-file>')
  process.exit(1)
}
const resolvedSource = path.resolve(process.cwd(), source)
if (!fs.existsSync(resolvedSource)) {
  console.error(`Backup file not found: ${resolvedSource}`)
  process.exit(1)
}
accountStore.database.close()
for (const suffix of ['', '-wal', '-shm']) {
  if (fs.existsSync(accountStore.databasePath + suffix)) fs.unlinkSync(accountStore.databasePath + suffix)
}
fs.copyFileSync(resolvedSource, accountStore.databasePath)
console.log(`Database restored from ${resolvedSource}`)
