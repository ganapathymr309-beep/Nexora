require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') })
const bcrypt = require('bcryptjs')
const crypto = require('crypto')
const store = require('../src/database')

async function main() {
  const email = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase()
  const password = String(process.env.ADMIN_PASSWORD || '')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('ADMIN_EMAIL must be a valid email')
  }
  if (password.length < 12) {
    throw new Error('ADMIN_PASSWORD must be at least 12 characters')
  }
  await store.ready
  const existing = await store.findByEmailOrUsername(email)
  if (existing) {
    if (existing.role !== 'admin') {
      await store.database.prepare('UPDATE users SET role=?,updated_at=? WHERE id=?')
        .run('admin', new Date().toISOString(), existing.id)
    }
    await store.database.prepare('UPDATE users SET password_hash=?,updated_at=? WHERE id=?')
      .run(await bcrypt.hash(password, 12), new Date().toISOString(), existing.id)
    console.log(`Admin account updated: ${email}`)
  } else {
    const id = `user-${crypto.randomUUID()}`
    await store.createUser({
      id,
      name:'Nexora Administrator',
      email,
      username:'nexora-admin',
      passwordHash:await bcrypt.hash(password,12),
      college:'',
      degree:'',
      graduationYear:''
    })
    await store.database.prepare('UPDATE users SET role=?,updated_at=? WHERE id=?')
      .run('admin',new Date().toISOString(),id)
    console.log(`Admin account created: ${email}`)
  }
  await store.repository.admin.audit(existing?.id || null,'admin.bootstrap',{ email })
}

main().catch(error=>{
  console.error(error.message)
  process.exit(1)
}).finally(() => store.database.close())
