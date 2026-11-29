require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') })
const accountStore = require('../src/database')

async function main() {
  await accountStore.ready
  await accountStore.database.prepare('SELECT 1').get()
  console.log('PostgreSQL schema is ready.')
}

main().catch(error => {
  console.error(`PostgreSQL migration failed: ${error.message}`)
  process.exitCode = 1
}).finally(() => accountStore.database.close())
