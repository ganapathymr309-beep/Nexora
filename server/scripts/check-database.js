require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') })
const accountStore = require('../src/database')
const tables = accountStore.database.prepare(`
  SELECT name FROM sqlite_master
  WHERE type='table' AND name NOT LIKE 'sqlite_%'
  ORDER BY name
`).all().map(row => row.name)
const integrity = accountStore.database.prepare('PRAGMA integrity_check').get()
console.log(JSON.stringify({ database:accountStore.databasePath, integrity:integrity.integrity_check, tables }, null, 2))
accountStore.database.close()
