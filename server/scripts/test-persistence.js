process.env.NODE_ENV = 'test'
const bcrypt = require('bcryptjs')
const crypto = require('crypto')
const store = require('../src/database')

async function main() {
  await store.ready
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
  await store.createUser(user)
  await store.repository.profile.update(userId,{ targetCareer:'Software Developer',completion:75 })
  const task = await store.repository.roadmap.addTask(userId,{ name:'Persistent task',category:'Test' })
  await store.repository.roadmap.updateTask(userId,task.id,{ status:'completed' })
  await store.repository.roadmap.addGeneratedTasks(userId,[{
    name:'Scheduled persistent task',category:'SQL',priority:'high',duration:90,week:4
  }])
  await store.repository.projects.start(userId,'job-tracker','Job Application Tracker')
  await store.repository.projects.submitEvidence(userId,'job-tracker',{ github:'https://github.com/example/project',submittedAt:new Date().toISOString() })
  await store.repository.assessments.submit(userId,'JavaScript',[
    {questionId:'q1',answerIndex:0},{questionId:'q2',answerIndex:1},
    {questionId:'q3',answerIndex:0},{questionId:'q4',answerIndex:1},
    {questionId:'q5',answerIndex:2}
  ])
  const interview = await store.repository.interviews.create(userId,{ career:'Software Developer',type:'Technical interview',difficulty:'Intermediate' })
  await store.repository.interviews.submit(userId,interview.id,'I defined the requirements and implemented the solution.',{
    mode:'demo',clarity:'Clear'
  })
  await store.repository.resumes.save(userId,'JavaScript React SQL',{ score:75,strengths:['JavaScript'],missingKeywords:['Git'] })
  const resumeContent = Buffer.from('%PDF-1.4 persistent resume bytes')
  const savedUpload = await store.repository.resumeUploads.save(userId,{
    filename:'resume.pdf',
    mimeType:'application/pdf',
    content:resumeContent
  })
  await store.repository.portfolio.update(userId,{ public:true,introduction:'Persistent portfolio',projects:[{title:'Test Project',description:'Test'}] })
  await store.repository.notifications.list(userId)
  await store.repository.notifications.markRead(userId,'n1')

  const reopenedRepository = require('../src/repository')(store.database,store.parseJson)
  const [profile,tasks,projects,assessments,interviews,resume,upload,portfolio,notifications] = await Promise.all([
    reopenedRepository.profile.get(userId),
    reopenedRepository.roadmap.listTasks(userId),
    reopenedRepository.projects.list(userId),
    reopenedRepository.assessments.history(userId),
    reopenedRepository.interviews.list(userId),
    reopenedRepository.resumes.get(userId),
    reopenedRepository.resumeUploads.get(userId,savedUpload.id),
    reopenedRepository.portfolio.get(userId),
    reopenedRepository.notifications.list(userId)
  ])
  const checks = {
    profile:profile?.targetCareer === 'Software Developer',
    roadmap:tasks.some(item=>item.status==='completed'),
    roadmapWeek:tasks.some(item=>item.name==='Scheduled persistent task'&&item.week===4),
    project:projects.some(item=>item.status==='submitted'),
    assessment:assessments.length === 1,
    interview:interviews[0]?.status === 'completed',
    resume:Boolean(resume),
    resumeUpload:upload?.content.equals(resumeContent),
    portfolio:portfolio.public,
    notification:notifications.some(item=>item.id==='n1' && item.read)
  }
  const failed = Object.entries(checks).filter(([,passed])=>!passed).map(([name])=>name)
  await store.database.close()
  if (failed.length) {
    console.error(`Persistence checks failed: ${failed.join(', ')}`)
    process.exit(1)
  }
  console.log('Persistence checks passed:', Object.keys(checks).join(', '))
}

main().catch(async error=>{
  console.error(error)
  await store.database.close()
  process.exit(1)
})
