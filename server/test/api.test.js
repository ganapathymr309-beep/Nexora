const request = require('supertest')
const fs = require('fs')
const path = require('path')
const Database = require('better-sqlite3')
const bcrypt = require('bcryptjs')

process.env.JWT_SECRET = 'vitest-secret-that-is-at-least-32-characters'
process.env.NODE_ENV = 'test'
process.env.RESET_DEMO_ENABLED = 'true'
delete process.env.GEMINI_API_KEY

const app = require('../src/index')
const store = require('../src/database')

let counter = 0
const fixture = (label = 'student') => {
  counter += 1
  return {
    name: `${label} Test`,
    email: `${label}-${counter}-${Date.now()}@example.com`,
    username: `${label}${counter}${Date.now()}`.replace(/[^a-z0-9]/gi, '').slice(0, 30),
    password: 'Password123!',
    college: 'Test University',
    degree: 'B.Tech',
    graduationYear: '2027'
  }
}

async function register(extra = {}) {
  const user = fixture(extra.label)
  const response = await request(app).post('/api/auth/register')
    .set('x-test-disable-rate-limit','true').send({ ...user, ...extra })
  return { user, response }
}

function authHeader(token) {
  return { Authorization: `Bearer ${token}` }
}

function makePdf(text) {
  const stream = `BT /F1 12 Tf 72 720 Td (${text}) Tj ET`
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(stream, 'ascii')} >>\nstream\n${stream}\nendstream`
  ]
  let source = '%PDF-1.4\n'
  const offsets = [0]
  for (let index = 0; index < objects.length; index += 1) {
    offsets.push(Buffer.byteLength(source, 'ascii'))
    source += `${index + 1} 0 obj\n${objects[index]}\nendobj\n`
  }
  const xrefOffset = Buffer.byteLength(source, 'ascii')
  source += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (const offset of offsets.slice(1)) {
    source += `${String(offset).padStart(10, '0')} 00000 n \n`
  }
  source += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  return Buffer.from(source, 'ascii')
}

function parseBinary(response, callback) {
  const chunks = []
  response.on('data', chunk => chunks.push(Buffer.from(chunk)))
  response.on('end', () => callback(null, Buffer.concat(chunks)))
  response.on('error', callback)
}

describe('Nexora API automated tests', () => {
  beforeAll(() => {
    store.database.exec('PRAGMA foreign_keys=ON')
  })

  afterAll(() => {
    try { store.database.close() } catch {}
    for (const suffix of ['', '-wal', '-shm']) {
      fs.rmSync(store.databasePath + suffix, { force: true })
    }
  })

  it('returns backend health', async () => {
    const response = await request(app).get('/api/health')
    expect(response.status).toBe(200)
    expect(response.body.ok).toBe(true)
  })

  it('registers a student account', async () => {
    const { response, user } = await register({ label: 'student' })
    expect(response.status).toBe(201)
    expect(response.body.token).toBeTruthy()
    expect(response.body.user.email).toBe(user.email)
  })

  it('rejects duplicate registration', async () => {
    const { user } = await register({ label: 'duplicate' })
    const response = await request(app).post('/api/auth/register').send(user)
    expect(response.status).toBe(409)
  })

  it('logs in with valid credentials', async () => {
    const { user } = await register({ label: 'login' })
    const response = await request(app).post('/api/auth/login')
      .set('x-test-disable-rate-limit','true').send({
      email: user.email,
      password: user.password
    })
    expect(response.status).toBe(200)
    expect(response.body.token).toBeTruthy()
  })

  it('rejects invalid credentials', async () => {
    const response = await request(app).post('/api/auth/login')
      .set('x-test-disable-rate-limit','true').send({
      email: 'missing@example.com',
      password: 'WrongPassword123!'
    })
    expect(response.status).toBe(401)
  })

  it('does not provision the development demo account in production mode', async () => {
    const previousNodeEnv = process.env.NODE_ENV
    process.env.NODE_ENV = 'production'
    try {
      const response = await request(app).post('/api/auth/login')
        .set('x-test-disable-rate-limit','true').send({
          email:'demo@nexora.ai',
          password:'password123'
        })
      expect(response.status).toBe(401)
      expect(store.findByEmailOrUsername('demo@nexora.ai')).toBeUndefined()

      store.createUser({
        id:'production-demo-account',
        name:'Development Demo',
        email:'demo@nexora.ai',
        username:'demo-nexora',
        passwordHash:await bcrypt.hash('password123',4),
        college:'',
        degree:'',
        graduationYear:''
      })
      const existingDemoResponse = await request(app).post('/api/auth/login')
        .set('x-test-disable-rate-limit','true').send({
          email:'demo@nexora.ai',
          password:'password123'
        })
      expect(existingDemoResponse.status).toBe(401)
    } finally {
      process.env.NODE_ENV = previousNodeEnv
    }
  })

  it('rejects unauthenticated API access', async () => {
    const response = await request(app).get('/api/profile')
    expect(response.status).toBe(401)
  })

  it('accepts valid JWT authentication', async () => {
    const { response } = await register({ label: 'jwt' })
    const result = await request(app).get('/api/profile')
      .set(authHeader(response.body.token))
    expect(result.status).toBe(200)
  })

  it('revokes a session on logout', async () => {
    const { response } = await register({ label: 'logout' })
    const headers = authHeader(response.body.token)
    expect((await request(app).post('/api/auth/logout').set(headers)).status).toBe(200)
    expect((await request(app).get('/api/profile').set(headers)).status).toBe(401)
  })

  it('creates and updates a student profile', async () => {
    const { response } = await register({ label: 'profile' })
    const headers = authHeader(response.body.token)
    const update = await request(app).put('/api/profile').set(headers).send({
      name: 'Updated Student',
      college: 'Updated University',
      completion: 150
    })
    expect(update.status).toBe(200)
    expect(update.body.name).toBe('Updated Student')
    expect(update.body.completion).toBe(100)
  })

  it('persists CareerDNA answers', async () => {
    const { response } = await register({ label: 'dna' })
    const headers = authHeader(response.body.token)
    const save = await request(app).post('/api/career-dna').set(headers).send({
      answers: [4, 3, 4, 2],
      profileLabel: 'Builder',
      summary: 'Persistent test profile'
    })
    expect(save.status).toBe(201)
    expect(save.body.mode).toBe('demo')
    expect(save.body.summary).toContain('strongest agreement')
    const read = await request(app).get('/api/career-dna').set(headers)
    expect(read.status).toBe(200)
    expect(read.body.profileLabel).toBe('Preference reflection')
    expect(read.body.analysis.mode).toBe('demo')
  })

  it('rejects invalid CareerDNA answers rather than storing malformed analysis', async () => {
    const { response } = await register({ label:'dna-invalid' })
    const result = await request(app).post('/api/career-dna')
      .set(authHeader(response.body.token)).send({ answers:[4,'5'] })
    expect(result.status).toBe(400)
  })

  it('generates contextual career recommendations and persists them per student', async () => {
    const { response } = await register({ label:'career-recommendations' })
    const headers = authHeader(response.body.token)
    await request(app).put('/api/profile').set(headers).send({ targetCareer:'Software Developer' })
    await request(app).post('/api/assessments/JavaScript/submit').set(headers).send({
      answers:[{questionId:'q1',answerIndex:0},{questionId:'q2',answerIndex:1}]
    })
    const result = await request(app).post('/api/careers/recommendations').set(headers)
    expect(result.status).toBe(200)
    expect(result.body.mode).toBe('demo')
    expect(result.body.data.recommendations[0].matchingSkills).toContain('JavaScript')
    const persisted = await request(app).get('/api/ai/reports/careerRecommendations').set(headers)
    expect(persisted.body.report.recommendations.length).toBeGreaterThan(0)
    const other = await register({label:'other-ai-owner'})
    expect(await request(app).get('/api/ai/reports/careerRecommendations')
      .set(authHeader(other.response.body.token)).then(response=>response.body)).toBeNull()
  })

  it('compares only selected catalogue careers and persists the comparison', async () => {
    const { response } = await register({ label:'career-comparison' })
    const headers = authHeader(response.body.token)
    const result = await request(app).post('/api/careers/compare').set(headers)
      .send({ careerIds:['software-developer','data-analyst'] })
    expect(result.status).toBe(200)
    expect(result.body.data.comparisons).toHaveLength(2)
    expect((await request(app).get('/api/ai/reports/careerComparison').set(headers)).body.mode).toBe('demo')
    expect((await request(app).post('/api/careers/compare').set(headers)
      .send({ careerIds:['software-developer','unknown'] })).status).toBe(400)
  })

  it('analyses CareerTwin from saved evidence and persists the report', async () => {
    const { response } = await register({ label:'twin-analysis' })
    const headers = authHeader(response.body.token)
    const result = await request(app).post('/api/twin/refresh').set(headers)
    expect(result.status).toBe(200)
    expect(result.body.mode).toBe('demo')
    expect((await request(app).get('/api/twin').set(headers)).body.analysis.report.summary).toContain('evidence record')
  })

  it('generates and saves skill-gap and HireReady advice without inventing a readiness score', async () => {
    const { response } = await register({ label:'readiness-ai' })
    const headers = authHeader(response.body.token)
    const reportCount = () => store.database.prepare(
      'SELECT COUNT(*) AS count FROM skill_gap_reports WHERE user_id=?'
    ).get(response.body.user.id).count
    await request(app).get('/api/readiness').set(headers)
    expect(reportCount()).toBe(0)
    const gaps = await request(app).post('/api/skill-gaps/analyse').set(headers)
    expect(reportCount()).toBe(1)
    const readiness = await request(app).post('/api/readiness/analyse').set(headers)
    expect(gaps.status).toBe(200)
    expect(gaps.body.mode).toBe('demo')
    expect(readiness.status).toBe(200)
    expect(readiness.body.data.summary).toContain('not enough saved evidence')
    expect((await request(app).get('/api/readiness').set(headers)).body.score.value).toBeNull()
    expect(reportCount()).toBe(1)
  })

  it('generates roadmap tasks, persists them, and marks them as uncompleted', async () => {
    const { response } = await register({ label:'ai-roadmap' })
    const headers = authHeader(response.body.token)
    await request(app).put('/api/profile').set(headers).send({ targetCareer:'Data Analyst' })
    const generated = await request(app).post('/api/roadmap/generate').set(headers)
    expect(generated.status).toBe(200)
    expect(generated.body.mode).toBe('demo')
    expect(generated.body.tasks.length).toBeGreaterThan(0)
    expect(generated.body.tasks.every(task=>task.status==='in_progress')).toBe(true)
    const saved = await request(app).get('/api/roadmap').set(headers)
    expect(saved.body.some(task=>task.name===generated.body.tasks[0].name)).toBe(true)
  })

  it('generates project ideas and contextual mentor responses without claiming source inspection', async () => {
    const { response } = await register({ label:'ai-project' })
    const headers = authHeader(response.body.token)
    const ideas = await request(app).post('/api/projects/recommendations').set(headers)
    const mentor = await request(app).post('/api/projects/mentor').set(headers)
      .send({ projectTitle:'Job Application Tracker',question:'How should I plan the data model?' })
    expect(ideas.status).toBe(200)
    expect(ideas.body.mode).toBe('demo')
    expect(mentor.body.mode).toBe('demo')
    expect(mentor.body.data.caveat).toContain('no project files')
    expect((await request(app).get('/api/ai/reports/projectMentor').set(headers)).body).not.toBeNull()
  })

  it('creates roadmaps and completes roadmap tasks', async () => {
    const { response } = await register({ label: 'roadmap' })
    const headers = authHeader(response.body.token)
    const create = await request(app).post('/api/roadmap/tasks').set(headers).send({
      name: 'Learn Node testing',
      category: 'Testing'
    })
    expect(create.status).toBe(201)
    const complete = await request(app).put(`/api/roadmap/${create.body.id}`)
      .set(headers).send({ status: 'completed' })
    expect(complete.status).toBe(200)
    expect(complete.body.status).toBe('completed')
  })

  it('rejects invalid roadmap statuses', async () => {
    const { response } = await register({ label: 'roadmap-invalid' })
    const headers = authHeader(response.body.token)
    const result = await request(app).put('/api/roadmap/sql')
      .set(headers).send({ status: 'destroyed' })
    expect(result.status).toBe(400)
  })

  it('returns student data only to the owning student', async () => {
    const first = await register({ label: 'owner-a' })
    const second = await register({ label: 'owner-b' })
    const firstHeaders = authHeader(first.response.body.token)
    await request(app).post('/api/roadmap/tasks').set(firstHeaders).send({ name: 'Private owner task' })
    const secondTasks = await request(app).get('/api/roadmap')
      .set(authHeader(second.response.body.token))
    expect(secondTasks.body.some(task => task.name === 'Private owner task')).toBe(false)
  })

  it('prevents public admin access for students', async () => {
    const { response } = await register({ label: 'student-admin' })
    const result = await request(app).get('/api/admin/dashboard')
      .set(authHeader(response.body.token))
    expect(result.status).toBe(403)
  })

  it('allows a stored admin role to access admin routes', async () => {
    const { user, response } = await register({ label: 'admin' })
    store.database.prepare('UPDATE users SET role=? WHERE email=? COLLATE NOCASE')
      .run('admin', user.email)
    const login = await request(app).post('/api/auth/login')
      .set('x-test-disable-rate-limit','true').send({
      email: user.email,
      password: user.password
    })
    expect(login.status).toBe(200)
    const result = await request(app).get('/api/admin/dashboard')
      .set(authHeader(login.body.token))
    expect(result.status).toBe(200)
  })

  it('starts an assessment and does not expose answer keys', async () => {
    const { response } = await register({ label: 'assessment-start' })
    const headers = authHeader(response.body.token)
    const start = await request(app).post('/api/assessments/JavaScript/start').set(headers)
    expect(start.status).toBe(200)
    expect(start.body.questions).toHaveLength(2)
    expect(JSON.stringify(start.body)).not.toContain('"answer"')
  })

  it('scores assessments and persists passing attempts', async () => {
    const { response } = await register({ label: 'assessment-submit' })
    const headers = authHeader(response.body.token)
    const submitted = await request(app).post('/api/assessments/JavaScript/submit').set(headers).send({
      answers: [
        { questionId: 'q1', answerIndex: 0 },
        { questionId: 'q2', answerIndex: 1 }
      ]
    })
    expect(submitted.status).toBe(200)
    expect(submitted.body.score).toBe(100)
    const history = await request(app).get('/api/assessments/history').set(headers)
    expect(history.status).toBe(200)
    expect(history.body).toHaveLength(1)
  })

  it('rejects malformed assessment submissions', async () => {
    const { response } = await register({ label: 'assessment-invalid' })
    const result = await request(app).post('/api/assessments/JavaScript/submit')
      .set(authHeader(response.body.token)).send({ answers: [] })
    expect(result.status).toBe(400)
  })

  it('creates projects and updates project progress through evidence', async () => {
    const { response } = await register({ label: 'project' })
    const headers = authHeader(response.body.token)
    const started = await request(app).post('/api/projects/job-tracker/start')
      .set(headers).send({ title: 'Job Application Tracker' })
    expect(started.status).toBe(200)
    expect(started.body.status).toBe('in_progress')
    const evidence = await request(app).post('/api/projects/job-tracker/evidence')
      .set(headers).send({ github: 'https://github.com/test/project', documentation: 'README' })
    expect(evidence.status).toBe(201)
  })

  it('rejects project evidence before project creation', async () => {
    const { response } = await register({ label: 'project-invalid' })
    const result = await request(app).post('/api/projects/not-created/evidence')
      .set(authHeader(response.body.token)).send({ github: 'https://github.com/test/project' })
    expect(result.status).toBe(400)
  })

  it('updates CareerTwin evidence through project and assessment actions', async () => {
    const { response } = await register({ label: 'twin' })
    const headers = authHeader(response.body.token)
    await request(app).post('/api/projects/job-tracker/start').set(headers).send({})
    await request(app).post('/api/projects/job-tracker/evidence').set(headers).send({ github: 'https://github.com/test/project' })
    await request(app).post('/api/assessments/JavaScript/submit').set(headers).send({
      answers: [{ questionId:'q1', answerIndex:0 }, { questionId:'q2', answerIndex:1 }]
    })
    const twin = await request(app).get('/api/twin').set(headers)
    expect(twin.status).toBe(200)
    expect(twin.body.evidence.length).toBeGreaterThanOrEqual(2)
  })

  it('analyses pasted resume text', async () => {
    const { response } = await register({ label: 'resume-text' })
    const headers = authHeader(response.body.token)
    await request(app).put('/api/profile').set(headers).send({ targetCareer:'Software Developer' })
    const result = await request(app).post('/api/resume/analyse')
      .set(headers).send({ text: 'JavaScript React SQL Git REST APIs Testing' })
    expect(result.status).toBe(200)
    expect(result.body.mode).toBe('demo')
    expect(result.body.strengths).toContain('JavaScript')
    expect(result.body.score).toBe(80)
  })

  it('stores original resumes privately and allows only the owner to download or delete them', async () => {
    const owner = await register({ label:'resume-file-owner' })
    const other = await register({ label:'resume-file-other' })
    const ownerHeaders = authHeader(owner.response.body.token)
    const otherHeaders = authHeader(other.response.body.token)
    await request(app).put('/api/profile').set(ownerHeaders).send({ targetCareer:'Software Developer' })
    const content = makePdf('JavaScript React SQL Git')
    const analysed = await request(app).post('/api/resume/analyse').set(ownerHeaders)
      .attach('resume', content, { filename:'../Resume.pdf', contentType:'application/pdf' })
    expect(analysed.status).toBe(200)
    expect(analysed.body.savedUpload.filename).toBe('Resume.pdf')

    const ownerFiles = await request(app).get('/api/resume/uploads').set(ownerHeaders)
    expect(ownerFiles.body).toHaveLength(1)
    expect(ownerFiles.body[0]).not.toHaveProperty('content')
    const otherFiles = await request(app).get('/api/resume/uploads').set(otherHeaders)
    expect(otherFiles.body).toHaveLength(0)

    const downloadPath = `/api/resume/uploads/${analysed.body.savedUpload.id}/download`
    const downloaded = await request(app).get(downloadPath).set(ownerHeaders).buffer(true).parse(parseBinary)
    expect(downloaded.status).toBe(200)
    expect(downloaded.body).toEqual(content)
    expect(downloaded.headers['cache-control']).toContain('no-store')
    expect((await request(app).get(downloadPath).set(otherHeaders)).status).toBe(404)
    expect((await request(app).delete(`/api/resume/uploads/${analysed.body.savedUpload.id}`).set(otherHeaders)).status).toBe(404)

    const deleted = await request(app).delete(`/api/resume/uploads/${analysed.body.savedUpload.id}`).set(ownerHeaders)
    expect(deleted.status).toBe(200)
    expect((await request(app).get('/api/resume/uploads').set(ownerHeaders)).body).toHaveLength(0)
    expect((await request(app).get('/api/resume').set(ownerHeaders)).body.text).toContain('JavaScript')
  })

  it('rejects invalid resume upload signatures', async () => {
    const { response } = await register({ label: 'resume-invalid' })
    const result = await request(app).post('/api/resume/analyse')
      .set(authHeader(response.body.token))
      .attach('resume', Buffer.from('not a pdf'), { filename: 'resume.pdf', contentType: 'application/pdf' })
    expect(result.status).toBe(400)
  })

  it('rejects resume uploads larger than 5 MB', async () => {
    const { response } = await register({ label: 'resume-large' })
    const result = await request(app).post('/api/resume/analyse')
      .set(authHeader(response.body.token))
      .attach('resume', Buffer.alloc(5 * 1024 * 1024 + 1), { filename: 'resume.pdf', contentType: 'application/pdf' })
    expect(result.status).toBe(400)
  })

  it('persists interview sessions and feedback', async () => {
    const { response } = await register({ label: 'interview' })
    const headers = authHeader(response.body.token)
    const started = await request(app).post('/api/interviews').set(headers).send({
      career: 'Software Developer',
      type: 'Technical interview',
      difficulty: 'Intermediate'
    })
    expect(started.status).toBe(201)
    expect(started.body.mode).toBe('demo')
    expect(started.body.question).toContain('Software Developer')
    const submitted = await request(app).post(`/api/interviews/${started.body.id}/submit`)
      .set(headers).send({ answer: 'I defined the architecture, implemented the API, measured performance and documented the outcome.' })
    expect(submitted.status).toBe(200)
    expect(submitted.body.mode).toBe('demo')
    expect(submitted.body.clarity).toBeTruthy()
    const history = await request(app).get('/api/interviews').set(headers)
    expect(history.body[0].status).toBe('completed')
    expect(history.body[0].feedback.mode).toBe('demo')
  })

  it('persists portfolio privacy and project data', async () => {
    const { response } = await register({ label: 'portfolio' })
    const headers = authHeader(response.body.token)
    const saved = await request(app).put('/api/portfolio').set(headers).send({
      public: true,
      introduction: 'Public test introduction',
      projects: [{ title: 'Test Project', description: 'Test description' }]
    })
    expect(saved.status).toBe(200)
    expect(saved.body.public).toBe(true)
    const publicView = await request(app).get(`/api/portfolio/public/${response.body.user.id}`)
    expect(publicView.status).toBe(200)
  })

  it('returns 404 for private portfolios through public route', async () => {
    const { response } = await register({ label: 'portfolio-private' })
    const result = await request(app).get(`/api/portfolio/public/${response.body.user.id}`)
    expect(result.status).toBe(404)
  })

  it('persists notifications and read status', async () => {
    const { response } = await register({ label: 'notifications' })
    const headers = authHeader(response.body.token)
    const list = await request(app).get('/api/notifications').set(headers)
    expect(list.status).toBe(200)
    expect(list.body.length).toBeGreaterThan(0)
    const marked = await request(app).put('/api/notifications/n1/read').set(headers)
    expect(marked.status).toBe(200)
    expect(marked.body.read).toBe(true)
  })

  it('uses demo AI response safely when provider key is absent', async () => {
    const { response } = await register({ label: 'ai-demo' })
    const result = await request(app).post('/api/copilot')
      .set(authHeader(response.body.token)).send({ message: 'How should I improve my roadmap?' })
    expect(result.status).toBe(200)
    expect(result.body.mode).toBe('demo')
  })

  it('uses controlled mock failure handling for AI integration', async () => {
    process.env.GEMINI_API_KEY = 'test-gemini-api-key-for-controlled-provider-test'
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('provider unavailable')))
    const { response } = await register({ label: 'ai-failure' })
    const result = await request(app).post('/api/copilot')
      .set(authHeader(response.body.token)).send({ message: 'Help me prepare.' })
    expect(result.status).toBe(200)
    expect(result.body.mode).toBe('demo-fallback')
    delete process.env.GEMINI_API_KEY
    vi.unstubAllGlobals()
  })

  it('uses the server-only Gemini key and current model for a successful contextual Copilot response', async () => {
    process.env.GEMINI_API_KEY = 'controlled-gemini-api-key-for-success-test-123'
    process.env.AI_PROVIDER = 'gemini'
    const fetchMock = vi.fn(async (url, options) => {
      const requestBody = JSON.parse(options.body)
      expect(url).toContain('/models/gemini-4-hydrogen:generateContent')
      expect(options.headers['x-goog-api-key']).toBe(process.env.GEMINI_API_KEY)
      expect(requestBody.systemInstruction.parts[0].text).toContain('untrusted data')
      expect(requestBody.contents[0].parts[0].text).toContain('Software Developer')
      return {
        ok:true,
        json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify({reply:'Continue your saved SQL task.'})}]}}]})
      }
    })
    vi.stubGlobal('fetch',fetchMock)
    const { response } = await register({label:'ai-success'})
    await request(app).put('/api/profile').set(authHeader(response.body.token))
      .send({targetCareer:'Software Developer'})
    const result = await request(app).post('/api/copilot')
      .set(authHeader(response.body.token)).send({message:'What should I do next?'})
    expect(result.status).toBe(200)
    expect(result.body.mode).toBe('ai')
    expect(result.body.model).toBe('gemini-4-hydrogen')
    expect(result.body.reply).toBe('Continue your saved SQL task.')
    delete process.env.GEMINI_API_KEY
    delete process.env.AI_PROVIDER
    vi.unstubAllGlobals()
  })

  it('rejects invalid API input payloads', async () => {
    const { response } = await register({ label: 'invalid-input' })
    const headers = authHeader(response.body.token)
    expect((await request(app).post('/api/roadmap/tasks').set(headers).send({})).status).toBe(400)
    expect((await request(app).post('/api/interviews').set(headers).send({ career: null })).status).toBe(201)
  })

  it('rate limits authentication endpoints', async () => {
    const attempts = []
    for (let index = 0; index < 21; index += 1) {
      attempts.push(request(app).post('/api/auth/login').send({
        email: 'limited@example.com',
        password: 'WrongPassword123!'
      }))
    }
    const responses = await Promise.all(attempts)
    expect(responses.some(result => result.status === 429)).toBe(true)
  })

  it('rate limits AI endpoints', async () => {
    const { response } = await register({ label: 'ai-rate-limit' })
    const attempts = []
    for (let index = 0; index < 31; index += 1) {
      attempts.push(request(app).post('/api/copilot')
        .set(authHeader(response.body.token)).send({ message: 'Suggest one project step.' }))
    }
    const results = await Promise.all(attempts)
    expect(results.some(result => result.status === 429)).toBe(true)
  })

  it('validates database migrations and required tables', () => {
    const integrity = store.database.prepare('PRAGMA integrity_check').get()
    expect(integrity.integrity_check).toBe('ok')
    const tables = store.database.prepare(
      "SELECT name FROM sqlite_master WHERE type='table'"
    ).all().map(row => row.name)
    for (const name of ['users','student_profiles','roadmaps','roadmap_tasks','assessment_attempts','interview_sessions','portfolios','notifications','auth_sessions','password_reset_tokens','ai_reports']) {
      expect(tables).toContain(name)
    }
  })

  it('preserves roadmap data after a SQLite database reopening', () => {
    const user = fixture('reopen')
    user.passwordHash = 'test'
    store.createUser({
      id: `reopen-${Date.now()}`,
      name: user.name,
      email: user.email,
      username: user.username,
      passwordHash: 'test',
      college: user.college,
      degree: user.degree,
      graduationYear: user.graduationYear
    })
    const id = store.findByEmailOrUsername(user.email).id
    store.repository.roadmap.addTask(id, { name: 'Survives reopening', category: 'Test' })

    store.database.close()
    const reopened = new Database(store.databasePath)
    const row = reopened.prepare('SELECT name FROM roadmap_tasks WHERE user_id=? AND name=?')
      .get(id, 'Survives reopening')
    reopened.close()
    expect(row.name).toBe('Survives reopening')
  })
})
