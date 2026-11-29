process.env.ACCOUNTS_DB_PATH = require('path').join(__dirname, '..', 'data', 'persistence-test.sqlite')
const fs = require('fs')
const bcrypt = require('bcryptjs')
const crypto = require('crypto')
const Database = require('better-sqlite3')
const store = require('../src/database')

async function main() {
  const userId = `test-user-${crypto.randomUUID()}`
  const user = {
    id:userId,
    name:'Persistence Test',
    email:`${crypto.randomUUID()}@example.com`,
    username:`test-${crypto.randomBytes(4).toString('hex')}`,
    passwordHash:await bcrypt.hash('test-password',4),
    college:'Test University',
    degree:'B.Tech',
    graduationYear:'2027'
  }
  store.createUser(user)
  store.repository.profile.update(userId,{ targetCareer:'Software Developer',completion:75 })
  const task = store.repository.roadmap.addTask(userId,{ name:'Persistent task',category:'Test' })
  store.repository.roadmap.updateTask(userId,task.id,{ status:'completed' })
  store.repository.roadmap.addGeneratedTasks(userId,[{
    name:'Scheduled persistent task',category:'SQL',priority:'high',duration:90,week:4
  }])
  store.repository.projects.start(userId,'job-tracker','Job Application Tracker')
  store.repository.projects.submitEvidence(userId,'job-tracker',{ github:'https://github.com/example/project',submittedAt:new Date().toISOString() })
  store.repository.assessments.submit(userId,'JavaScript',[
    {questionId:'q1',answerIndex:0},{questionId:'q2',answerIndex:1},
    {questionId:'q3',answerIndex:0},{questionId:'q4',answerIndex:1},
    {questionId:'q5',answerIndex:2}
  ])
  const interview = store.repository.interviews.create(userId,{ career:'Software Developer',type:'Technical interview',difficulty:'Intermediate' })
  store.repository.interviews.submit(userId,interview.id,'I defined the requirements and implemented the solution.')
  store.repository.resumes.save(userId,'JavaScript React SQL',{ score:75,strengths:['JavaScript'],missingKeywords:['Git'] })
  const resumeContent = Buffer.from('%PDF-1.4 persistent resume bytes')
  const savedUpload = store.repository.resumeUploads.save(userId,{
    filename:'resume.pdf',
    mimeType:'application/pdf',
    content:resumeContent
  })
  store.repository.portfolio.update(userId,{ public:true,introduction:'Persistent portfolio',projects:[{title:'Test Project',description:'Test'}] })
  store.repository.notifications.markRead(userId,'n1')

  store.database.close()
  const reopenedDatabase = new Database(store.databasePath)
  const reopenedRepository = require('../src/repository')(reopenedDatabase,store.parseJson)
  const checks = {
    profile:reopenedRepository.profile.get(userId)?.targetCareer === 'Software Developer',
    roadmap:reopenedRepository.roadmap.listTasks(userId).some(item=>item.status==='completed'),
    roadmapWeek:reopenedRepository.roadmap.listTasks(userId).some(item=>item.name==='Scheduled persistent task'&&item.week===4),
    project:reopenedRepository.projects.list(userId).some(item=>item.status==='submitted'),
    assessment:reopenedRepository.assessments.history(userId).length === 1,
    interview:reopenedRepository.interviews.list(userId)[0]?.status === 'completed',
    resume:Boolean(reopenedRepository.resumes.get(userId)),
    resumeUpload:reopenedRepository.resumeUploads.get(userId,savedUpload.id)?.content.equals(resumeContent),
    portfolio:reopenedRepository.portfolio.get(userId).public,
    notification:reopenedRepository.notifications.list(userId).some(item=>item.id==='n1' && item.read)
  }
  const failed = Object.entries(checks).filter(([,passed])=>!passed).map(([name])=>name)
  reopenedDatabase.close()
  fs.rmSync(store.databasePath,{ force:true })
  for (const suffix of ['-wal','-shm']) fs.rmSync(store.databasePath+suffix,{ force:true })
  if (failed.length) {
    console.error(`Persistence checks failed: ${failed.join(', ')}`)
    process.exit(1)
  }
  console.log('Persistence checks passed:', Object.keys(checks).join(', '))
}
main().catch(error=>{
  console.error(error)
  process.exit(1)
})
