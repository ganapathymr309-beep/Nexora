process.env.NODE_ENV = 'test'
const crypto = require('crypto')
const bcrypt = require('bcryptjs')
const store = require('../src/database')

async function main() {
  await store.ready
  const userId = `security-user-${crypto.randomUUID()}`
  await store.createUser({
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
  await store.repository.auth.createSession(userId,jti,new Date(Date.now()+60000).toISOString())
  const activeBefore = await store.repository.auth.sessionIsActive(jti,userId)
  await store.repository.auth.revokeSession(jti,userId)
  const activeAfter = await store.repository.auth.sessionIsActive(jti,userId)

  const reset = await store.repository.auth.createResetToken(userId)
  const resetUser = await store.repository.auth.resetPassword(reset.token,await bcrypt.hash('new-password',4))
  const reused = await store.repository.auth.resetPassword(reset.token,await bcrypt.hash('another-password',4))
  const role = await store.database.prepare('SELECT role FROM users WHERE id=?').get(userId)
  await store.database.close()

  const checks = { activeBefore, activeAfter:!activeAfter, resetUser:resetUser===userId,
    resetReuseBlocked:reused===null, studentRoleByDefault:role.role==='student' }
  const failed = Object.entries(checks).filter(([,passed])=>!passed)
  if (failed.length) throw new Error(`Security checks failed: ${failed.map(([name])=>name).join(', ')}`)
  console.log('Security checks passed:',Object.keys(checks).join(', '))
}

main().catch(async error=>{
  console.error(error.message)
  await store.database.close()
  process.exit(1)
})
