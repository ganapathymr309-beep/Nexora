require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') })
const accountStore = require('../src/database')

async function main() {
  await accountStore.ready
  const tables = []
  for (const name of accountStore.tableNames) {
    const result = await accountStore.database.prepare(`SELECT COUNT(*) AS count FROM ${name}`).get()
    tables.push({ name, rows:Number(result.count) })
  }
  console.log(JSON.stringify({ database:'PostgreSQL', tables }, null, 2))
}

main().catch(error => {
  console.error(`PostgreSQL check failed: ${error.message}`)
  process.exitCode = 1
}).finally(() => accountStore.database.close())
