require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') })
const fs = require('fs')
const path = require('path')
const accountStore = require('../src/database')

async function main() {
  await accountStore.ready
  const backupDir = process.env.BACKUP_DIR
    ? path.resolve(process.env.BACKUP_DIR)
    : path.resolve(process.cwd(), 'backups')
  fs.mkdirSync(backupDir, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g,'-')
  const destination = path.join(backupDir, `nexora-${stamp}.json`)
  const tables = {}
  for (const name of accountStore.tableNames) {
    tables[name] = (await accountStore.database.prepare(`SELECT * FROM ${name}`).all())
      .map(row => Object.fromEntries(Object.entries(row).map(([key, value]) => [
        key,
        Buffer.isBuffer(value) ? { $type:'Buffer', base64:value.toString('base64') } : value
      ])))
  }
  fs.writeFileSync(destination, JSON.stringify({ format:'nexora-postgresql-json-v1', tables }, null, 2))
  console.log(`PostgreSQL backup created: ${destination}`)
}

main().catch(error => {
  console.error(`PostgreSQL backup failed: ${error.message}`)
  process.exitCode = 1
}).finally(() => accountStore.database.close())
