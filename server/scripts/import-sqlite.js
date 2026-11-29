require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') })
const fs = require('fs')
const path = require('path')
const SQLiteDatabase = require('better-sqlite3')
const accountStore = require('../src/database')

const updatedSeedTables = new Set(['careers', 'skills', 'assessments'])
const keyColumns = {
  careers: ['id'],
  skills: ['id'],
  assessments: ['id']
}
const timestampColumns = new Set([
  'applied_at', 'created_at', 'updated_at', 'event_date', 'submitted_at',
  'completed_at', 'expires_at', 'revoked_at', 'used_at'
])

function quoteIdentifier(identifier) {
  return `"${identifier.replace(/"/g, '""')}"`
}

async function importSqlite(sourcePath) {
  const resolvedSource = path.resolve(sourcePath)
  if (!fs.existsSync(resolvedSource)) throw new Error(`SQLite source database not found: ${resolvedSource}`)

  const source = new SQLiteDatabase(resolvedSource, { readonly: true, fileMustExist: true })
  try {
    await accountStore.ready
    const sourceTables = new Set(source.prepare(
      "SELECT name FROM sqlite_master WHERE type='table'"
    ).all().map(row => row.name))
    const imported = {}

    await accountStore.database.transaction(async () => {
      for (const table of accountStore.tableNames) {
        if (!sourceTables.has(table)) continue
        const sourceColumns = source.pragma(`table_info("${table}")`).map(column => column.name)
        const targetColumnRows = await accountStore.database.prepare(`
          SELECT column_name FROM information_schema.columns
          WHERE table_schema=current_schema() AND table_name=?
        `).all(table)
        const targetColumns = new Set(targetColumnRows.map(column => column.column_name))
        const columns = sourceColumns.filter(column => targetColumns.has(column))
        if (!columns.length) continue
        const quotedTable = quoteIdentifier(table)
        const quotedColumns = columns.map(quoteIdentifier)
        const rows = source.prepare(`SELECT ${quotedColumns.join(',')} FROM ${quotedTable}`).all()
        const key = keyColumns[table] || []
        const updateExistingSeeds = updatedSeedTables.has(table)
        const updates = columns.filter(column => !key.includes(column))
        const conflictSql = updateExistingSeeds && updates.length
          ? `ON CONFLICT (${key.map(quoteIdentifier).join(',')}) DO UPDATE SET ${updates.map(column =>
            `${quoteIdentifier(column)}=EXCLUDED.${quoteIdentifier(column)}`).join(',')}`
          : 'ON CONFLICT DO NOTHING'
        const insert = accountStore.database.prepare(`
          INSERT INTO ${quotedTable} (${quotedColumns.join(',')})
          VALUES (${columns.map(() => '?').join(',')})
          ${conflictSql}
        `)
        let count = 0
        for (const row of rows) {
          const presentColumns = columns.filter(column =>
            !(timestampColumns.has(column) && (row[column] === '' || row[column] === null))
          )
          const values = presentColumns.map(column => row[column])
          if (presentColumns.length !== columns.length) {
            const placeholders = presentColumns.map(() => '?').join(',')
            const selectedColumns = presentColumns.map(quoteIdentifier).join(',')
            const importWithoutEmptyDates = accountStore.database.prepare(`
              INSERT INTO ${quotedTable} (${selectedColumns})
              VALUES (${placeholders})
              ON CONFLICT DO NOTHING
            `)
            await importWithoutEmptyDates.run(...values)
          } else {
            await insert.run(...values)
          }
          count += 1
        }
        imported[table] = count
      }
    })()
    return imported
  } finally {
    source.close()
  }
}

async function main() {
  const sourcePath = process.argv[2] || path.join(__dirname, '..', 'data', 'accounts.sqlite')
  const imported = await importSqlite(sourcePath)
  console.log(`SQLite data imported into PostgreSQL: ${JSON.stringify(imported)}`)
}

if (require.main === module) {
  main().catch(error => {
    console.error(`SQLite import failed: ${error.message}`)
    process.exitCode = 1
  }).finally(() => accountStore.database.close())
}

module.exports = importSqlite
