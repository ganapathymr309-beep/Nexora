require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') })
const fs = require('fs')
const path = require('path')
const accountStore = require('../src/database')
const backupDir = process.env.BACKUP_DIR
  ? path.resolve(process.env.BACKUP_DIR)
  : path.resolve(process.cwd(), 'backups')
fs.mkdirSync(backupDir, { recursive: true })
const stamp = new Date().toISOString().replace(/[:.]/g,'-')
const destination = path.join(backupDir, `nexora-${stamp}.sqlite`)
accountStore.database.backup(destination).then(() => {
  console.log(`Backup created: ${destination}`)
  accountStore.database.close()
}).catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
