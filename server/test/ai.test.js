const ai = require('../src/ai')

const validResponses = {
  careerDna:{ summary:'Preference summary.', strengths:['Problem solving'], recommendations:['Explore a related role.'] },
  careerRecommendations:{ recommendations:[{careerId:'role-a',title:'Role A',rationale:'Saved skills match.',matchingSkills:['JavaScript'],gaps:['SQL']}] },
  careerComparison:{ summary:'Evidence comparison.', comparisons:[
    {careerId:'role-a',title:'Role A',supportedSkills:['JavaScript'],skillsToBuild:['SQL'],tradeoffs:'One gap.'},
    {careerId:'role-b',title:'Role B',supportedSkills:[],skillsToBuild:['Python'],tradeoffs:'One gap.'}
  ] },
  careerTwin:{ summary:'Evidence summary.',supportedStrengths:['JavaScript'],nextSkills:['SQL'],caveat:'Not independently verified.' },
  skillGaps:{ summary:'Gap summary.',gaps:[{skill:'SQL',reason:'No saved evidence.',priority:'high',practiceAction:'Practice a query.'}],nextStep:'Start with SQL.' },
  roadmap:{ summary:'Learning plan.',tasks:[{name:'Practice SQL',category:'SQL',priority:'high',duration:45,skill:'SQL'}] },
  projectRecommendations:{ recommendations:[{title:'SQL project',description:'Build a small tool.',skills:['SQL'],difficulty:'Beginner',rationale:'Targets a gap.'}] },
  projectMentor:{ reply:'Break the task into a small test.',nextSteps:['Write a test.'],caveat:'No files were inspected.' },
  resume:{ summary:'Resume summary.',strengths:['SQL'],missingKeywords:['React'],suggestions:['If accurate, describe the result.'] },
  interviewQuestion:{ question:'How would you approach a role-related problem?',focus:'Explain reasoning.' },
  interviewFeedback:{ clarity:'Clear.',strengths:'Explains the approach.',missing:'Add a truthful result.',communication:'Use a clear sequence.' },
  hireReady:{ summary:'Measured preparation.',strengths:['projects'],gaps:['technical'],nextSteps:['Record evidence.'] },
  copilot:{ reply:'Based on your saved roadmap, continue the next task.' }
}

describe('modular Gemini provider', () => {
  afterEach(() => {
    vi.useRealTimers()
    delete process.env.GEMINI_API_KEY
    delete process.env.AI_PROVIDER
    delete process.env.GEMINI_MODEL
    vi.unstubAllGlobals()
  })

  it('uses the configured supported model and validates structured responses for every feature', async () => {
    process.env.GEMINI_API_KEY = 'controlled-provider-key-for-test-only-123'
    process.env.AI_PROVIDER = 'gemini'
    const fetchMock = vi.fn(async (_url, options) => {
      const body = JSON.parse(options.body)
      const task = body.contents[0].parts[0].text.match(/^Feature: (\w+)/)[1]
      const data = validResponses[task]
      return {
        ok:true,
        json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify(data)}]}}]})
      }
    })
    vi.stubGlobal('fetch',fetchMock)

    for (const [task,data] of Object.entries(validResponses)) {
      const context = {
        roles:[
          {id:'role-a',title:'Role A',requiredSkills:['JavaScript','SQL']},
          {id:'role-b',title:'Role B',requiredSkills:['Python']}
        ],
        evidence:[{skill:'JavaScript',level:'SUPPORTED'}],
        targetSkills:['SQL'],
        missingSkills:['SQL']
      }
      const result = await ai.generate(task,context)
      expect(result.mode).toBe('ai')
      expect(result.model).toBe('gemini-4-hydrogen')
      const expected = task === 'roadmap'
        ? { ...data, tasks:data.tasks.map(item=>({ ...item, week:12 })) }
        : data
      expect(result.data).toEqual(expected)
    }
    expect(fetchMock).toHaveBeenCalledTimes(Object.keys(validResponses).length)
    expect(fetchMock.mock.calls[0][0]).toContain('/models/gemini-4-hydrogen:generateContent')
    expect(fetchMock.mock.calls[0][1].headers['x-goog-api-key']).toBe(process.env.GEMINI_API_KEY)
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).generationConfig.responseMimeType).toBe('application/json')
  })

  it('uses saved CareerDNA preferences as contextual career recommendation input', async () => {
    process.env.GEMINI_API_KEY = 'controlled-provider-key-for-test-only-123'
    process.env.AI_PROVIDER = 'gemini'
    const fetchMock = vi.fn(async (_url, options) => ({
      ok:true,
      json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify(validResponses.careerRecommendations)}]}}]})
    }))
    vi.stubGlobal('fetch',fetchMock)
    const careerPreferences = {
      questions:['I enjoy solving complex problems','I prefer working with people'],
      answers:[4,1]
    }

    await ai.generate('careerRecommendations',{
      roles:[{id:'role-a',title:'Role A',requiredSkills:['JavaScript','SQL']}],
      evidence:[{skill:'JavaScript',level:'SUPPORTED'}],
      careerPreferences
    })

    const requestBody = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(requestBody.contents[0].parts[0].text).toContain(JSON.stringify(careerPreferences))
  })

  it('schedules roadmap tasks within weekly capacity across the requested duration', async () => {
    const shortPlan = await ai.generate('roadmap',{
      targetCareer:'Software Developer',
      missingSkills:['JavaScript','React','SQL'],
      profile:{studyHoursPerWeek:1,learningDurationWeeks:1}
    })
    expect(shortPlan.data.tasks).toHaveLength(1)
    expect(shortPlan.data.tasks[0].week).toBe(1)
    expect(shortPlan.data.tasks[0].duration).toBeLessThanOrEqual(60)

    const longerPlan = await ai.generate('roadmap',{
      targetCareer:'Data Analyst',
      missingSkills:['SQL','Python','Statistics','Excel'],
      profile:{studyHoursPerWeek:8,learningDurationWeeks:4}
    })
    expect(longerPlan.data.tasks).toHaveLength(4)
    expect(longerPlan.data.tasks.map(task=>task.week)).toEqual([1,2,3,4])
    const weeklyLoad = longerPlan.data.tasks.reduce((loads,task)=>{
      loads[task.week]=(loads[task.week]||0)+task.duration
      return loads
    },{})
    expect(Object.values(weeklyLoad).every(total=>total<=480)).toBe(true)
    expect(longerPlan.data.tasks.every(task=>task.duration===120)).toBe(true)
  })

  it('labels missing credentials as demo and does not call an external provider', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch',fetchMock)
    const result = await ai.generate('careerTwin',{evidence:[],missingSkills:['SQL']})
    expect(result.mode).toBe('demo')
    expect(result.data.nextSkills).toEqual(['SQL'])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('uses deterministic labelled fallback for provider failure and malformed output', async () => {
    process.env.GEMINI_API_KEY = 'controlled-provider-key-for-test-only-123'
    process.env.AI_PROVIDER = 'gemini'
    vi.stubGlobal('fetch',vi.fn()
      .mockRejectedValueOnce(new Error('provider timeout'))
      .mockResolvedValueOnce({
        ok:true,
        json:async()=>({candidates:[{content:{parts:[{text:'not JSON'}]}}]})
      }))
    const timeout = await ai.generate('copilot',{message:'What next?',profile:{targetCareer:'Data Analyst'},roadmap:[]})
    const malformed = await ai.generate('resume',{resumeText:'SQL',matchedSkills:['SQL'],missingSkills:[]})
    expect(timeout.mode).toBe('demo-fallback')
    expect(timeout.data.reply).toContain('Data Analyst')
    expect(malformed.mode).toBe('demo-fallback')
    expect(malformed.data.suggestions.length).toBeGreaterThan(0)
  })

  it('aborts slow provider requests and returns an explicitly labelled fallback', async () => {
    process.env.GEMINI_API_KEY = 'controlled-provider-key-for-test-only-123'
    process.env.AI_PROVIDER = 'gemini'
    vi.useFakeTimers()
    vi.stubGlobal('fetch',vi.fn((_url,options)=>new Promise((_resolve,reject)=>{
      options.signal.addEventListener('abort',()=>reject(new Error('aborted')),{once:true})
    })))
    const pending = ai.generate('copilot',{message:'What next?',profile:{},roadmap:[]})
    await vi.advanceTimersByTimeAsync(15000)
    const result = await pending
    expect(result.mode).toBe('demo-fallback')
  })

  it('rejects invalid provider and model configuration', () => {
    process.env.AI_PROVIDER = 'other'
    process.env.GEMINI_MODEL = 'not a model'
    expect(ai.configurationErrors()).toEqual([
      'AI_PROVIDER must be auto, gemini, or demo',
      'GEMINI_MODEL must be a valid model identifier'
    ])
  })
})
