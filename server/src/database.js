const Database = require('better-sqlite3')
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const configuredPath = process.env.ACCOUNTS_DB_PATH || path.join(__dirname, '..', 'data', 'accounts.sqlite')
const databasePath = path.isAbsolute(configuredPath)
  ? configuredPath
  : path.resolve(process.cwd(), configuredPath)
fs.mkdirSync(path.dirname(databasePath), { recursive: true })

const database = new Database(databasePath)
database.pragma('foreign_keys = ON')
database.pragma('journal_mode = WAL')
database.pragma('secure_delete = ON')

database.exec(`
  CREATE TABLE IF NOT EXISTS migrations (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS auth_sessions (
    jti TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    revoked_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    college TEXT NOT NULL DEFAULT '',
    degree TEXT NOT NULL DEFAULT '',
    graduation_year TEXT NOT NULL DEFAULT '',
    role TEXT NOT NULL DEFAULT 'student',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS student_profiles (
    user_id TEXT PRIMARY KEY,
    name TEXT NOT NULL DEFAULT '',
    college TEXT NOT NULL DEFAULT '',
    degree TEXT NOT NULL DEFAULT '',
    graduation_year TEXT NOT NULL DEFAULT '',
    target_career TEXT,
    completion INTEGER NOT NULL DEFAULT 35,
    profile_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS careers (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    tag TEXT NOT NULL DEFAULT '',
    match_score INTEGER NOT NULL DEFAULT 0,
    description TEXT NOT NULL DEFAULT '',
    career_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS skills (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    category TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS career_skills (
    career_id TEXT NOT NULL,
    skill_id TEXT NOT NULL,
    requirement TEXT NOT NULL DEFAULT 'required',
    PRIMARY KEY (career_id, skill_id),
    FOREIGN KEY (career_id) REFERENCES careers(id) ON DELETE CASCADE,
    FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS career_recommendations (
    user_id TEXT NOT NULL,
    career_id TEXT NOT NULL,
    match_score INTEGER NOT NULL DEFAULT 0,
    reason TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, career_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (career_id) REFERENCES careers(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS career_dna (
    user_id TEXT PRIMARY KEY,
    answers_json TEXT NOT NULL DEFAULT '[]',
    profile_label TEXT NOT NULL DEFAULT '',
    summary TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS ai_reports (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    report_type TEXT NOT NULL,
    provider_mode TEXT NOT NULL,
    model TEXT,
    report_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS roadmaps (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    career_id TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (career_id) REFERENCES careers(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS roadmap_tasks (
    id TEXT PRIMARY KEY,
    roadmap_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Personal',
    status TEXT NOT NULL DEFAULT 'in_progress',
    priority TEXT NOT NULL DEFAULT 'medium',
    duration_minutes INTEGER NOT NULL DEFAULT 45,
    week_number INTEGER CHECK (week_number IS NULL OR week_number BETWEEN 1 AND 520),
    prerequisites_json TEXT NOT NULL DEFAULT '[]',
    completed_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (roadmap_id) REFERENCES roadmaps(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS career_evidence (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    skill TEXT NOT NULL,
    level TEXT NOT NULL CHECK (level IN ('CLAIMED','SUPPORTED','VERIFIED')),
    source TEXT NOT NULL,
    metadata_json TEXT NOT NULL DEFAULT '{}',
    event_date TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS skill_gap_reports (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    career_id TEXT,
    report_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (career_id) REFERENCES careers(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    project_key TEXT NOT NULL,
    title TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'recommended',
    difficulty TEXT NOT NULL DEFAULT '',
    technologies_json TEXT NOT NULL DEFAULT '[]',
    progress INTEGER NOT NULL DEFAULT 0,
    project_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, project_key),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS project_submissions (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    submission_json TEXT NOT NULL DEFAULT '{}',
    submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS assessments (
    id TEXT PRIMARY KEY,
    skill TEXT NOT NULL UNIQUE,
    questions_json TEXT NOT NULL DEFAULT '[]',
    pass_score INTEGER NOT NULL DEFAULT 70,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS assessment_attempts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    assessment_id TEXT,
    skill TEXT NOT NULL,
    score INTEGER NOT NULL,
    answers_json TEXT NOT NULL DEFAULT '[]',
    explanations_json TEXT NOT NULL DEFAULT '[]',
    correct_count INTEGER NOT NULL DEFAULT 0,
    total_count INTEGER NOT NULL DEFAULT 0,
    passed INTEGER NOT NULL DEFAULT 0,
    submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (assessment_id) REFERENCES assessments(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS interview_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    career TEXT NOT NULL,
    type TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    question TEXT NOT NULL,
    answer TEXT,
    status TEXT NOT NULL DEFAULT 'in_progress',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS interview_feedback (
    id TEXT PRIMARY KEY,
    interview_id TEXT NOT NULL UNIQUE,
    user_id TEXT NOT NULL,
    feedback_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (interview_id) REFERENCES interview_sessions(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS resumes (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    text TEXT NOT NULL,
    analysis_json TEXT NOT NULL DEFAULT '{}',
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS resume_uploads (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    original_filename TEXT NOT NULL CHECK (length(original_filename) BETWEEN 1 AND 255),
    mime_type TEXT NOT NULL CHECK (mime_type IN (
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    )),
    size_bytes INTEGER NOT NULL CHECK (size_bytes BETWEEN 1 AND 5242880),
    content BLOB NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK (length(content) = size_bytes),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS portfolios (
    user_id TEXT PRIMARY KEY,
    public INTEGER NOT NULL DEFAULT 0,
    introduction TEXT NOT NULL DEFAULT '',
    career_goals TEXT NOT NULL DEFAULT '',
    portfolio_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS portfolio_items (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    item_type TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    item_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'general',
    title TEXT NOT NULL,
    read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id TEXT PRIMARY KEY,
    actor_user_id TEXT,
    action TEXT NOT NULL,
    details_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE INDEX IF NOT EXISTS idx_profiles_target ON student_profiles(target_career);
  CREATE INDEX IF NOT EXISTS idx_roadmap_tasks_user_status ON roadmap_tasks(user_id, status);
  CREATE INDEX IF NOT EXISTS idx_evidence_user ON career_evidence(user_id, event_date);
  CREATE INDEX IF NOT EXISTS idx_projects_user ON projects(user_id, status);
  CREATE INDEX IF NOT EXISTS idx_attempts_user ON assessment_attempts(user_id, submitted_at);
  CREATE INDEX IF NOT EXISTS idx_interviews_user ON interview_sessions(user_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_resumes_user ON resumes(user_id, updated_at);
  CREATE INDEX IF NOT EXISTS idx_resume_uploads_user_created ON resume_uploads(user_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_portfolio_items_user ON portfolio_items(user_id, item_type);
  CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, read);
  CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id, revoked_at);
  CREATE INDEX IF NOT EXISTS idx_reset_tokens_user ON password_reset_tokens(user_id, expires_at);
  CREATE INDEX IF NOT EXISTS idx_ai_reports_user_type ON ai_reports(user_id, report_type, created_at);
`)

function columnExists(table, column) {
  return database.prepare(`PRAGMA table_info(${table})`).all().some(item => item.name === column)
}
if (!columnExists('users', 'role')) {
  database.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'student'")
}
if (!columnExists('users', 'updated_at')) {
  database.exec("ALTER TABLE users ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''")
}
if (!columnExists('interview_sessions', 'ai_mode')) {
  database.exec("ALTER TABLE interview_sessions ADD COLUMN ai_mode TEXT NOT NULL DEFAULT 'demo'")
}
if (!columnExists('roadmap_tasks', 'week_number')) {
  database.exec('ALTER TABLE roadmap_tasks ADD COLUMN week_number INTEGER')
}

database.prepare('INSERT OR IGNORE INTO migrations (name) VALUES (?)')
  .run('001_initial_nexora_persistence')
database.prepare('INSERT OR IGNORE INTO migrations (name) VALUES (?)')
  .run('002_ai_reports_and_interview_mode')
database.prepare('INSERT OR IGNORE INTO migrations (name) VALUES (?)')
  .run('003_private_resume_uploads')
database.prepare('INSERT OR IGNORE INTO migrations (name) VALUES (?)')
  .run('004_roadmap_week_schedule')
const projectProgressMigration = '005_remove_synthetic_project_progress'
if (!database.prepare('SELECT 1 FROM migrations WHERE name=?').get(projectProgressMigration)) {
  database.prepare("UPDATE projects SET progress=0 WHERE status='in_progress' AND progress=10").run()
  database.prepare('INSERT INTO migrations (name) VALUES (?)').run(projectProgressMigration)
}

function parseJson(value, fallback) {
  try { return value ? JSON.parse(value) : fallback } catch { return fallback }
}

function seedCareers() {
  const careers = [
    { id: 'software-developer', title: 'Software Developer', tag: 'Engineering', match: 92, description: 'Build reliable applications and digital products.', skills: ['JavaScript', 'Data Structures', 'Git', 'React', 'SQL'] },
    { id: 'data-analyst', title: 'Data Analyst', tag: 'Data', match: 88, description: 'Turn data into clear decisions and business insights.', skills: ['SQL', 'Python', 'Statistics', 'Excel'] },
    { id: 'ai-engineer', title: 'AI/ML Engineer', tag: 'Artificial Intelligence', match: 84, description: 'Create systems that learn, reason, and automate tasks.', skills: ['Python', 'Machine Learning', 'Math', 'PyTorch'] },
    { id: 'product-manager', title: 'Product Manager', tag: 'Strategy', match: 78, description: 'Connect customer needs, teams, and business outcomes.', skills: ['Research', 'Strategy', 'Communication', 'Analytics'] }
  ]
  const insertCareer = database.prepare(`INSERT OR IGNORE INTO careers (id,title,tag,match_score,description,career_json) VALUES (@id,@title,@tag,@match,@description,@json)`)
  const insertSkill = database.prepare(`INSERT OR IGNORE INTO skills (id,name,category) VALUES (@id,@name,@category)`)
  const insertCareerSkill = database.prepare(`INSERT OR IGNORE INTO career_skills (career_id,skill_id,requirement) VALUES (?,?, 'required')`)
  const transaction = database.transaction(() => {
    for (const career of careers) {
      insertCareer.run({ ...career, match: career.match, json: JSON.stringify(career) })
      for (const skillName of career.skills) {
        const skillId = `skill-${skillName.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')}`
        insertSkill.run({ id: skillId, name: skillName, category: career.tag })
        insertCareerSkill.run(career.id, skillId)
      }
    }
  })
  transaction()
}
seedCareers()

const insertUser = database.prepare(`
  INSERT INTO users (id, name, email, username, password_hash, college, degree, graduation_year)
  VALUES (@id, @name, @email, @username, @passwordHash, @college, @degree, @graduationYear)
`)
const findByEmailOrUsername = database.prepare(`
  SELECT * FROM users WHERE email = ? COLLATE NOCASE OR username = ? COLLATE NOCASE
`)
const findById = database.prepare('SELECT * FROM users WHERE id = ?')

function now() { return new Date().toISOString() }

const statements = {
  profileUpsert: database.prepare(`
    INSERT INTO student_profiles (user_id,name,college,degree,graduation_year,target_career,completion,profile_json,updated_at)
    VALUES (@user_id,@name,@college,@degree,@graduation_year,@target_career,@completion,@profile_json,@updated_at)
    ON CONFLICT(user_id) DO UPDATE SET name=excluded.name, college=excluded.college, degree=excluded.degree,
      graduation_year=excluded.graduation_year, target_career=excluded.target_career,
      completion=excluded.completion, profile_json=excluded.profile_json, updated_at=excluded.updated_at
  `),
  roadmapInsert: database.prepare(`
    INSERT INTO roadmaps (id,user_id,title,status,career_id,updated_at)
    VALUES (@id,@user_id,@title,@status,@career_id,@updated_at)
  `),
  taskInsert: database.prepare(`
    INSERT INTO roadmap_tasks (id,roadmap_id,user_id,name,category,status,priority,duration_minutes,prerequisites_json,completed_at,updated_at)
    VALUES (@id,@roadmap_id,@user_id,@name,@category,@status,@priority,@duration_minutes,@prerequisites_json,@completed_at,@updated_at)
  `),
  taskUpdate: database.prepare(`
    UPDATE roadmap_tasks SET status=@status, name=COALESCE(@name,name), completed_at=@completed_at, updated_at=@updated_at
    WHERE id=@id AND user_id=@user_id
  `),
  portfolioUpsert: database.prepare(`
    INSERT INTO portfolios (user_id,public,introduction,career_goals,portfolio_json,updated_at)
    VALUES (@user_id,@public,@introduction,@career_goals,@portfolio_json,@updated_at)
    ON CONFLICT(user_id) DO UPDATE SET public=excluded.public, introduction=excluded.introduction,
      career_goals=excluded.career_goals, portfolio_json=excluded.portfolio_json, updated_at=excluded.updated_at
  `),
  notificationInsert: database.prepare(`
    INSERT OR IGNORE INTO notifications (id,user_id,type,title,read,created_at)
    VALUES (@id,@user_id,@type,@title,@read,@created_at)
  `),
  evidenceInsert: database.prepare(`
    INSERT INTO career_evidence (id,user_id,skill,level,source,metadata_json,event_date)
    VALUES (@id,@user_id,@skill,@level,@source,@metadata_json,@event_date)
  `)
}

const repository = require('./repository')(database, parseJson)

function initializeUser(user, options = {}) {
  const demo = Boolean(options.demo)
  const existingProfile = repository.profile.get(user.id)
  if (!existingProfile) {
    statements.profileUpsert.run({
      user_id: user.id,
      name: user.name || '',
      college: user.college || '',
      degree: user.degree || '',
      graduation_year: user.graduationYear || '',
      target_career: demo ? 'Software Developer' : null,
      completion: demo ? 82 : 35,
      profile_json: '{}',
      updated_at: now()
    })
  } else if (demo) {
    statements.profileUpsert.run({
      user_id: user.id,
      name: existingProfile.name || user.name || '',
      college: existingProfile.college || user.college || '',
      degree: existingProfile.degree || user.degree || '',
      graduation_year: existingProfile.graduationYear || user.graduationYear || '',
      target_career: 'Software Developer',
      completion: 82,
      profile_json: JSON.stringify(existingProfile),
      updated_at: now()
    })
  }

  repository.portfolio.ensure(user.id)

  if (repository.roadmap.listTasks(user.id).length === 0) {
    const roadmapId = `roadmap-${user.id}`
    database.prepare(`INSERT OR IGNORE INTO roadmaps (id,user_id,title,status,career_id,updated_at)
      VALUES (?,?,?,?,?,?)`).run(roadmapId, user.id, demo ? 'Software Developer Roadmap' : 'Personal Career Roadmap', 'active',
      demo ? 'software-developer' : null, now())
    const tasks = demo
      ? [
          { id:'sql',name:'Practise SQL joins',category:'Database',status:'in_progress',priority:'high',duration:45 },
          { id:'api',name:'Build an API portfolio project',category:'Backend',status:'in_progress',priority:'high',duration:180 },
          { id:'js',name:'Master JavaScript fundamentals',category:'Programming',status:'completed',priority:'medium',duration:90 }
        ]
      : [
          { id:'sql',name:'Practise SQL joins',category:'Database',status:'in_progress',priority:'high',duration:45 },
          { id:'api',name:'Build an API portfolio project',category:'Backend',status:'in_progress',priority:'high',duration:180 },
          { id:'js',name:'Master JavaScript fundamentals',category:'Programming',status:'completed',priority:'medium',duration:90 }
        ]
    for (const task of tasks) {
      statements.taskInsert.run({
        id: `${user.id}-${task.id}`, roadmap_id: roadmapId, user_id: user.id, name: task.name, category: task.category,
        status: task.status, priority: task.priority, duration_minutes: task.duration,
        prerequisites_json: '[]', completed_at: task.status === 'completed' ? now() : null, updated_at: now()
      })
    }
  }

  if (demo) {
    repository.evidence.ensureDemo(user.id)
  }
  repository.notifications.ensureDefaults(user.id)
  return user
}

module.exports = {
  database,
  databasePath,
  repository,
  parseJson,
  initializeUser,
  createUser(user) {
    insertUser.run({
      id: user.id,
      name: user.name,
      email: user.email,
      username: user.username,
      passwordHash: user.passwordHash,
      college: user.college,
      degree: user.degree,
      graduationYear: user.graduationYear
    })
    initializeUser(user)
    return user
  },
  findByEmailOrUsername(value) { return findByEmailOrUsername.get(value, value) },
  findById(id) { return findById.get(id) }
}
