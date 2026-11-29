require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') })
const fs = require('fs')
const path = require('path')
const accountStore = require('../src/database')

const source = process.argv[2]
if (!source) {
  console.error('Usage: npm run db:restore -- <backup-file.json>')
  process.exit(1)
}

const resolvedSource = path.resolve(process.cwd(), source)
if (!fs.existsSync(resolvedSource)) {
  console.error(`Backup file not found: ${resolvedSource}`)
  process.exit(1)
}

function decodeValue(value) {
  if (value && value.$type === 'Buffer' && typeof value.base64 === 'string') {
    return Buffer.from(value.base64, 'base64')
  }
  return value
}

async function main() {
  const backup = JSON.parse(fs.readFileSync(resolvedSource, 'utf8'))
  if (backup.format !== 'nexora-postgresql-json-v1' || !backup.tables || typeof backup.tables !== 'object') {
    throw new Error('Unsupported or invalid Nexora database backup.')
  }
  if (accountStore.tableNames.some(name => !Object.prototype.hasOwnProperty.call(backup.tables, name))) {
    throw new Error('Backup is incomplete; the database was not changed.')
  }
  for (const name of Object.keys(backup.tables)) {
    if (!accountStore.tableNames.includes(name) || !Array.isArray(backup.tables[name])) {
      throw new Error('Backup contains an unknown table or invalid row list.')
    }
  }

  await accountStore.ready
  const restore = accountStore.database.transaction(async () => {
    for (const name of [...accountStore.tableNames].reverse()) {
      await accountStore.database.prepare(`DELETE FROM ${name}`).run()
    }
    for (const name of accountStore.tableNames) {
      const rows = backup.tables[name] || []
      if (!rows.length) continue
      const fields = await accountStore.database.query(`SELECT * FROM ${name} LIMIT 0`)
      const knownColumns = new Set(fields.fields.map(field => field.name))
      for (const row of rows) {
        const columns = Object.keys(row)
        if (!columns.length || columns.some(column => !knownColumns.has(column) || !/^[a-z_][a-z0-9_]*$/i.test(column))) {
          throw new Error(`Backup contains invalid columns for ${name}.`)
        }
        const placeholders = columns.map(() => '?').join(',')
        await accountStore.database.prepare(`
          INSERT INTO ${name} (${columns.join(',')}) VALUES (${placeholders})
        `).run(...columns.map(column => decodeValue(row[column])))
      }
    }
  })
  await restore()
  console.log(`PostgreSQL database restored from ${resolvedSource}`)
}

main().catch(error => {
  console.error(`PostgreSQL restore failed: ${error.message}`)
  process.exitCode = 1
}).finally(() => accountStore.database.close())
