const fs = require('fs')
const path = require('path')
const { AsyncLocalStorage } = require('async_hooks')
const { Pool } = require('pg')
const parseJson = (value, fallback) => {
  try { return value ? JSON.parse(value) : fallback } catch { return fallback }
}

const transactionStorage = new AsyncLocalStorage()
const isTest = process.env.NODE_ENV === 'test'
let pool

if (isTest) {
  const { DataType, newDb } = require('pg-mem')
  const memoryDb = newDb({ autoCreateForeignKeyIndices: true })
  memoryDb.public.registerFunction({
    name: 'length',
    args: [DataType.text],
    returns: DataType.integer,
    implementation: value => value.length
  })
  memoryDb.public.registerFunction({
    name: 'octet_length',
    args: [DataType.bytea],
    returns: DataType.integer,
    implementation: value => value.length
  })
  const TestPool = memoryDb.adapters.createPg().Pool
  pool = new TestPool()
} else {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL must be set to connect to PostgreSQL')
  }
  const databaseHost = new URL(process.env.DATABASE_URL).hostname
  const localHosts = new Set(['localhost', '127.0.0.1', '::1'])
  pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: localHosts.has(databaseHost) ? false : { rejectUnauthorized: true },
    max: 10,
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 30000
  })
}

function bindParameters(sql, params) {
  sql = sql.replace(/\s+COLLATE NOCASE\b/gi, '')
  let values

  if (params.length === 1 && params[0] && typeof params[0] === 'object' &&
    !Array.isArray(params[0]) && !Buffer.isBuffer(params[0])) {
    const namedValues = params[0]
    const positions = new Map()
    values = []
    sql = sql.replace(/@([a-zA-Z_]\w*)/g, (_match, name) => {
      if (!positions.has(name)) {
        positions.set(name, values.length + 1)
        values.push(namedValues[name])
      }
      return `$${positions.get(name)}`
    })
  } else {
    values = params
    let index = 0
    sql = sql.replace(/\?/g, () => `$${++index}`)
  }

  const ignoredInsert = /^\s*INSERT\s+OR\s+IGNORE\s+INTO\b/i.test(sql)
  if (ignoredInsert) {
    sql = sql.replace(/^(\s*)INSERT\s+OR\s+IGNORE\s+INTO\b/i, '$1INSERT INTO')
      .replace(/;\s*$/, '')
    sql += ' ON CONFLICT DO NOTHING'
  }

  return { sql, values }
}

async function query(sql, params = []) {
  const bound = bindParameters(sql, params)
  const client = transactionStorage.getStore() || pool
  return client.query(bound.sql, bound.values)
}

const database = {
  query,
  prepare(sql) {
    return {
      async get(...params) {
        const result = await query(sql, params)
        return result.rows[0]
      },
      async all(...params) {
        const result = await query(sql, params)
        return result.rows
      },
      async run(...params) {
        const result = await query(sql, params)
        return { changes: result.rowCount, rows: result.rows }
      }
    }
  },
  transaction(callback) {
    return async (...args) => {
      if (transactionStorage.getStore()) return callback(...args)
      const client = await pool.connect()
      try {
        await client.query('BEGIN')
        const result = await transactionStorage.run(client, () => callback(...args))
        await client.query('COMMIT')
        return result
      } catch (error) {
        await client.query('ROLLBACK')
        throw error
      } finally {
        client.release()
      }
    }
  },
  close() {
    return pool.end()
  },
  async initialize() {
    const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8')
    for (const statement of schema.split(';').map(part => part.trim()).filter(Boolean)) {
      await query(statement)
    }

    for (const name of [
      '001_initial_nexora_persistence',
      '002_ai_reports_and_interview_mode',
      '003_private_resume_uploads',
      '004_roadmap_week_schedule',
      '006_postgresql_backend'
    ]) {
      await query('INSERT INTO migrations (name) VALUES (?) ON CONFLICT (name) DO NOTHING', [name])
    }

    const progressMigration = '005_remove_synthetic_project_progress'
    const applied = await database.prepare('SELECT 1 FROM migrations WHERE name=?').get(progressMigration)
    if (!applied) {
      await query("UPDATE projects SET progress=0 WHERE status='in_progress' AND progress=10")
      await query('INSERT INTO migrations (name) VALUES (?)', [progressMigration])
    }

    await seedCareers()
    await repository.assessments.ensure()
  }
}

const careers = [
  { id: 'software-developer', title: 'Software Developer', tag: 'Engineering', match: 92, description: 'Build reliable applications and digital products.', skills: ['JavaScript', 'Data Structures', 'Git', 'React', 'SQL'] },
  { id: 'data-analyst', title: 'Data Analyst', tag: 'Data', match: 88, description: 'Turn data into clear decisions and business insights.', skills: ['SQL', 'Python', 'Statistics', 'Excel'] },
  { id: 'ai-engineer', title: 'AI/ML Engineer', tag: 'Artificial Intelligence', match: 84, description: 'Create systems that learn, reason, and automate tasks.', skills: ['Python', 'Machine Learning', 'Math', 'PyTorch'] },
  { id: 'product-manager', title: 'Product Manager', tag: 'Strategy', match: 78, description: 'Connect customer needs, teams, and business outcomes.', skills: ['Research', 'Strategy', 'Communication', 'Analytics'] }
]

async function seedCareers() {
  await database.transaction(async () => {
    for (const career of careers) {
      await database.prepare(`
        INSERT INTO careers (id,title,tag,match_score,description,career_json)
        VALUES (?,?,?,?,?,?) ON CONFLICT (id) DO NOTHING
      `).run(career.id, career.title, career.tag, career.match, career.description, JSON.stringify(career))
      for (const skillName of career.skills) {
        const skillId = `skill-${skillName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`
        await database.prepare(`
          INSERT INTO skills (id,name,category) VALUES (?,?,?) ON CONFLICT DO NOTHING
        `).run(skillId, skillName, career.tag)
        await database.prepare(`
          INSERT INTO career_skills (career_id,skill_id,requirement)
          VALUES (?,?,'required') ON CONFLICT DO NOTHING
        `).run(career.id, skillId)
      }
    }
  })()
}

const repository = require('./repository')(database, parseJson)
const ready = database.initialize()

function now() {
  return new Date().toISOString()
}

async function initializeUser(user, options = {}) {
  await ready
  const demo = Boolean(options.demo)
  const existingProfile = await repository.profile.get(user.id)
  if (!existingProfile || demo) {
    await database.prepare(`
      INSERT INTO student_profiles
        (user_id,name,college,degree,graduation_year,target_career,completion,profile_json,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET
        name=excluded.name,college=excluded.college,degree=excluded.degree,
        graduation_year=excluded.graduation_year,target_career=excluded.target_career,
        completion=excluded.completion,profile_json=excluded.profile_json,updated_at=excluded.updated_at
    `).run(
      user.id,
      existingProfile?.name || user.name || '',
      existingProfile?.college || user.college || '',
      existingProfile?.degree || user.degree || '',
      existingProfile?.graduationYear || user.graduationYear || '',
      demo ? 'Software Developer' : null,
      demo ? 82 : 35,
      demo && existingProfile ? JSON.stringify(existingProfile) : '{}',
      now()
    )
  }

  await repository.portfolio.ensure(user.id)

  if ((await repository.roadmap.listTasks(user.id)).length === 0) {
    const roadmapId = `roadmap-${user.id}`
    await database.prepare(`
      INSERT INTO roadmaps (id,user_id,title,status,career_id,updated_at)
      VALUES (?,?,?,?,?,?) ON CONFLICT (id) DO NOTHING
    `).run(roadmapId, user.id, demo ? 'Software Developer Roadmap' : 'Personal Career Roadmap',
      'active', demo ? 'software-developer' : null, now())
    const tasks = [
      { id: 'sql', name: 'Practise SQL joins', category: 'Database', status: 'in_progress', priority: 'high', duration: 45 },
      { id: 'api', name: 'Build an API portfolio project', category: 'Backend', status: 'in_progress', priority: 'high', duration: 180 },
      { id: 'js', name: 'Master JavaScript fundamentals', category: 'Programming', status: 'completed', priority: 'medium', duration: 90 }
    ]
    for (const task of tasks) {
      await database.prepare(`
        INSERT INTO roadmap_tasks
          (id,roadmap_id,user_id,name,category,status,priority,duration_minutes,prerequisites_json,completed_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?)
      `).run(`${user.id}-${task.id}`, roadmapId, user.id, task.name, task.category,
        task.status, task.priority, task.duration, '[]',
        task.status === 'completed' ? now() : null, now())
    }
  }

  if (demo) await repository.evidence.ensureDemo(user.id)
  await repository.notifications.ensureDefaults(user.id)
  return user
}

async function createUser(user) {
  await ready
  await database.prepare(`
    INSERT INTO users (id,name,email,username,password_hash,college,degree,graduation_year)
    VALUES (?,?,?,?,?,?,?,?)
  `).run(user.id, user.name, user.email, user.username, user.passwordHash,
    user.college, user.degree, user.graduationYear)
}

async function findByEmailOrUsername(value) {
  await ready
  return database.prepare(`
    SELECT * FROM users WHERE LOWER(email)=LOWER(?) OR LOWER(username)=LOWER(?)
  `).get(value, value)
}

async function findById(userId) {
  await ready
  return database.prepare('SELECT * FROM users WHERE id=?').get(userId)
}

module.exports = {
  database,
  repository,
  parseJson,
  ready,
  initialize: () => ready,
  initializeUser,
  createUser,
  findByEmailOrUsername,
  findById,
  tableNames: [
    'migrations', 'users', 'careers', 'skills', 'assessments', 'student_profiles',
    'career_skills', 'career_recommendations', 'career_dna', 'ai_reports', 'roadmaps',
    'roadmap_tasks', 'career_evidence', 'skill_gap_reports', 'projects', 'project_submissions',
    'assessment_attempts', 'interview_sessions', 'interview_feedback', 'resumes', 'resume_uploads',
    'portfolios', 'portfolio_items', 'notifications', 'admin_audit_logs', 'auth_sessions',
    'password_reset_tokens'
  ]
}
