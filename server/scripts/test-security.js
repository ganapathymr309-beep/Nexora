process.env.ACCOUNTS_DB_PATH = require('path').join(__dirname, '..', 'data', 'security-test.sqlite')
const fs = require('fs')
const crypto = require('crypto')
const bcrypt = require('bcryptjs')
const store = require('../src/database')

async function main() {
  const userId = `security-user-${crypto.randomUUID()}`
  store.createUser({
    id:userId,
    name:'Security Test',
    email:`${crypto.randomUUID()}@example.com`,
    username:`sec-${crypto.randomBytes(4).toString('hex')}`,
    passwordHash:await bcrypt.hash('old-password',4),
    college:'',
    degree:'',
    graduationYear:''
  })
  const jti = crypto.randomUUID()
  store.repository.auth.createSession(userId,jti,new Date(Date.now()+60000).toISOString())
  const activeBefore = store.repository.auth.sessionIsActive(jti,userId)
  store.repository.auth.revokeSession(jti,userId)
  const activeAfter = store.repository.auth.sessionIsActive(jti,userId)

  const reset = store.repository.auth.createResetToken(userId)
  const resetUser = store.repository.auth.resetPassword(reset.token,await bcrypt.hash('new-password',4))
  const reused = store.repository.auth.resetPassword(reset.token,await bcrypt.hash('another-password',4))
  const role = store.database.prepare('SELECT role FROM users WHERE id=?').get(userId).role

  store.database.close()
  fs.rmSync(store.databasePath,{ force:true })
  for (const suffix of ['-wal','-shm']) fs.rmSync(store.databasePath+suffix,{ force:true })

  const checks = { activeBefore, activeAfter:!activeAfter, resetUser:resetUser===userId,
    resetReuseBlocked:reused===null, studentRoleByDefault:role==='student' }
  const failed = Object.entries(checks).filter(([,passed])=>!passed)
  if (failed.length) throw new Error(`Security checks failed: ${failed.map(([name])=>name).join(', ')}`)
  console.log('Security checks passed:',Object.keys(checks).join(', '))
}

main().catch(error=>{ console.error(error.message); process.exit(1) })
