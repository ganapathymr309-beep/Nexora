if (process.env.NODE_ENV !== 'test') require('dotenv').config()
const express = require('express')
const cors = require('cors')
const helmet = require('helmet')
const rateLimit = require('express-rate-limit')
const jwt = require('jsonwebtoken')
const bcrypt = require('bcryptjs')
const mongoose = require('mongoose')
const multer = require('multer')
const path = require('path')
const fs = require('fs')
const ai = require('./ai')

const requiredEnvironmentErrors = []
const isProduction = process.env.NODE_ENV === 'production'
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  requiredEnvironmentErrors.push('JWT_SECRET must be set to at least 32 characters')
}
if (process.env.PORT && (!/^\d+$/.test(process.env.PORT) || Number(process.env.PORT) < 1 || Number(process.env.PORT) > 65535)) {
  requiredEnvironmentErrors.push('PORT must be a number between 1 and 65535')
}
if (isProduction) {
  const origins = (process.env.CLIENT_URL || '').split(',').map(origin => origin.trim()).filter(Boolean)
  if (!origins.length) {
    requiredEnvironmentErrors.push('CLIENT_URL must contain at least one HTTPS frontend origin in production')
  } else if (origins.some(origin => {
    try {
      const url = new URL(origin)
      return url.protocol !== 'https:' || url.origin !== origin
    } catch {
      return true
    }
  })) {
    requiredEnvironmentErrors.push('Every production CLIENT_URL entry must be an HTTPS origin without a path')
  }
  if (!process.env.DATABASE_URL) {
    requiredEnvironmentErrors.push('DATABASE_URL must be set to connect to PostgreSQL')
  }
  if (process.env.RESET_DEMO_ENABLED === 'true') {
    requiredEnvironmentErrors.push('RESET_DEMO_ENABLED cannot be true in production')
  }
}
requiredEnvironmentErrors.push(...ai.configurationErrors())
if (requiredEnvironmentErrors.length) {
  console.error(`Nexora startup configuration error:\n- ${requiredEnvironmentErrors.join('\n- ')}`)
  process.exit(1)
}

const accountStore = require('./database')
const repository = accountStore.repository
const app = express()
const port = process.env.PORT || 5000
const jwtSecret = process.env.JWT_SECRET

if (process.env.MONGODB_URI) {
  mongoose.connect(process.env.MONGODB_URI)
    .then(() => console.log('MongoDB connected'))
    .catch(error => console.warn('MongoDB unavailable; using demo memory:', error.message))
}

const configuredUploadDir = process.env.UPLOAD_TEMP_DIR
const uploadDir = configuredUploadDir
  ? path.resolve(configuredUploadDir)
  : path.join(__dirname, '..', 'uploads')
fs.mkdirSync(uploadDir, { recursive: true, mode: 0o700 })
const upload = multer({
  storage: multer.diskStorage({
    destination(req, file, cb) { cb(null, uploadDir) },
    filename(req, file, cb) {
      const safeExtension = file.mimetype === 'application/pdf' ? '.pdf' : '.docx'
      cb(null, `${require('crypto').randomUUID()}${safeExtension}`)
    }
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = ['application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document']
    cb(null, allowed.includes(file.mimetype))
  }
})

app.disable('x-powered-by')
if (isProduction) app.set('trust proxy', 1)
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'same-origin' },
  crossOriginEmbedderPolicy: false
}))
const allowedOrigins = new Set([
  ...(isProduction ? [] : ['http://localhost:5173', 'http://127.0.0.1:5173']),
  ...(process.env.CLIENT_URL || '').split(',').map(origin => origin.trim()).filter(Boolean)
])
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) return callback(null, true)
    return callback(new Error('Origin is not allowed by CORS'))
  }
}))
app.use(express.json({ limit: '1mb' }))
const apiLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders:true, legacyHeaders:false })
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders:true,
  legacyHeaders:false,
  skip: req => process.env.NODE_ENV === 'test' && req.get('x-test-disable-rate-limit') === 'true'
})
const aiLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit:30, standardHeaders:true, legacyHeaders:false })
const uploadLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit:15, standardHeaders:true, legacyHeaders:false })
app.use('/api/', apiLimiter)

const careerPreferenceQuestions = [
  'I enjoy solving complex problems',
  'I prefer working with people',
  'I am curious about how products are built',
  'I like analysing patterns in data'
]

const careerCatalogue = [
  { id: 'software-developer', title: 'Software Developer', match: 92,
    requiredSkills: ['JavaScript', 'Data Structures', 'Git', 'React', 'SQL'],
    description: 'Build reliable applications and digital products.' },
  { id: 'data-analyst', title: 'Data Analyst', match: 88,
    requiredSkills: ['SQL', 'Python', 'Statistics', 'Excel'],
    description: 'Turn data into clear decisions and business insights.' },
  { id: 'ai-engineer', title: 'AI/ML Engineer', match: 84,
    requiredSkills: ['Python', 'Machine Learning', 'Math', 'PyTorch'],
    description: 'Create systems that learn, reason, and automate tasks.' },
  { id: 'product-manager', title: 'Product Manager', match: 78,
    requiredSkills: ['Research', 'Strategy', 'Communication', 'Analytics'],
    description: 'Connect customer needs, teams, and business outcomes.' }
]

async function getStudentContext(userId) {
  const [storedProfile,storedEvidence,careerDna,roadmap,projects,assessments,interviews] = await Promise.all([
    repository.profile.get(userId),
    repository.evidence.list(userId),
    repository.careerDna.get(userId),
    repository.roadmap.listTasks(userId),
    repository.projects.list(userId),
    repository.assessments.history(userId),
    repository.interviews.list(userId)
  ])
  const profile = storedProfile || {}
  const evidence = storedEvidence.slice(0,20).map(item => ({
    skill:item.skill, level:item.level, source:item.source, date:item.date
  }))
  const levelScores = { CLAIMED:25, SUPPORTED:60, VERIFIED:100 }
  const evidenceBySkill = new Map()
  for (const item of evidence) {
    const key = item.skill.toLowerCase()
    evidenceBySkill.set(key, Math.max(evidenceBySkill.get(key) || 0, levelScores[item.level] || 0))
  }
  const skillLevels = [...evidenceBySkill.entries()].map(([skill, score]) => ({
    skill,
    score,
    level: score >= 100 ? 'Advanced' : score >= 60 ? 'Intermediate' : 'Beginner'
  }))
  const overallEvidenceScore = skillLevels.length
    ? Math.round(skillLevels.reduce((sum, item) => sum + item.score, 0) / skillLevels.length)
    : 0
  const targetCareer = profile.targetCareer || ''
  const role = careerCatalogue.find(item => item.title === targetCareer)
  const targetSkills = role?.requiredSkills || []
  const targetSkillLevels = targetSkills.map(skill => {
    const score = evidenceBySkill.get(skill.toLowerCase()) || 0
    return {
      skill,
      score,
      level:score >= 80 ? 'Advanced' : score >= 40 ? 'Intermediate' : 'Beginner'
    }
  })
  const roleEvidenceScore = targetSkillLevels.length
    ? Math.round(targetSkillLevels.reduce((sum, item) => sum + item.score, 0) / targetSkillLevels.length)
    : overallEvidenceScore
  const overallSkillLevel = roleEvidenceScore >= 80
    ? 'Advanced'
    : roleEvidenceScore >= 40 ? 'Intermediate' : 'Beginner'
  const supported = new Set(evidence.filter(item => item.level !== 'CLAIMED').map(item => item.skill.toLowerCase()))
  const missingSkills = targetSkills.filter(skill => !supported.has(skill.toLowerCase()))
  return {
    profile:{
      targetCareer,
      college:profile.college || '',
      degree:profile.degree || '',
      graduationYear:profile.graduationYear || '',
      studyHoursPerWeek:profile.studyHoursPerWeek || null,
      learningDurationWeeks:profile.learningDurationWeeks || null
    },
    careerPreferences:careerDna
      ? { questions:careerPreferenceQuestions, answers:careerDna.answers }
      : null,
    targetCareer,
    targetSkills,
    targetSkillLevels,
    missingSkills,
    evidence,
    skillLevels,
    overallSkillLevel,
    roadmap:roadmap.slice(0,20),
    projects:projects.slice(0,10).map(item => ({
      id:item.id,title:item.title,status:item.status,progress:item.progress
    })),
    assessments:assessments.slice(0,10).map(item => ({
      skill:item.skill,score:item.score,submittedAt:item.submittedAt
    })),
    interviews:interviews.slice(0,10).map(item => ({
      career:item.career,type:item.type,status:item.status,createdAt:item.createdAt
    }))
  }
}

async function saveAiReport(userId, type, result) {
  return repository.aiReports.save(userId,type,result.mode,result.model,result.data)
}

async function readinessWithAi(userId) {
  const [readiness,aiAnalysis,skillGapAnalysis] = await Promise.all([
    repository.readiness.get(userId),
    repository.aiReports.latest(userId,'hireReady'),
    repository.aiReports.latest(userId,'skillGaps')
  ])
  return {
    ...readiness,
    aiAnalysis,
    skillGapAnalysis
  }
}

async function auth(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').trim().split(/\s+/)
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Authentication required' })
  }
  let payload
  try {
    payload = jwt.verify(token, jwtSecret, { algorithms:['HS256'], issuer:'nexora', audience:'nexora-api' })
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session' })
  }
  try {
    if (!payload.jti || !(await repository.auth.sessionIsActive(payload.jti, payload.id))) {
      return res.status(401).json({ error: 'Session is no longer active' })
    }
    const storedUser = await accountStore.findById(payload.id)
    if (!storedUser) return res.status(401).json({ error: 'Account is unavailable' })
    req.user = { id:payload.id, email:storedUser.email, role:storedUser.role || 'student' }
    req.authPayload = payload
    next()
  } catch (error) {
    next(error)
  }
}

async function signAccessToken(user) {
  const jti = require('crypto').randomUUID()
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000)
  await repository.auth.createSession(user.id, jti, expiresAt.toISOString())
  return jwt.sign(
    { id:user.id, email:user.email, role:user.role || 'student', jti },
    jwtSecret,
    { algorithm:'HS256', expiresIn:'15m', issuer:'nexora', audience:'nexora-api', subject:user.id }
  )
}

function requireRole(role) {
  return (req, res, next) => {
    if (req.user?.role !== role) return res.status(403).json({ error: 'Insufficient permissions' })
    next()
  }
}

function cleanText(value, maxLength = 1000) {
  if (typeof value !== 'string') return ''
  return value.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLength)
}

function validateUploadSignature(file) {
  if (!file) return true
  const signature = fs.readFileSync(file.path)
  if (file.mimetype === 'application/pdf') {
    return signature.subarray(0, 5).toString('ascii') === '%PDF-' &&
      !signature.includes(Buffer.from('<script', 'utf8'))
  }
  return signature.subarray(0, 2).toString('hex') === '504b'
}

function safeUploadFilename(file) {
  const extension = file.mimetype === 'application/pdf' ? '.pdf' : '.docx'
  const supplied = String(file.originalname || 'resume').replace(/\\/g, '/').split('/').pop()
  const clean = supplied.replace(/[\u0000-\u001F\u007F]/g, '').trim()
  const stem = path.basename(clean, path.extname(clean)).slice(0, 245).trim()
  return `${stem || 'resume'}${extension}`
}

app.get('/api/health', async (req, res) => {
  try {
    await accountStore.ready
    await repository.health.check()
    res.json({ ok:true, service:'Nexora API',
      aiMode:ai.getConfiguration().mode === 'gemini' ? 'configured' : 'demo' })
  } catch {
    res.status(503).json({ ok:false, error:'Service temporarily unavailable' })
  }
})

app.post('/api/auth/register', authLimiter, async (req, res) => {
  const { name, email, username, password, college, degree, graduationYear } = req.body
  if (typeof name !== 'string' || !name.trim() || typeof email !== 'string' || !email.trim() || typeof password !== 'string') {
    return res.status(400).json({ error: 'Name, email and password are required' })
  }
  if (password.length < 8) return res.status(400).json({ error: 'Password must be at least 8 characters' })
  const normalizedEmail = String(email).trim().toLowerCase()
  const defaultUsername = normalizedEmail.split('@')[0].replace(/[^a-z0-9._-]/g, '')
  const normalizedUsername = String(username || defaultUsername).trim().toLowerCase()
  if (name.trim().length > 100) return res.status(400).json({ error: 'Name must be 100 characters or fewer' })
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return res.status(400).json({ error: 'Enter a valid email address' })
  }
  if (!/^[a-z0-9._-]{1,30}$/.test(normalizedUsername)) {
    return res.status(400).json({ error: 'Username may contain letters, numbers, dots, underscores or hyphens (1–30 characters)' })
  }
  if (await accountStore.findByEmailOrUsername(normalizedEmail) ||
    await accountStore.findByEmailOrUsername(normalizedUsername)) {
    return res.status(409).json({ error: 'Email or username already exists' })
  }
  const id = `user-${require('crypto').randomUUID()}`
  const user = {
    id, name: String(name).trim(), email: normalizedEmail, username: normalizedUsername,
    passwordHash: await bcrypt.hash(password, 12), college: String(college || '').trim(),
    degree: String(degree || '').trim(), graduationYear: String(graduationYear || '').trim()
  }
  try {
    await accountStore.createUser(user)
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ error: 'Email or username already exists' })
    }
    throw error
  }
  const token = await signAccessToken({ id, email: normalizedEmail, role:'student' })
  res.status(201).json({ token, user: { id, name: user.name, email: normalizedEmail } })
})

app.post('/api/auth/login', authLimiter, async (req, res) => {
  const { email, password } = req.body
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required' })
  const normalizedEmail = String(email).trim().toLowerCase()
  if (process.env.NODE_ENV === 'production' && normalizedEmail === 'demo@nexora.ai') {
    return res.status(401).json({ error: 'Invalid credentials' })
  }
  if (process.env.NODE_ENV !== 'production' && normalizedEmail === 'demo@nexora.ai' &&
    password === 'password123' && !(await accountStore.findByEmailOrUsername('demo@nexora.ai'))) {
    const id = 'demo-user'
    await accountStore.createUser({
      id,
      name: 'Arjun Sharma',
      email: 'demo@nexora.ai',
      username: 'arjun',
      passwordHash: await bcrypt.hash(password, 12),
      college: 'Nexora University',
      degree: 'B.Tech',
      graduationYear: '2027'
    })
    await accountStore.initializeUser({ id, name:'Arjun Sharma', college:'Nexora University', degree:'B.Tech', graduationYear:'2027' }, { demo:true })
  }
  const storedUser = await accountStore.findByEmailOrUsername(String(email).trim())
  const user = storedUser && {
    id: storedUser.id,
    name: storedUser.name,
    email: storedUser.email,
    username: storedUser.username,
    password: storedUser.password_hash,
    college: storedUser.college,
    degree: storedUser.degree,
    graduationYear: storedUser.graduation_year
  }
  if (!user || !(await bcrypt.compare(password, user.password))) return res.status(401).json({ error: 'Invalid credentials' })
  await accountStore.initializeUser(user)
  const token = await signAccessToken({ id:user.id, email:user.email, role:storedUser?.role || 'student' })
  res.json({ token, user: { id: user.id, name: user.name, email: user.email } })
})

app.post('/api/auth/logout', auth, async (req, res) => {
  await repository.auth.revokeSession(req.authPayload.jti, req.user.id)
  res.json({ loggedOut:true })
})

app.post('/api/auth/logout-all', auth, async (req, res) => {
  await repository.auth.revokeAllSessions(req.user.id)
  res.json({ loggedOut:true, sessionsRevoked:'all' })
})

app.post('/api/auth/password-reset/request', authLimiter, async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase()
  const user = await accountStore.findByEmailOrUsername(email)
  if (user) {
    const reset = await repository.auth.createResetToken(user.id)
    if (process.env.NODE_ENV !== 'production' && process.env.RESET_DEMO_ENABLED === 'true') {
      return res.json({
        message:'If the account exists, reset instructions have been initiated.',
        demoResetToken:reset.token,
        expiresAt:reset.expiresAt
      })
    }
  }
  res.json({ message:'If the account exists, reset instructions have been initiated.' })
})

app.post('/api/auth/password-reset/confirm', authLimiter, async (req, res) => {
  const token = String(req.body.token || '')
  const password = String(req.body.password || '')
  if (!token || password.length < 8) {
    return res.status(400).json({ error:'A valid reset token and a password of at least 8 characters are required.' })
  }
  const passwordHash = await bcrypt.hash(password, 12)
  const userId = await repository.auth.resetPassword(token, passwordHash)
  if (!userId) return res.status(400).json({ error:'Reset token is invalid or expired.' })
  res.json({ reset:true })
})

app.get('/api/profile', auth, async (req, res) => res.json((await repository.profile.get(req.user.id)) || {}))
app.put('/api/profile', auth, async (req, res) => {
  try {
    const allowed = {}
    for (const key of ['name','college','degree','graduationYear','targetCareer','completion','studyHoursPerWeek','learningDurationWeeks']) {
      if (Object.prototype.hasOwnProperty.call(req.body, key)) {
        if (key === 'completion') {
          allowed[key] = Math.max(0, Math.min(100, Number(req.body[key]) || 0))
        } else if (key === 'studyHoursPerWeek') {
          const value = Number(req.body[key])
          allowed[key] = Number.isFinite(value) ? Math.max(1, Math.min(80, Math.round(value))) : null
        } else if (key === 'learningDurationWeeks') {
          const value = Number(req.body[key])
          allowed[key] = Number.isFinite(value) ? Math.max(1, Math.min(520, Math.round(value))) : null
        } else {
          allowed[key] = cleanText(req.body[key], key === 'name' ? 100 : 200)
        }
      }
    }
    res.json(await repository.profile.update(req.user.id, allowed))
  } catch (error) {
    res.status(500).json({ error: 'The profile could not be saved.' })
  }
})

app.get('/api/careers', auth, (req, res) => res.json(careerCatalogue.map(career => ({ ...career, advisory: true }))))
app.get('/api/careers/recommendations', auth, async (req, res) => {
  res.json(await repository.aiReports.latest(req.user.id,'careerRecommendations'))
})
app.post('/api/careers/recommendations', auth, aiLimiter, async (req, res) => {
  const context = await getStudentContext(req.user.id)
  const result = await ai.generate('careerRecommendations', {
    ...context,
    roles:careerCatalogue.map(({id,title,requiredSkills,description})=>({id,title,requiredSkills,description}))
  })
  const report = await saveAiReport(req.user.id,'careerRecommendations',result)
  res.json({ ...report, ...result })
})
app.post('/api/careers/compare', auth, aiLimiter, async (req, res) => {
  const ids = Array.isArray(req.body.careerIds) ? [...new Set(req.body.careerIds)] : []
  if (ids.length < 2 || ids.length > 4 || ids.some(id => typeof id !== 'string')) {
    return res.status(400).json({ error:'Select between two and four careers to compare.' })
  }
  const roles = careerCatalogue.filter(role => ids.includes(role.id))
  if (roles.length !== ids.length) return res.status(400).json({ error:'One or more selected careers are unavailable.' })
  const result = await ai.generate('careerComparison', {
    ...await getStudentContext(req.user.id),
    roles:roles.map(({id,title,requiredSkills,description})=>({id,title,requiredSkills,description}))
  })
  const report = await saveAiReport(req.user.id,'careerComparison',result)
  res.json({ ...report, ...result })
})
app.post('/api/careers/:id/target', auth, async (req, res) => {
  const career = careerCatalogue.find(item => item.id === req.params.id)
  if (!career) return res.status(404).json({ error: 'Career not found' })
  await repository.profile.update(req.user.id, { targetCareer: career.title })
  await repository.careerRecommendations.saveSelection(req.user.id, career)
  res.json({ targetCareer: career.title, career })
})

app.get('/api/career-dna', auth, async (req, res) => {
  const result = await repository.careerDna.get(req.user.id)
  res.json(result ? {
    ...result,
    analysis:await repository.aiReports.latest(req.user.id,'careerDna')
  } : null)
})
app.post('/api/career-dna', auth, aiLimiter, async (req, res) => {
  const answers = req.body.answers
  if (!Array.isArray(answers) || answers.length !== 4 ||
    answers.some(answer => !Number.isInteger(answer) || answer < 0 || answer > 4)) {
    return res.status(400).json({ error:'Submit one valid response for each preference question.' })
  }
  const result = await ai.generate('careerDna', {
    ...await getStudentContext(req.user.id),
    questions:careerPreferenceQuestions,
    answers
  })
  await repository.careerDna.save(req.user.id,answers,'Preference reflection',result.data.summary)
  const report = await saveAiReport(req.user.id,'careerDna',result)
  res.status(201).json({ answers, profileLabel:'Preference reflection',
    summary:result.data.summary, analysis:report, mode:result.mode, model:result.model })
})

app.get('/api/ai/reports/:type', auth, async (req, res) => {
  const allowed = ['careerDna','careerRecommendations','careerComparison','careerTwin','skillGaps',
    'roadmap','projectRecommendations','projectMentor','resume','interviewQuestion','interviewFeedback','hireReady','copilot']
  if (!allowed.includes(req.params.type)) return res.status(404).json({ error:'AI report not found.' })
  res.json(await repository.aiReports.latest(req.user.id,req.params.type))
})

app.get('/api/roadmap', auth, async (req, res) => res.json(await repository.roadmap.listTasks(req.user.id)))
app.put('/api/roadmap/:taskId', auth, async (req, res) => {
  const updates = {}
  if (req.body.status) {
    if (!['in_progress','completed','blocked','pending'].includes(req.body.status)) {
      return res.status(400).json({ error:'Invalid roadmap status.' })
    }
    updates.status = req.body.status
  }
  if (req.body.name) updates.name = cleanText(req.body.name, 200)
  const task = await repository.roadmap.updateTask(req.user.id, req.params.taskId, updates)
  if (!task) return res.status(404).json({ error: 'Roadmap task not found' })
  res.json(task)
})
app.post('/api/roadmap/tasks', auth, async (req, res) => {
  if (!req.body.name) return res.status(400).json({ error: 'Task name is required' })
  const task = await repository.roadmap.addTask(req.user.id, {
    name: cleanText(req.body.name, 200),
    category: cleanText(req.body.category, 100)
  })
  res.status(201).json(task)
})
app.post('/api/roadmap/generate', auth, aiLimiter, async (req, res) => {
  const context = await getStudentContext(req.user.id)
  const result = await ai.generate('roadmap',context)
  if (!result.data.tasks.length) return res.status(502).json({ error:'No usable learning tasks could be generated.' })
  const tasks = await repository.roadmap.addGeneratedTasks(req.user.id,result.data.tasks)
  const report = await saveAiReport(req.user.id,'roadmap',result)
  res.json({ ...report, ...result, tasks })
})

app.get('/api/projects', auth, async (req, res) => res.json(await repository.projects.list(req.user.id)))
app.post('/api/projects/recommendations', auth, aiLimiter, async (req, res) => {
  const context = await getStudentContext(req.user.id)
  const result = await ai.generate('projectRecommendations',context)
  const report = await saveAiReport(req.user.id,'projectRecommendations',result)
  res.json({ ...report, ...result })
})
app.post('/api/projects/mentor', auth, aiLimiter, async (req, res) => {
  const question = cleanText(req.body.question,2000)
  if (!question) return res.status(400).json({ error:'Ask a project question first.' })
  const context = await getStudentContext(req.user.id)
  const projectKey = typeof req.body.projectKey === 'string' ? req.body.projectKey : ''
  const project = projectKey ? context.projects.find(item => item.id === projectKey) : context.projects[0]
  if (projectKey && !project) return res.status(404).json({ error:'Project not found for this account.' })
  const projectContext = project || {
    title:cleanText(req.body.projectTitle,160) || 'Project planning',
    status:'planning'
  }
  const result = await ai.generate('projectMentor',{ ...context, project:projectContext, question })
  const report = await saveAiReport(req.user.id,'projectMentor',result)
  res.json({ ...report, ...result })
})
app.post('/api/projects/:id/start', auth, async (req, res) => {
  try {
    res.json(await repository.projects.start(req.user.id, req.params.id, req.body.title))
  } catch (error) {
    res.status(500).json({ error: 'The project could not be started.' })
  }
})
app.post('/api/projects/:id/evidence', auth, async (req, res) => {
  const evidence = { url: cleanText(req.body.url, 500), screenshot: cleanText(req.body.screenshot, 500),
    github: cleanText(req.body.github, 500), documentation: cleanText(req.body.documentation, 500),
    submittedAt: new Date().toISOString() }
  if (![evidence.url,evidence.screenshot,evidence.github,evidence.documentation].some(Boolean)) {
    return res.status(400).json({ error:'Provide a project URL, screenshot reference, repository, or documentation as evidence.' })
  }
  try {
    await repository.projects.submitEvidence(req.user.id, req.params.id, evidence)
    await repository.evidence.add(req.user.id, { skill:'React', level:'SUPPORTED',
      source:'Project evidence', date:evidence.submittedAt })
    res.status(201).json({ status: 'submitted', evidence })
  } catch (error) {
    res.status(400).json({ error: error.message })
  }
})

app.post('/api/assessments/:skill/start', auth, async (req, res) => {
  const assessment = await repository.assessments.start(req.params.skill)
  if (!assessment) return res.status(404).json({ error: 'Assessment not found' })
  res.json({ skill: assessment.skill, questions: assessment.questions })
})
app.post('/api/assessments/:skill/submit', auth, async (req, res) => {
  const answers = Array.isArray(req.body.answers) ? req.body.answers : []
  try {
    res.json(await repository.assessments.submit(req.user.id, req.params.skill, answers))
  } catch (error) {
    res.status(error.message.includes('not found') ? 404 : 400).json({ error: error.message })
  }
})
app.get('/api/assessments/history', auth, async (req, res) =>
  res.json(await repository.assessments.history(req.user.id)))

app.post('/api/interviews', auth, aiLimiter, async (req, res) => {
  const values = {
    career:cleanText(req.body.career,100) || (await getStudentContext(req.user.id)).targetCareer || 'Software Developer',
    type:cleanText(req.body.type,100) || 'Technical interview',
    difficulty:cleanText(req.body.difficulty,50) || 'Intermediate'
  }
  const result = await ai.generate('interviewQuestion',{
    ...await getStudentContext(req.user.id), ...values
  })
  const session = await repository.interviews.create(req.user.id, {
    ...values, question:result.data.question, aiMode:result.mode
  })
  await repository.aiReports.save(req.user.id,'interviewQuestion',result.mode,result.model,{
    question:result.data.question,focus:result.data.focus,sessionId:session.id
  })
  res.status(201).json({ ...session, mode:result.mode, model:result.model, focus:result.data.focus })
})
app.post('/api/interviews/:id/submit', auth, aiLimiter, async (req, res) => {
  const answer = String(req.body.answer || '').slice(0, 5000)
  if (!answer) return res.status(400).json({ error: 'Answer is required' })
  const session = await repository.interviews.get(req.user.id,req.params.id)
  if (!session) return res.status(404).json({ error:'Interview session not found' })
  if (session.status === 'completed') return res.status(409).json({ error:'Interview feedback has already been saved.' })
  const result = await ai.generate('interviewFeedback',{
    ...await getStudentContext(req.user.id), question:session.question, answer,
    interview:{career:session.career,type:session.type,difficulty:session.difficulty}
  })
  const feedback = await repository.interviews.submit(req.user.id,req.params.id,answer,{
    ...result.data, mode:result.mode, model:result.model
  })
  if (!feedback) return res.status(404).json({ error: 'Interview session not found' })
  await saveAiReport(req.user.id,'interviewFeedback',result)
  res.json({ ...feedback, mode:result.mode, model:result.model })
})
app.get('/api/interviews', auth, async (req, res) => res.json(await repository.interviews.list(req.user.id)))

app.post('/api/resume/analyse', auth, uploadLimiter, aiLimiter, upload.single('resume'), async (req, res) => {
  try {
    let text = req.body.text ? cleanText(req.body.text, 10000) : ''
    if (req.file) {
      if (!validateUploadSignature(req.file)) {
        return res.status(400).json({ error:'The uploaded file type or signature is invalid.' })
      }
      try {
        if (req.file.mimetype === 'application/pdf') {
          const { PDFParse } = require('pdf-parse')
          const parser = new PDFParse({ data: fs.readFileSync(req.file.path) })
          try {
            text = (await parser.getText()).text
          } finally {
            await parser.destroy()
          }
        } else {
          const mammoth = require('mammoth')
          text = (await mammoth.extractRawText({ path: req.file.path })).value
        }
      } catch {
        return res.status(400).json({ error: 'The resume could not be read securely.' })
      }
    }
    if (!text.trim()) return res.status(400).json({ error: 'Provide resume text or a valid PDF/DOCX file.' })
    const context = await getStudentContext(req.user.id)
    const targetSkills = context.targetSkills
    const normalizedText = text.toLowerCase()
    const matched = targetSkills.filter(skill => {
      const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
      return new RegExp(`(^|[^a-z0-9])${escaped}($|[^a-z0-9])`,'i').test(normalizedText)
    })
    const result = await ai.generate('resume',{
      ...context, resumeText:text, matchedSkills:matched,
      missingSkills:targetSkills.filter(skill => !matched.includes(skill))
    })
    const analysis = {
      mode:result.mode,
      model:result.model,
      targetCareer:context.targetCareer || null,
      score:targetSkills.length ? Math.round(matched.length / targetSkills.length * 100) : null,
      summary:targetSkills.length
        ? `Literal keyword coverage for the saved ${context.targetCareer} requirements. This is not an overall resume-quality score.`
        : 'Choose a target career to calculate literal keyword coverage.',
      strengths: matched,
      missingKeywords: targetSkills.filter(skill => !matched.includes(skill)),
      suggestions: result.data.suggestions,
      advisory:'Suggestions must be checked against your actual experience; never add unsupported claims.'
    }
    const savedUpload = req.file
      ? await repository.resumeUploads.save(req.user.id, {
        filename:safeUploadFilename(req.file),
        mimeType:req.file.mimetype,
        content:fs.readFileSync(req.file.path)
      })
      : null
    await saveAiReport(req.user.id,'resume',{ ...result, data:analysis })
    await repository.resumes.save(req.user.id, text, analysis)
    res.json({ ...analysis, savedUpload })
  } finally {
    if (req.file) {
      try {
        fs.unlinkSync(req.file.path)
      } catch (error) {
        if (error.code !== 'ENOENT') {
          console.error(`Nexora temporary upload cleanup failed (${error.code || 'IO_ERROR'})`)
        }
      }
    }
  }
})
app.get('/api/resume', auth, async (req, res) => res.json(await repository.resumes.get(req.user.id)))
app.get('/api/resume/uploads', auth, async (req, res) => res.json(await repository.resumeUploads.list(req.user.id)))
app.get('/api/resume/uploads/:id/download', auth, async (req, res) => {
  const file = await repository.resumeUploads.get(req.user.id, req.params.id)
  if (!file) return res.status(404).json({ error:'Resume file not found.' })
  res.set('Cache-Control', 'private, no-store')
  res.attachment(file.filename)
  res.type(file.contentType)
  res.send(file.content)
})
app.delete('/api/resume/uploads/:id', auth, async (req, res) => {
  const deleted = await repository.resumeUploads.remove(req.user.id, req.params.id)
  if (!deleted) return res.status(404).json({ error:'Resume file not found.' })
  res.json({ deleted:true })
})

app.get('/api/twin', auth, async (req, res) => {
  const [evidenceList,storedProfile,analysis] = await Promise.all([
    repository.evidence.list(req.user.id),
    repository.profile.get(req.user.id),
    repository.aiReports.latest(req.user.id,'careerTwin')
  ])
  const evidence = evidenceList
  const profile = storedProfile || {}
  const targetCareer = careerCatalogue.find(career => career.title === profile.targetCareer)
  const targetSkills = targetCareer?.requiredSkills || []
  const levelScores = { CLAIMED:25, SUPPORTED:60, VERIFIED:100 }
  const skills = [...new Set([...targetSkills,...evidence.map(item=>item.skill)])].map(name => {
    const skillEvidence = evidence.filter(item=>item.skill.toLowerCase()===name.toLowerCase())
    const best = skillEvidence.reduce((score,item)=>Math.max(score,levelScores[item.level] || 0),0)
    return {
      name,
      current:best || null,
      target:targetSkills.some(skill=>skill.toLowerCase()===name.toLowerCase()) ? 100 : null,
      level:skillEvidence.sort((a,b)=>(levelScores[b.level]||0)-(levelScores[a.level]||0))[0]?.level || null
    }
  })
  const verified = evidence.filter(item=>item.level==='VERIFIED').length
  const supported = evidence.filter(item=>item.level==='SUPPORTED').length
  const claimed = evidence.filter(item=>item.level==='CLAIMED').length
  const matchedTargetSkills = targetSkills.filter(skill =>
    evidence.some(item=>item.skill.toLowerCase()===skill.toLowerCase() && item.level!=='CLAIMED')
  ).length
  res.json({
    evidence,
    skills,
    targetCareer:profile.targetCareer || null,
    targetSkillCount:targetSkills.length,
    alignment:targetSkills.length ? Math.round(matchedTargetSkills/targetSkills.length*100) : null,
    counts:{claimed,supported,verified,total:evidence.length},
    needsRefresh:false,
    explanation:'Skill scores are evidence levels (Claimed 25, Supported 60, Verified 100); role targets are 100 for required skills. Alignment is the share of required skills backed by supported or verified evidence.',
    analysis
  })
})
app.post('/api/twin/refresh', auth, aiLimiter, async (req, res) => {
  const context = await getStudentContext(req.user.id)
  const result = await ai.generate('careerTwin',context)
  const report = await saveAiReport(req.user.id,'careerTwin',result)
  res.json({ refreshedAt:new Date().toISOString(), evidence:context.evidence,
    needsRefresh:false, ...report, ...result })
})

app.get('/api/readiness', auth, async (req, res) => {
  return res.json(await readinessWithAi(req.user.id))
})
app.post('/api/readiness/analyse', auth, aiLimiter, async (req, res) => {
  const context = await getStudentContext(req.user.id)
  context.readiness = await repository.readiness.get(req.user.id)
  const result = await ai.generate('hireReady',context)
  const measured = Object.entries(context.readiness.categories).filter(([,value])=>Number.isFinite(value))
  result.data.summary = context.readiness.score.value === null
    ? 'There is not enough saved evidence to calculate an aggregate readiness score.'
    : `The saved preparation indicators average ${context.readiness.score.value}; this is not an employment prediction.`
  result.data.strengths = measured.filter(([,value])=>value>=70).map(([name,value])=>`${name} is measured at ${value}%.`)
  result.data.gaps = measured.filter(([,value])=>value<70).map(([name,value])=>`${name} is measured at ${value}%.`)
  result.data.gaps.push(...Object.entries(context.readiness.categories)
    .filter(([,value])=>value===null).map(([name])=>`${name} has no measured data yet.`))
  const report = await saveAiReport(req.user.id,'hireReady',result)
  res.json({ ...report, ...result })
})
app.post('/api/skill-gaps/analyse', auth, aiLimiter, async (req, res) => {
  const context = await getStudentContext(req.user.id)
  context.readiness = await repository.readiness.get(req.user.id)
  const result = await ai.generate('skillGaps',context)
  const report = await saveAiReport(req.user.id,'skillGaps',result)
  await repository.skillGapReports.save(req.user.id,result.data)
  res.json({ ...report, ...result })
})

app.get('/api/portfolio', auth, async (req, res) => res.json(await repository.portfolio.get(req.user.id)))
app.put('/api/portfolio', auth, async (req, res) => {
  const updates = {}
  if (Object.prototype.hasOwnProperty.call(req.body,'public')) updates.public = req.body.public === true
  if (Object.prototype.hasOwnProperty.call(req.body,'introduction')) updates.introduction = cleanText(req.body.introduction, 2000)
  if (Object.prototype.hasOwnProperty.call(req.body,'careerGoals')) updates.careerGoals = cleanText(req.body.careerGoals, 1000)
  if (Array.isArray(req.body.projects)) {
    const projects = req.body.projects.slice(0,50).map(project => ({
      id: typeof project.id === 'string' ? project.id.slice(0,100) : undefined,
      title: cleanText(project.title, 200),
      description: cleanText(project.description, 2000),
      technologies: Array.isArray(project.technologies)
        ? project.technologies.slice(0,30).map(item => cleanText(item,50)).filter(Boolean)
        : []
    }))
    if (projects.some(project=>!project.title)) {
      return res.status(400).json({error:'Each portfolio project must have a title.'})
    }
    updates.projects = projects
  }
  res.json(await repository.portfolio.update(req.user.id, updates))
})
app.get('/api/portfolio/public/:userId', async (req, res) => {
  const portfolio = await repository.portfolio.get(req.params.userId)
  if (!portfolio.public) return res.status(404).json({ error: 'Public portfolio not found or private' })
  res.json(portfolio)
})

app.get('/api/notifications', auth, async (req, res) => res.json(await repository.notifications.list(req.user.id)))
app.put('/api/notifications/:id/read', auth, async (req, res) => {
  const item = await repository.notifications.markRead(req.user.id, req.params.id)
  res.json(item || null)
})

app.post('/api/evidence/github', auth, async (req, res) => {
  const github = String(req.body.github || '').trim()
  if (!/^https?:\/\/github\.com\/[\w.-]+\/[\w.-]+/.test(github)) {
    return res.status(400).json({ error: 'Enter a valid public GitHub repository URL.' })
  }
  try {
    const parts = new URL(github).pathname.split('/').filter(Boolean)
    const response = await fetch(`https://api.github.com/repos/${parts[0]}/${parts[1]}`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Nexora-Demo' }
    })
    if (!response.ok) throw new Error('Repository unavailable')
    const repo = await response.json()
    const evidence = { platform: 'GitHub', repository: repo.full_name, stars: repo.stargazers_count,
      language: repo.language, updatedAt: repo.updated_at, level: 'SUPPORTED',
      note: 'Repository metadata supports, but does not verify, the listed language skill.' }
    await repository.evidence.add(req.user.id,
      { skill: repo.language || 'Software Development', level:'SUPPORTED',
        source:'GitHub repository', date:new Date().toISOString(),
        metadata:{ repository:repo.full_name,stars:repo.stargazers_count } })
    res.json(evidence)
  } catch (error) {
    res.status(502).json({ error: 'GitHub evidence could not be retrieved.' })
  }
})

function adminAuth(req, res, next) {
  return requireRole('admin')(req, res, next)
}

app.get('/api/admin/dashboard', auth, adminAuth, async (req, res) => {
  const dashboard = await repository.admin.dashboard()
  await repository.admin.audit(req.user.id,'admin.dashboard.view',{ route:'/api/admin/dashboard' })
  res.json({ ...dashboard, aiMode:ai.getConfiguration().mode === 'gemini' ? 'configured' : 'demo' })
})
app.get('/api/admin/users', auth, adminAuth, async (req, res) => {
  await repository.admin.audit(req.user.id,'admin.users.list',{ route:'/api/admin/users' })
  res.json(await repository.admin.users())
})

app.post('/api/copilot', auth, aiLimiter, async (req, res) => {
  const message = cleanText(req.body.message, 2000)
  if (!message) return res.status(400).json({ error: 'Message is required' })
  const result = await ai.generate('copilot',{ ...(await getStudentContext(req.user.id)), message })
  await saveAiReport(req.user.id,'copilot',result)
  res.json({ mode:result.mode, model:result.model, reply:result.data.reply })
})

app.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    return res.status(400).json({ error: error.code === 'LIMIT_FILE_SIZE' ? 'Resume must be 5 MB or smaller.' : 'Resume upload was rejected.' })
  }
  if (error.message === 'Origin is not allowed by CORS') {
    return res.status(403).json({ error: error.message })
  }
  console.error(`Nexora request error: ${req.method} ${req.path} (${error.code || 'INTERNAL_ERROR'})`)
  res.status(500).json({ error: 'The server could not complete the request.' })
})

app.use((req, res) => res.status(404).json({ error: 'API route not found' }))

if (require.main === module) {
  accountStore.ready.then(() => {
    app.listen(port, '0.0.0.0', () => console.log(`Nexora API listening on port ${port}`))
  }).catch(error => {
    console.error(`Nexora database initialization failed: ${error.message}`)
    process.exitCode = 1
  })
}

module.exports = app
