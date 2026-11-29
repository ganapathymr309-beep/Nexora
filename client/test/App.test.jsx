import React from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import App from '../src/App.jsx'

function renderApp(path='/auth') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>
  )
}

describe('Nexora frontend workflows', () => {
  const dashboardResponses = {
    '/api/profile': { name:'Test Learner',college:'Example University',degree:'BSc',graduationYear:'2027',targetCareer:'Software Developer' },
    '/api/twin': { targetCareer:'Software Developer',alignment:60,skills:[{name:'JavaScript',current:100,target:100,level:'VERIFIED'}],evidence:[],counts:{claimed:0,supported:0,verified:1,total:1} },
    '/api/readiness': { score:{value:72,assessmentAverage:80},categories:{technical:60,projects:75,communication:50,careerPreparation:100,roadmap:75,targetAlignment:40},insufficientEvidence:false,counts:{evidence:4,roadmapCompleted:3,roadmapTotal:4,projectsSubmitted:1,projectsTotal:2,interviewsCompleted:1,interviewsTotal:2,assessments:1} },
    '/api/roadmap': [{id:'task-1',name:'Complete API project',category:'Projects',status:'completed',duration:90,priority:'medium'},{id:'task-2',name:'Practice interviews',category:'Career prep',status:'in_progress',duration:30,priority:'high'}],
    '/api/projects': [{id:'job-tracker',title:'Job Tracker',status:'in_progress',difficulty:'Intermediate',technologies:['React'],progress:20}],
    '/api/assessments/history': [{skill:'JavaScript',score:80,submittedAt:'2026-01-01'}],
    '/api/interviews': [{id:'interview-1',status:'completed'}],
    '/api/portfolio': {public:false,introduction:'',projects:[{title:'Portfolio app'}]},
    '/api/resume/uploads': [],
    '/api/notifications': [],
    '/api/career-dna': {answers:[4,1,1,1],profileLabel:'Legacy label',summary:'Legacy summary'}
  }

  function mockDashboard(responses=dashboardResponses) {
    localStorage.setItem('nexora-token','valid-test-token')
    vi.stubGlobal('fetch',vi.fn(async url=>{
      const body=responses[new URL(url,window.location.origin).pathname]
      return {ok:true,status:200,json:async()=>body}
    }))
  }

  async function fillRegistrationForm(user, email='new.student@example.com') {
    await user.click(screen.getByRole('button', { name:'Create account' }))
    await user.type(screen.getByPlaceholderText('Arjun Sharma'), 'New Student')
    await user.type(screen.getByPlaceholderText('you@example.com'), email)
    await user.type(screen.getByPlaceholderText('Your university'), 'Test University')
    await user.type(screen.getByPlaceholderText('B.Tech'), 'B.Tech')
    await user.type(screen.getByPlaceholderText('2027'), '2028')
    await user.type(screen.getByPlaceholderText('At least 8 characters'), 'TestPassword123!')
  }

  it('opens the authentication page', () => {
    renderApp('/')
    expect(screen.getByRole('heading', { level:1, name:/discover your potential/i })).toBeTruthy()
  })

  it('switches from sign in to create account', async () => {
    renderApp('/auth')
    await userEvent.click(screen.getByRole('button', { name:'Create account' }))
    expect(screen.getByRole('heading', { name:'Create your account' })).toBeTruthy()
    expect(screen.getByPlaceholderText('Arjun Sharma')).toBeTruthy()
  })

  it('submits registration JSON, stores the returned token, and opens the dashboard', async () => {
    let registrationRequest
    const fetchMock = vi.fn(async (url, options={}) => {
      const requestUrl = new URL(url, window.location.origin)
      if (requestUrl.pathname === '/api/auth/register') {
        registrationRequest = { url:requestUrl, options }
        return {
          ok:true,
          status:201,
          json:async()=>({token:'registered-session-token',user:{id:'test-user',name:'New Student'}})
        }
      }
      return {ok:true,status:200,json:async()=>dashboardResponses[requestUrl.pathname]}
    })
    vi.stubGlobal('fetch', fetchMock)
    try {
      const user = userEvent.setup()
      renderApp('/auth')
      await fillRegistrationForm(user)
      await user.click(screen.getByRole('button', { name:/Create my account/i }))

      expect(await screen.findByRole('heading', { name:'Welcome, Test Learner 👋' })).toBeTruthy()
      expect(registrationRequest.url.pathname).toBe('/api/auth/register')
      expect(registrationRequest.options.method).toBe('POST')
      expect(registrationRequest.options.headers['Content-Type']).toBe('application/json')
      expect(JSON.parse(registrationRequest.options.body)).toEqual({
        name:'New Student',
        email:'new.student@example.com',
        username:'new.student',
        password:'TestPassword123!',
        college:'Test University',
        degree:'B.Tech',
        graduationYear:'2028'
      })
      expect(sessionStorage.getItem('nexora-token')).toBe('registered-session-token')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('shows registration API errors without storing a token or navigating', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok:false,
      status:409,
      json:async()=>({error:'Email or username already exists'})
    })
    vi.stubGlobal('fetch', fetchMock)
    try {
      const user = userEvent.setup()
      renderApp('/auth')
      await fillRegistrationForm(user)
      await user.click(screen.getByRole('button', { name:/Create my account/i }))

      expect((await screen.findByRole('alert')).textContent).toContain('Email or username already exists')
      expect(screen.getByRole('heading', { name:'Create your account' })).toBeTruthy()
      expect(sessionStorage.getItem('nexora-token')).toBeNull()
      expect(localStorage.getItem('nexora-token')).toBeNull()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('opens password reset request flow', async () => {
    renderApp('/auth')
    await userEvent.click(screen.getByRole('button', { name:'Forgot password?' }))
    expect(screen.getByRole('heading', { name:'Reset password' })).toBeTruthy()
  })

  it('submits demo reset request when configured', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok:true,
      json:vi.fn().mockResolvedValue({
        demoResetToken:'test-reset-token',
        message:'If the account exists, reset instructions have been initiated.'
      })
    }))
    renderApp('/auth')
    await userEvent.click(screen.getByRole('button', { name:'Forgot password?' }))
    await userEvent.type(screen.getByPlaceholderText('you@example.com'), 'demo@nexora.ai')
    await userEvent.click(screen.getByRole('button', { name:'Continue' }))
    expect(await screen.findByText(/Demo reset token created/i)).toBeTruthy()
    vi.unstubAllGlobals()
  })

  it('renders dashboard metrics from authenticated API data', async () => {
    mockDashboard()
    renderApp('/app')
    expect(await screen.findByRole('heading',{name:'Welcome, Test Learner 👋'})).toBeTruthy()
    expect(await screen.findByText('72%')).toBeTruthy()
    expect(screen.getByText('50%')).toBeTruthy()
    expect(screen.getAllByText('60%').length).toBeGreaterThan(0)
    expect(screen.getByText('Complete API project')).toBeTruthy()
    expect(screen.getByText('JavaScript')).toBeTruthy()
    vi.unstubAllGlobals()
  })

  it('renders and submits every server-provided assessment question', async () => {
    localStorage.setItem('nexora-token','valid-test-token')
    const questions = Array.from({length:5},(_,index)=>({
      id:`question-${index+1}`,
      prompt:`Assessment question ${index+1}`,
      options:['Correct','Incorrect A','Incorrect B','Incorrect C']
    }))
    let submittedAnswers = null
    vi.stubGlobal('fetch',vi.fn(async (url,options={})=>{
      const path = new URL(url,window.location.origin).pathname
      if(path==='/api/assessments/JavaScript/start') {
        return {ok:true,status:200,json:async()=>({skill:'JavaScript',questions})}
      }
      if(path==='/api/assessments/JavaScript/submit') {
        submittedAnswers=JSON.parse(options.body).answers
        return {ok:true,status:200,json:async()=>({score:100,total:5,explanations:[]})}
      }
      const body=dashboardResponses[path] ?? []
      return {ok:true,status:200,json:async()=>body}
    }))
    renderApp('/assessments')
    await userEvent.click(await screen.findByRole('button',{name:'Begin assessment'}))
    for(let index=1;index<=5;index+=1) {
      expect(await screen.findByRole('heading',{name:`${index}. Assessment question ${index}`})).toBeTruthy()
    }
    for(const answer of screen.getAllByRole('button',{name:'Correct'})) {
      await userEvent.click(answer)
    }
    await userEvent.click(screen.getByRole('button',{name:'Submit assessment'}))
    expect(await screen.findByRole('heading',{name:'100%'})).toBeTruthy()
    expect(submittedAnswers).toHaveLength(5)
    expect(submittedAnswers.every(answer=>Number.isInteger(answer.answerIndex))).toBe(true)
    vi.unstubAllGlobals()
  })

  it('saves project evidence through the project submission endpoint', async () => {
    localStorage.setItem('nexora-token','valid-test-token')
    let projectStarted = false
    const fetchMock = vi.fn(async url=>{
      const path = new URL(url,window.location.origin).pathname
      if(path==='/api/projects/job-tracker/start'){
        projectStarted = true
        return {ok:true,status:200,json:async()=>({status:'in_progress'})}
      }
      if(path==='/api/projects/job-tracker/evidence') return {ok:true,status:201,json:async()=>({
        status:'submitted',evidence:{github:'https://github.com/student/demo'}
      })}
      if(path==='/api/projects') return {ok:true,status:200,json:async()=>projectStarted?[
        {id:'job-tracker',title:'Job Application Tracker',status:'in_progress',progress:10}
      ]:[]}
      const body = dashboardResponses[path]
      return {ok:true,status:200,json:async()=>body}
    })
    vi.stubGlobal('fetch',fetchMock)
    renderApp('/projects')
    await userEvent.click(await screen.findByRole('button',{name:/Start project/}))
    await userEvent.type(screen.getByLabelText('Public GitHub repository URL'),'https://github.com/student/demo')
    await userEvent.click(screen.getByRole('button',{name:'Submit project evidence'}))
    expect(await screen.findByText('Project evidence submitted and saved.')).toBeTruthy()
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/projects/job-tracker/evidence'),expect.objectContaining({
      method:'POST',
      body:JSON.stringify({github:'https://github.com/student/demo'})
    }))
    vi.unstubAllGlobals()
  })

  it('opens the mobile navigation accessibly and returns focus on Escape', async () => {
    mockDashboard()
    renderApp('/app')
    const menuButton = screen.getByRole('button', { name:'Open navigation menu' })
    await userEvent.click(menuButton)
    expect(menuButton.getAttribute('aria-expanded')).toBe('true')
    expect(screen.queryByRole('button', { name:'Close navigation' })).toBeNull()
    expect(screen.getByRole('button', { name:'Close navigation menu' })).toBeTruthy()
    expect(document.activeElement.textContent).toContain('Dashboard')
    await userEvent.keyboard('{Escape}')
    expect(menuButton.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(menuButton)
    vi.unstubAllGlobals()
  })

  it('accepts a supported resume file and shows the returned analysis', async () => {
    mockDashboard({
      ...dashboardResponses,
      '/api/resume': {},
      '/api/resume/analyse': {
        mode:'demo',
        score:75,
        targetCareer:'Software Developer',
        summary:'Review the role-specific suggestions.',
        suggestions:['Add measurable outcomes.'],
        advisory:'Guidance only.',
        strengths:[],
        missingKeywords:[]
      }
    })
    renderApp('/resume')
    const file = new File(['%PDF-1.4 test'], 'resume.pdf', { type:'application/pdf' })
    await userEvent.upload(document.querySelector('#resume-file'), file)
    expect(screen.getByRole('button', { name:/Change selected resume/ })).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name:/Analyse resume/ }))
    expect(await screen.findByText('Resume analysis')).toBeTruthy()
    expect(screen.getByText('Add measurable outcomes.')).toBeTruthy()
    vi.unstubAllGlobals()
  })

  it('shows saved private resumes and removes a file from the list after deletion', async () => {
    mockDashboard({
      ...dashboardResponses,
      '/api/resume': {},
      '/api/resume/uploads': [{id:'saved-resume-1',filename:'resume.pdf',sizeBytes:1024,createdAt:'2026-01-01T00:00:00.000Z'}]
    })
    renderApp('/resume')
    expect(await screen.findByText('resume.pdf')).toBeTruthy()
    await userEvent.click(screen.getByRole('button',{name:'Delete'}))
    expect(await screen.findByText('No original resume files saved.')).toBeTruthy()
    vi.unstubAllGlobals()
  })

  it('adds portfolio projects through a labeled keyboard-accessible form', async () => {
    localStorage.setItem('nexora-token','valid-test-token')
    const savedPortfolio = { public:false,introduction:'',projects:[] }
    const responses = { ...dashboardResponses,'/api/portfolio':savedPortfolio }
    vi.stubGlobal('fetch', vi.fn(async (url,options={}) => {
      const path = new URL(url,window.location.origin).pathname
      if(path==='/api/portfolio'&&options.method==='PUT'){
        Object.assign(savedPortfolio,JSON.parse(options.body))
        return {ok:true,status:200,json:async()=>savedPortfolio}
      }
      return {ok:true,status:200,json:async()=>responses[path] ?? []}
    }))
    renderApp('/portfolio')
    await userEvent.click(await screen.findByRole('button',{name:'+ Add project'}))
    await userEvent.type(screen.getByLabelText('Project title'),'Career tracker')
    await userEvent.click(screen.getByRole('button',{name:'Save project'}))
    expect(await screen.findByRole('heading',{name:'Career tracker'})).toBeTruthy()
    vi.unstubAllGlobals()
  })

  it('does not invent a readiness score when the API reports insufficient evidence', async () => {
    mockDashboard({
      ...dashboardResponses,
      '/api/readiness': {
        score:{value:null,assessmentAverage:null},
        categories:{technical:null,projects:null,communication:null,careerPreparation:null,roadmap:0,targetAlignment:null},
        insufficientEvidence:true,
        counts:{evidence:0,roadmapCompleted:0,roadmapTotal:0}
      },
      '/api/twin': {targetCareer:null,alignment:null,skills:[],evidence:[],counts:{claimed:0,supported:0,verified:0,total:0}}
    })
    renderApp('/app')
    expect(await screen.findByText('Not enough evidence yet')).toBeTruthy()
    expect(screen.getAllByText('—').length).toBeGreaterThan(0)
    vi.unstubAllGlobals()
  })

  it('renders the CareerDNA reflection from saved answers instead of a fixed profile', async () => {
    mockDashboard()
    renderApp('/career-dna')
    expect(await screen.findByText(/Your strongest response was "Strongly agree" to: I enjoy solving complex problems/)).toBeTruthy()
    expect(screen.getByText('These responses are saved to your account.')).toBeTruthy()
    vi.unstubAllGlobals()
  })

  it('labels and renders a saved Gemini CareerDNA analysis', async () => {
    mockDashboard({
      ...dashboardResponses,
      '/api/career-dna': {
        answers:[4,1,1,1],
        analysis:{mode:'ai',model:'gemini-4-hydrogen',report:{
          summary:'Your responses favor exploratory problem solving.',
          strengths:['Curiosity'],
          recommendations:['Compare roles using saved skill evidence.']
        }}
      }
    })
    renderApp('/career-dna')
    expect(await screen.findByText('Gemini')).toBeTruthy()
    expect(screen.getByText('Your responses favor exploratory problem solving.')).toBeTruthy()
    expect(screen.getByText(/Analysis mode: Gemini/)).toBeTruthy()
    vi.unstubAllGlobals()
  })

  it('saves study hours and learning duration in profile settings', async () => {
    localStorage.setItem('nexora-token','valid-test-token')
    let savedProfile = null
    vi.stubGlobal('fetch', vi.fn(async (url, options={}) => {
      const path = new URL(url,window.location.origin).pathname
      if(path === '/api/profile' && options.method === 'PUT'){
        savedProfile = JSON.parse(options.body)
        return {ok:true,status:200,json:async()=>savedProfile}
      }
      if(path === '/api/profile'){
        return {ok:true,status:200,json:async()=>({
          name:'Test Learner',targetCareer:'Data Analyst',
          studyHoursPerWeek:'',learningDurationWeeks:''
        })}
      }
      return {ok:true,status:200,json:async()=>dashboardResponses[path] ?? []}
    }))
    renderApp('/settings')
    await userEvent.type(await screen.findByLabelText('Available study hours per week'), '10')
    await userEvent.type(screen.getByLabelText('Target learning duration in weeks'), '16')
    await userEvent.click(screen.getByRole('button',{name:'Save changes'}))
    expect(await screen.findByText('Profile settings saved.')).toBeTruthy()
    expect(savedProfile.studyHoursPerWeek).toBe('10')
    expect(savedProfile.learningDurationWeeks).toBe('16')
    vi.unstubAllGlobals()
  })
})
