import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Navigate, NavLink, Outlet, Route, Routes, useNavigate } from 'react-router-dom'
import {
  Award, BarChart3, Bell, BriefcaseBusiness, BrainCircuit, Check, ChevronRight,
  CircleUserRound, ClipboardCheck, Compass, FileText, GraduationCap, LayoutDashboard,
  Menu, MessageCircle, Rocket, Search, Settings, Sparkles,
  Target, Upload, UserRound, X, Zap
} from 'lucide-react'
import { api, downloadFile, login, register } from './services/api'
import { StudentDataProvider } from './services/StudentDataContext.jsx'
import { useStudentData } from './services/useStudentData'
import './App.css'
import './quality.css'

const ReadinessRadarChart = lazy(() => import('./components/Charts.jsx')
  .then(module => ({ default: module.ReadinessRadarChart })))
const CareerTwinRadarChart = lazy(() => import('./components/Charts.jsx')
  .then(module => ({ default: module.CareerTwinRadarChart })))

function Logo() {
  return <div className="brand"><span className="brand-mark" aria-hidden="true"><Sparkles size={17} /></span><span>Nexora</span></div>
}

function Landing({ onEnter }) {
  return (
    <div className="landing">
      <nav className="public-nav">
        <Logo />
        <div className="public-links"><a href="#features">Features</a><a href="#how">How it works</a><a href="#stories">Stories</a></div>
        <button className="btn primary" onClick={onEnter}>Start your journey <ChevronRight size={16}/></button>
      </nav>
      <main>
        <section className="hero-section">
          <div className="hero-copy">
            <div className="eyebrow"><span /> AI-POWERED CAREER INTELLIGENCE</div>
            <h1>Discover your potential.<br/><em>Build your future.</em></h1>
            <p>Nexora connects your career discovery, skills, projects and interview preparation into one intelligent growth journey.</p>
            <div className="hero-actions"><button className="btn primary large" onClick={onEnter}>Start your career journey <Rocket size={18}/></button><button className="btn ghost large" onClick={() => document.querySelector('#how')?.scrollIntoView()}>See how it works</button></div>
            <div className="trust-row"><div className="avatars"><b>A</b><b>M</b><b>R</b></div><span>One clear next step for your career journey</span></div>
          </div>
          <div className="hero-visual">
            <div className="orbit orbit-one"/><div className="orbit orbit-two"/>
            <div className="preview-card main-preview">
              <div className="preview-head"><span>Illustrative preview · sample only</span><b>68%</b></div>
              <div className="preview-chart" role="img" aria-label="Illustrative career progress sample chart"><svg viewBox="0 0 360 160" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="heroFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#795cff" stopOpacity=".5"/><stop offset="100%" stopColor="#795cff" stopOpacity="0"/></linearGradient></defs><path d="M0 126 C35 112 46 92 75 102 S120 88 150 70 S190 82 220 50 S270 58 300 30 S335 28 360 14 L360 160 L0 160 Z" fill="url(#heroFill)"/><path d="M0 126 C35 112 46 92 75 102 S120 88 150 70 S190 82 220 50 S270 58 300 30 S335 28 360 14" fill="none" stroke="#9d8cff" strokeWidth="3"/></svg></div>
              <div className="preview-footer"><span>Sample chart</span><span>Not linked to your account</span></div>
            </div>
            <div className="floating-card fc-one"><span className="mini-icon green"><Check size={14}/></span><div><small>Sample achievement</small><strong>SQL verified</strong></div></div>
            <div className="floating-card fc-two"><BrainCircuit size={20}/><div><small>Sample CareerDNA</small><strong>Builder profile</strong></div></div>
          </div>
        </section>
        <section id="how" className="how-section">
          <div className="section-heading"><div className="eyebrow">YOUR JOURNEY</div><h2>Everything you need to become career ready</h2></div>
          <div className="journey-track">
            {[['01','Discover','Understand your strengths and ideal career fit'],['02','Plan','Get a roadmap built around your skill gaps'],['03','Build','Create projects and validate your abilities'],['04','Ready','Improve your resume and ace interviews']].map((item,i)=><div className="journey-item" key={item[0]}><span className={`journey-num n${i}`}>{item[0]}</span><h3>{item[1]}</h3><p>{item[2]}</p></div>)}
          </div>
        </section>
        <section id="features" className="feature-section">
          {[{icon:Compass,title:'CareerDNA',text:'Discover roles that fit your strengths, interests and goals.'},{icon:BrainCircuit,title:'CareerTwin',text:'Build an evidence-based profile that evolves with every achievement.'},{icon:GraduationCap,title:'HireReady AI',text:'Track the exact skills and experiences you need for your target role.'},{icon:MessageCircle,title:'AI Copilot',text:'Get contextual guidance for your next best career action.'}].map(F=><article className="feature-card" key={F.title}><span className="feature-icon"><F.icon size={22}/></span><h3>{F.title}</h3><p>{F.text}</p><button onClick={onEnter}>Explore <ChevronRight size={15}/></button></article>)}
        </section>
        <section id="stories" className="story-section"><div><div className="eyebrow">STUDENT STORIES</div><h2>Built for ambitious learners</h2></div><blockquote>“Nexora gave me a clear plan instead of a list of courses. I could finally see what evidence I needed and what to do next.”<footer><b>Demo story</b><span>Computer Science student</span></footer></blockquote></section>
      </main>
      <footer className="public-footer"><Logo/><span>Discover Your Potential. Build Your Future.</span><small>© 2026 Nexora</small></footer>
    </div>
  )
}

function Shell({ children, title }) {
  const [menu, setMenu] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [notificationError, setNotificationError] = useState('')
  const { values, refresh, update } = useStudentData()
  const notifications = values.notifications?.data || []
  const navigate = useNavigate()
  const menuButtonRef = useRef(null)
  const sidebarRef = useRef(null)
  const pageRef = useRef(null)
  const notificationButtonRef = useRef(null)
  const notificationCloseRef = useRef(null)
  const closeMenu = () => {
    setMenu(false)
    menuButtonRef.current?.focus()
  }
  useEffect(() => {
    const heading = pageRef.current?.querySelector('h1')
    if (heading) {
      heading.setAttribute('tabindex', '-1')
      heading.focus({ preventScroll: true })
    }
  }, [title])
  useEffect(() => {
    if (!menu) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    sidebarRef.current?.querySelector('nav a')?.focus()
    const handleMenuKeys = event => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeMenu()
        return
      }
      if (event.key !== 'Tab') return
      const focusable = sidebarRef.current?.querySelectorAll('a[href],button:not([disabled])')
      if (!focusable?.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', handleMenuKeys)
    return () => {
      document.removeEventListener('keydown', handleMenuKeys)
      document.body.style.overflow = previousOverflow
    }
  }, [menu])
  useEffect(() => {
    if (!notificationsOpen) return undefined
    notificationCloseRef.current?.focus()
    const closeOnEscape = event => {
      if (event.key === 'Escape') {
        setNotificationsOpen(false)
        notificationButtonRef.current?.focus()
      }
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [notificationsOpen])
  const toggleNotifications = async () => {
    if (notificationsOpen) {
      setNotificationsOpen(false)
      return
    }
    setNotificationsOpen(true)
    setNotificationError('')
    await refresh(['notifications'])
  }
  const markRead = async id => {
    try {
      await api(`/notifications/${id}/read`, { method: 'PUT' })
      update('notifications', notifications.map(item => item.id === id ? { ...item, read: true } : item))
    } catch (error) {
      setNotificationError(error.message)
    }
  }
  const nav = [
    [LayoutDashboard,'Dashboard','/app'],[Compass,'CareerDNA','/career-dna'],[UserRound,'CareerTwin','/twin'],
    [Target,'Career Discovery','/careers'],[FileText,'Resume Analyser','/resume'],[ClipboardCheck,'Roadmap','/roadmap'],
    [Rocket,'Projects','/projects'],[Award,'Assessments','/assessments'],[BriefcaseBusiness,'Mock Interviews','/interviews'],
    [BarChart3,'HireReady','/hire-ready'],[CircleUserRound,'Portfolio','/portfolio'],[Settings,'Admin','/admin']
  ]
  return <div className="app-shell">
    <aside className={`sidebar ${menu?'open':''}`} ref={sidebarRef} id="primary-navigation" aria-label="Primary navigation">
      <div className="side-head"><Logo/></div>
      <nav>{nav.map(([Icon,label,path])=><NavLink key={path} to={path} onClick={()=>setMenu(false)}><Icon size={18}/><span>{label}</span></NavLink>)}</nav>
      <div className="side-bottom"><NavLink to="/copilot"><span className="copilot-dot"><Sparkles size={15}/></span><span>AI Copilot</span></NavLink><NavLink to="/settings"><Settings size={18}/><span>Settings</span></NavLink></div>
    </aside>
    {menu && <button type="button" className="backdrop" aria-label="Close navigation menu" onClick={closeMenu} />}
    <div className="workspace">
      <header className="topbar"><button ref={menuButtonRef} type="button" className="icon-btn menu-btn" aria-label="Open navigation menu" aria-controls="primary-navigation" aria-expanded={menu} onClick={()=>setMenu(true)}><Menu size={20}/></button><div className="page-title">{title}</div><div className="top-actions"><button type="button" className="icon-btn" aria-label="Search careers" onClick={()=>navigate('/careers')}><Search size={18}/></button><button ref={notificationButtonRef} type="button" className="icon-btn" aria-label={notifications.some(item=>!item.read)?'Notifications, unread items':'Notifications'} aria-controls="notifications-panel" aria-expanded={notificationsOpen} onClick={toggleNotifications}><Bell size={18}/>{notifications.some(item=>!item.read)&&<i aria-hidden="true" />}</button><button type="button" className="avatar" aria-label="Sign out" onClick={async()=>{try{await api('/auth/logout',{method:'POST'})}catch{}localStorage.removeItem('nexora-token');sessionStorage.removeItem('nexora-token');navigate('/auth')}}>AS</button></div>{notificationsOpen && <div className="notification-panel" id="notifications-panel" role="region" aria-label="Notifications" aria-live="polite"><div><strong>Notifications</strong><button ref={notificationCloseRef} type="button" aria-label="Close notifications" onClick={()=>{setNotificationsOpen(false);notificationButtonRef.current?.focus()}}><X size={15}/></button></div>{values.notifications?.loading?<p role="status">Loading notifications…</p>:notificationError?<p role="alert">{notificationError}</p>:notifications.length?notifications.map(item=><button type="button" className="notification-item" key={item.id} onClick={()=>markRead(item.id)} aria-label={`${item.read?'Read':'Unread'} notification: ${item.title}`}><span className={`notice-dot ${item.read?'purple':''}`} aria-hidden="true"/>{item.title}</button>):<p>No notifications yet.</p>}</div>}</header>
      <main className="page" ref={pageRef} tabIndex="-1">{children}</main>
    </div>
  </div>
}

function Dashboard() {
  const navigate = useNavigate()
  const { values, refresh } = useStudentData()
  const profile = values.profile?.data
  const readiness = values.readiness?.data
  const twin = values.twin?.data
  const roadmap = values.roadmap?.data || []
  const projects = values.projects?.data
  const assessments = values.assessments?.data
  const interviews = values.interviews?.data
  const portfolio = values.portfolio?.data
  const loading = Object.values(values).some(item=>item?.loading)
  const errors = Object.values(values).filter(item=>item?.error).map(item=>item.error.message)
  const completedTasks = roadmap.filter(task=>task.status==='completed').length
  const roadmapProgress = roadmap.length ? Math.round(completedTasks/roadmap.length*100) : null
  const profileFields = [profile?.name,profile?.college,profile?.degree,profile?.graduationYear,profile?.targetCareer]
  const profileStrength = profileFields.filter(value=>String(value || '').trim()).length
  const profileCompletion = profile ? Math.round(profileStrength/profileFields.length*100) : undefined
  const radar = readiness ? Object.entries(readiness.categories || {})
    .filter(([,score])=>Number.isFinite(score))
    .map(([subject,score])=>({subject:subject.replace(/([A-Z])/g,' $1'),A:score})) : []
  const skills = (twin?.skills || []).filter(skill=>skill.current !== null || skill.target !== null)
  const nextTask = roadmap.find(task=>task.status!=='completed')
  const targetCareer = profile?.targetCareer || twin?.targetCareer
  const metricValue = (value,suffix='') => value === null || value === undefined ? '—' : `${value}${suffix}`
  return <Shell title="Dashboard">
    <div className="welcome-row"><div><p className="overline">YOUR CAREER JOURNEY</p><h1>{profile?.name ? `Welcome, ${profile.name}` : 'Your career journey'} <span>👋</span></h1><p>Progress based on your saved profile and activity.</p></div><div><button className="btn secondary" onClick={()=>refresh()} disabled={loading}>{loading?'Refreshing…':'Refresh data'}</button> <button className="btn primary" onClick={()=>navigate('/copilot')}><Sparkles size={16}/> Ask Career Copilot</button></div></div>
    {errors.length>0&&<section className="panel" role="alert" style={{padding:14,marginBottom:14,color:'#ffaaa7'}}>Some saved data could not be loaded: {[...new Set(errors)].join('; ')}</section>}
    <div className="metrics-grid">
      {[
        ['Career readiness',readiness?.score?.value,'%',readiness?.insufficientEvidence?'Not enough evidence yet':'Measured category average',BarChart3],
        ['Profile strength',profileCompletion,'%',profile?.name||'Complete your profile details',UserRound],
        ['Roadmap progress',roadmapProgress,'%',`${completedTasks} of ${roadmap.length} tasks complete`,ClipboardCheck],
        ['Target alignment',twin?.alignment,'%',targetCareer||'Choose a target career',Target]
      ].map(([label,value,unit,note,Icon])=><article className="metric-card" key={label} aria-busy={loading&&value===undefined}><div><span>{label}</span><Icon size={18}/></div><strong>{loading&&value===undefined?<span className="skeleton skeleton-number" role="status" aria-label="Loading value"/>:metricValue(value,unit)}</strong><p>{note}</p></article>)}
    </div>
    <div className="dashboard-grid">
      <section className="panel next-action"><div className="panel-head"><div><small>YOUR NEXT BEST ACTION</small><h2>{nextTask?.name || (loading?'Loading your roadmap…':'No open roadmap tasks')}</h2></div>{nextTask&&<span className="priority">{nextTask.priority?.toUpperCase() || 'IN PROGRESS'}</span>}</div><p>{nextTask?`Continue your saved ${nextTask.category || 'career'} task.`:'Add a task to create your next step.'}</p><div className="action-meta">{nextTask&&<><span><ClockIcon/> {nextTask.duration || 45} min</span><span><Target size={15}/> {targetCareer || 'No target selected'}</span></>}</div><button className="btn primary" onClick={()=>navigate('/roadmap')}>Open roadmap <ChevronRight size={16}/></button></section>
      <section className="panel radar-panel"><div className="panel-head"><h2>Readiness categories</h2><span className="status">{readiness?.insufficientEvidence?'Building evidence':'Measured'}</span></div>{values.readiness?.loading&&!readiness?<div className="radar-wrap" aria-busy="true"><p role="status">Loading readiness data…</p><div className="skeleton skeleton-chart" aria-hidden="true"/></div>:radar.length>=3?<div className="radar-wrap" role="img" aria-label="Measured readiness category radar chart"><Suspense fallback={<p role="status">Loading chart…</p>}><ReadinessRadarChart data={radar}/></Suspense></div>:<p>{loading?'Loading readiness data…':'Not enough measured categories to draw a chart yet.'}</p>}</section>
      <section className="panel road-panel"><div className="panel-head"><h2>Learning roadmap</h2><NavLink to="/roadmap">View all <ChevronRight size={14}/></NavLink></div><div className="task-list">{roadmap.slice(0,4).map(task=><button className="task-row" key={task.id} onClick={()=>navigate('/roadmap')}><span className={task.status==='completed'?'task-check done':'task-check'}>{task.status==='completed'&&<Check size={13}/>}</span><span><b>{task.name}</b><small>{task.category || task.status}</small></span><ChevronRight size={16}/></button>)}{!roadmap.length&&!loading&&<p>No roadmap tasks yet.</p>}</div></section>
      <section className="panel twin-panel"><div className="panel-head"><h2>CareerTwin snapshot</h2><NavLink to="/twin">View profile</NavLink></div><div className="twin-body"><div className="twin-ring"><span>{metricValue(twin?.alignment,'%')}</span><small>alignment</small></div><div className="skill-lines">{skills.slice(0,4).map(skill=><div key={skill.name}><span>{skill.name} <small>{skill.level || 'No evidence'}</small></span><div><i style={{width:`${skill.current || 0}%`}}/></div></div>)}{!skills.length&&!loading&&<p>No skill evidence recorded yet.</p>}</div></div></section>
    </div>
    <p className="detail-note">Readiness is the average of available measured categories (technical evidence, project submissions, completed interviews, resume analysis, roadmap completion and target-skill alignment). A score is withheld until at least three categories and three evidence/activity items are available. It is not an employment prediction.</p>
    <div className="metrics-grid">{[
      ['Projects',projects?.length ?? null],['Assessments',assessments?.length ?? null],['Completed interviews',interviews ? interviews.filter(item=>item.status==='completed').length : null],
      ['Portfolio projects',portfolio ? portfolio.projects?.length ?? 0 : null]
    ].map(([label,count])=><article className="metric-card" key={label}><div><span>{label}</span><BriefcaseBusiness size={18}/></div><strong>{loading&&count===null?'…':metricValue(count)}</strong><p>Saved activity for your account</p></article>)}</div>
  </Shell>
}

function ClockIcon(){return <span className="clock-icon">◷</span>}

const careerDnaQuestions=['I enjoy solving complex problems','I prefer working with people','I am curious about how products are built','I like analysing patterns in data']
const careerDnaScale=['Strongly disagree','Disagree','Neutral','Agree','Strongly agree']

function aiModeLabel(mode){
  return mode==='ai'?'Gemini':mode==='demo-fallback'?'Demo fallback':'Demo'
}

function AiAnalysisPanel({title,result,items}){
  if(!result)return null
  return <section className="panel" style={{padding:18,marginTop:14}}>
    <h2>{title} · {aiModeLabel(result.mode)}</h2>
    <p>{result.data.summary}</p>
    {items.map(([label,values])=><div key={label}><b>{label}</b><ul>
      {values.map((item,index)=><li key={`${label}-${index}`}>{typeof item==='string'?item:`${item.skill}: ${item.practiceAction}`}</li>)}
    </ul></div>)}
    <small>AI guidance is advisory and uses only available saved account data.</small>
  </section>
}

function careerDnaSummary(answers){
  if(answers.length!==careerDnaQuestions.length||answers.some(answer=>!Number.isInteger(answer)))return ''
  const strongest=Math.max(...answers)
  const strongestQuestions=answers.reduce((matches,answer,index)=>{
    if(answer===strongest)matches.push(careerDnaQuestions[index])
    return matches
  },[])
  if(strongestQuestions.length===answers.length)return 'Your responses were evenly distributed across the prompts.'
  return `Your strongest response was "${careerDnaScale[strongest]}" to: ${strongestQuestions.join('; ')}. Treat this as a reflection prompt, not a personality diagnosis.`
}

function CareerDNA(){
  const [step,setStep]=useState(0)
  const [answers,setAnswers]=useState([null,null,null,null])
  const [dnaError,setDnaError]=useState('')
  const [saving,setSaving]=useState(false)
  const [loading,setLoading]=useState(true)
  const [saved,setSaved]=useState(false)
  const [analysis,setAnalysis]=useState(null)
  const summary=careerDnaSummary(answers)
  useEffect(()=>{
    api('/career-dna')
      .then(result=>{
        if(result?.answers?.length===careerDnaQuestions.length){
          setAnswers(result.answers)
          setStep(careerDnaQuestions.length)
          setSaved(true)
          setAnalysis(result.analysis || null)
        }
      })
      .catch(error=>setDnaError(error.message))
      .finally(()=>setLoading(false))
  },[])
  const continueAssessment=async()=>{
    if(step===careerDnaQuestions.length-1){
      setSaving(true)
      try{
        const result=await api('/career-dna',{method:'POST',body:JSON.stringify({answers})})
        setAnalysis(result.analysis || null)
        setSaved(true)
        setDnaError('')
      }catch(error){
        setDnaError(error.message)
        setSaving(false)
        return
      }
      setSaving(false)
    }
    setStep(current=>current+1)
  }
  const restart=()=>{
    setAnswers([null,null,null,null])
    setStep(0)
    setSaved(false)
    setAnalysis(null)
  }
  const aiResult=analysis?.report
  const modeLabel=analysis?.mode==='ai'?'Gemini':analysis?.mode==='demo-fallback'?'Demo fallback':'Demo'
  return <Shell title="CareerDNA">
    <div className="page-heading"><div><p className="overline">CAREER PREFERENCES</p><h1>CareerDNA</h1><p>Explore how your interests and strengths connect to career paths.</p>{dnaError&&<p role="alert" className="form-error">{dnaError}</p>}</div><span className="demo-pill">{analysis?modeLabel:'Preference reflection'}</span></div>
    <div className="dna-layout"><section className="panel dna-assessment"><div className="panel-head"><h2>{step < careerDnaQuestions.length ? `Question ${step+1} of ${careerDnaQuestions.length}`:'Your saved responses'}</h2><span>{Math.round((step/careerDnaQuestions.length)*100)}%</span></div>
      {loading?<p role="status">Loading your saved responses…</p>:step<careerDnaQuestions.length?<><div className="dna-progress" role="progressbar" aria-label="CareerDNA question progress" aria-valuemin="0" aria-valuemax={careerDnaQuestions.length} aria-valuenow={step+1}><i style={{width:`${((step+1)/careerDnaQuestions.length)*100}%`}}/></div><h3 id="career-dna-question">{careerDnaQuestions[step]}</h3><div className="scale-options" role="group" aria-labelledby="career-dna-question">{careerDnaScale.map((option,index)=><button type="button" aria-pressed={answers[step]===index} className={answers[step]===index?'selected':''} onClick={()=>setAnswers(current=>current.map((answer,position)=>position===step?index:answer))} key={option}>{option}</button>)}</div><button className="btn primary" disabled={answers[step]==null||saving} onClick={continueAssessment}>{saving?'Saving…':'Continue'} <ChevronRight size={16}/></button></>:<div className="dna-result"><div className="dna-badge" aria-hidden="true"><BrainCircuit size={34}/></div><h2>Preference reflection</h2><p>{aiResult?.summary || summary || 'Complete all preference prompts to see your saved reflection.'}</p>{aiResult?.strengths?.length>0&&<p>Response themes: {aiResult.strengths.join(' · ')}</p>}{aiResult?.recommendations?.map((item,index)=><p key={index}>{item}</p>)}{saved&&<p>These responses are saved to your account. {analysis?`Analysis mode: ${modeLabel}.`:''}</p>}<button className="btn secondary" onClick={restart}>Update responses</button></div>}
    </section><aside className="panel dna-summary"><h2>How it works</h2>{['Answer quick preference prompts','Responses are saved to your account','Review the reflection from your answers'].map((item,index)=><div className="how-row" key={item}><span>{index+1}</span><p>{item}</p></div>)}<small>This preference reflection is not a scientific or definitive personality diagnosis.</small></aside></div>
  </Shell>
}

function CareerDiscovery(){
 const [careerOptions,setCareerOptions]=useState([])
 const [selectedCareerId,setSelectedCareerId]=useState(null)
 const [notice,setNotice]=useState('')
 const [recommendations,setRecommendations]=useState(null)
 const [comparison,setComparison]=useState(null)
 const [aiLoading,setAiLoading]=useState(false)
 const { values, refresh }=useStudentData()
 const profile=values.profile?.data
 const [loading,setLoading]=useState(true)
 useEffect(()=>{
   api('/careers').then(items=>{
     const mapped=items.map(career=>({
       ...career,
       tag:career.tag || career.requiredSkills?.[0] || 'Career',
       skills:career.requiredSkills || [],
       icon:career.title.split(/\s+/).map(word=>word[0]).join('').slice(0,2).toUpperCase()
     }))
     setCareerOptions(mapped)
   }).catch(error=>setNotice(error.message)).finally(()=>setLoading(false))
 },[])
 useEffect(()=>{
   api('/ai/reports/careerRecommendations').then(report=>{
     if(report)setRecommendations({...report,data:report.report})
   }).catch(error=>setNotice(error.message))
   api('/ai/reports/careerComparison').then(report=>{
     if(report)setComparison({...report,data:report.report})
   }).catch(error=>setNotice(error.message))
 },[])
 const selected=careerOptions.find(item=>item.id===selectedCareerId)||careerOptions.find(item=>item.title===profile?.targetCareer)||careerOptions[0]||null
 const getRecommendations=async()=>{
   setAiLoading(true);setNotice('')
   try{setRecommendations(await api('/careers/recommendations',{method:'POST'}))}
   catch(error){setNotice(error.message)}
   finally{setAiLoading(false)}
 }
 const compareRoles=async()=>{
   const first=selected
   const second=careerOptions.find(item=>item.id!==first?.id&&item.title!==profile?.targetCareer)
   if(!first||!second){setNotice('Choose two different roles to compare.');return}
   setAiLoading(true);setNotice('')
   try{setComparison(await api('/careers/compare',{method:'POST',body:JSON.stringify({careerIds:[first.id,second.id]})}))}
   catch(error){setNotice(error.message)}
   finally{setAiLoading(false)}
 }
 const chooseCareer=async()=>{
   if(!selected)return
   try{await api(`/careers/${selected.id}/target`,{method:'POST'});await refresh(['profile','readiness','twin']);setNotice(`${selected.title} saved as your target career.`)}
   catch(error){setNotice(error.message)}
 }
 const modeLabel=aiModeLabel
 return <Shell title="Career Discovery">
   <div className="page-heading"><div><p className="overline">EXPLORE YOUR OPTIONS</p><h1>Career discovery</h1><p>Compare roles and choose a target career to personalise Nexora.</p>{notice&&<p role="status">{notice}</p>}</div>
     <div><button className="btn secondary" onClick={getRecommendations} disabled={aiLoading}>{aiLoading?'Working…':'Get AI recommendations'}</button> <button className="btn secondary" onClick={compareRoles} disabled={aiLoading}>Compare roles with AI</button></div>
   </div>
   {recommendations&&<section className="panel compare-panel" style={{padding:18,marginBottom:12}}><h2>Career recommendations · {modeLabel(recommendations.mode)}</h2><p>Advisory suggestions based on your saved profile and evidence; not hiring predictions.</p>{recommendations.data.recommendations.map(item=><div key={item.careerId}><b>{item.title}</b><p>{item.rationale}</p><small>Supported skills: {item.matchingSkills.join(', ')||'None recorded'} · To build: {item.gaps.join(', ')||'No listed gaps'}</small></div>)}</section>}
   {comparison&&<section className="panel compare-panel" style={{padding:18,marginBottom:12}}><h2>AI role comparison · {modeLabel(comparison.mode)}</h2><p>{comparison.data.summary}</p><div className="compare-grid">{comparison.data.comparisons.map(item=><div key={item.careerId}><b>{item.title}</b><p>Supported skills: {item.supportedSkills.join(', ')||'None recorded'}</p><p>Skills to build: {item.skillsToBuild.join(', ')||'No listed gaps'}</p><small>{item.tradeoffs}</small></div>)}</div></section>}
   {loading?<p role="status">Loading career roles…</p>:!careerOptions.length?<p>No career roles are available.</p>:<div className="career-layout"><div className="career-list" role="group" aria-label="Career options">{careerOptions.map(c=><button type="button" aria-pressed={selected?.title===c.title} className={`career-card ${selected?.title===c.title?'selected':''}`} onClick={()=>{setSelectedCareerId(c.id);setNotice('')}} key={c.title}><span className="career-logo" aria-hidden="true">{c.icon}</span><div><div className="career-title-row"><h3>{c.title}</h3><b>Illustrative fit</b></div><p>{c.description}</p><span className="career-tag">{c.tag}</span></div></button>)}</div>{selected&&<aside className="panel career-detail"><div className="panel-head"><h2>{selected.title}</h2><span className="career-logo" aria-hidden="true">{selected.icon}</span></div><p>{selected.description}</p><h4>Recommended skills</h4><div className="tag-list">{selected.skills.map(skill=><span key={skill}>{skill}</span>)}</div><h4>Career growth</h4><p className="detail-note">Career catalogue guidance is curated, not an individualized labor-market prediction.</p><button className="btn primary full" onClick={chooseCareer}>Choose target career</button></aside>}</div>}
 </Shell>
}

function CareerTwin(){
 const [refreshMessage,setRefreshMessage]=useState('')
 const [refreshing,setRefreshing]=useState(false)
 const { values, refresh } = useStudentData()
 const twin=values.twin?.data
 const evidence=twin?.evidence || []
 const radar=(twin?.skills || []).filter(skill=>skill.current!==null || skill.target!==null)
 const refreshTwin=async()=>{
   setRefreshing(true)
   try{const result=await api('/twin/refresh',{method:'POST'});await refresh(['twin','readiness']);setRefreshMessage(`Analysis mode: ${result.mode==='ai'?'Gemini':result.mode==='demo-fallback'?'Demo fallback':'Demo'}.`)}
   catch(error){setRefreshMessage(error.message)}
   finally{setRefreshing(false)}
 }
 const analysis=twin?.analysis?.report
 const modeLabel=twin?.analysis?.mode==='ai'?'Gemini':twin?.analysis?.mode==='demo-fallback'?'Demo fallback':'Demo'
 return <Shell title="CareerTwin"><div className="page-heading"><div><p className="overline">YOUR EVOLVING PROFILE</p><h1>CareerTwin</h1><p>Skills supported by evidence, not just claims.</p>{refreshMessage&&<p role="status">{refreshMessage}</p>}</div><button className="btn secondary" onClick={refreshTwin} disabled={refreshing}>{refreshing?'Analysing…':<><Zap size={16}/> Analyse twin</>}</button></div><div className="twin-grid"><section className="panel twin-main"><div className="panel-head"><h2>Skill profile vs. target role</h2><span className="status">Target: {twin?.targetCareer || 'Not selected'}</span></div>{values.twin?.loading?<p>Loading saved evidence…</p>:radar.length?<><div className="large-radar" role="img" aria-label="Career skills and target requirements radar chart"><Suspense fallback={<p role="status">Loading chart…</p>}><CareerTwinRadarChart data={radar}/></Suspense></div><small>{twin.explanation}</small></>:<p>No target role skills or evidence available yet. Select a career and add project or assessment evidence.</p>}{analysis&&<div className="detail-note"><b>CareerTwin analysis · {modeLabel}</b><p>{analysis.summary}</p>{analysis.supportedStrengths?.length>0&&<p>Supported evidence: {analysis.supportedStrengths.join(' · ')}</p>}{analysis.nextSkills?.length>0&&<p>Suggested next skills: {analysis.nextSkills.join(' · ')}</p>}<small>{analysis.caveat}</small></div>}</section><section className="panel evidence-panel"><h2>Evidence levels</h2>{[['CLAIMED','Skills you entered',twin?.counts?.claimed || 0,'gray'],['SUPPORTED','Backed by projects',twin?.counts?.supported || 0,'purple'],['VERIFIED','Passed assessment',twin?.counts?.verified || 0,'green']].map(e=><div className={`evidence-row ${e[3]}`} key={e[0]}><div><b>{e[0]}</b><span>{e[1]}</span></div><strong>{e[2]}</strong></div>)}</section><section className="panel activity-panel"><div className="panel-head"><h2>Recent growth</h2></div>{evidence.slice(0,5).map((item,index)=><div className="timeline-row" key={`${item.skill}-${item.date}-${index}`}><span>{item.level==='VERIFIED'?'✓':'•'}</span><p>{item.skill} · {item.source}<small>{item.date ? new Date(item.date).toLocaleDateString() : 'Saved evidence'}</small></p></div>)}{!evidence.length&&<p>No activity recorded yet.</p>}</section></div></Shell>
}

function Roadmap(){
 const [notice,setNotice]=useState('')
 const [generating,setGenerating]=useState(false)
 const [aiRoadmap,setAiRoadmap]=useState(null)
 const { values, refresh, update } = useStudentData()
 useEffect(()=>{
   api('/ai/reports/roadmap').then(report=>{if(report)setAiRoadmap({...report,data:report.report})})
     .catch(error=>setNotice(error.message))
 },[])
 const tasks=(values.roadmap?.data || []).map(task=>({...task,done:task.status==='completed'}))
 const addTask=async()=>{
   try{await api('/roadmap/tasks',{method:'POST',body:JSON.stringify({name:'Learn API authentication',category:'Backend'})});await refresh(['roadmap','readiness']);setNotice('Task added to your roadmap.')}
   catch(error){setNotice(error.message)}
 }
 const generateRoadmap=async()=>{
   setGenerating(true);setNotice('')
   try{const result=await api('/roadmap/generate',{method:'POST'});setAiRoadmap(result);await refresh(['roadmap','readiness']);setNotice(`Roadmap suggestions added · ${result.mode==='ai'?'Gemini':result.mode==='demo-fallback'?'Demo fallback':'Demo'}.`)}
   catch(error){setNotice(error.message)}
   finally{setGenerating(false)}
 }
 const toggleTask=async task=>{
   const done=!task.done
   const next=(values.roadmap?.data || []).map(item=>item.id===task.id?{...item,status:done?'completed':'in_progress'}:item)
   update('roadmap',next)
   if(task.id){try{await api(`/roadmap/${task.id}`,{method:'PUT',body:JSON.stringify({status:done?'completed':'in_progress'})});await refresh(['roadmap','readiness','twin'])}catch(error){update('roadmap',values.roadmap?.data || []);setNotice(error.message)}}
 }
 const doneCount=tasks.filter(task=>task.done).length
 const progress=tasks.length?Math.round(doneCount/tasks.length*100):null
 const profile=values.profile?.data
 return <Shell title="Personalised Roadmap"><div className="page-heading"><div><p className="overline">{profile?.targetCareer || 'CAREER ROADMAP'}</p><h1>Learning roadmap</h1><p>Build the exact skills needed for your target role.</p>{notice&&<p role="status">{notice}</p>}{values.roadmap?.error&&<p role="alert">{values.roadmap.error.message}</p>}</div><div><button className="btn secondary" onClick={generateRoadmap} disabled={generating}>{generating?'Generating…':'Generate AI roadmap'}</button> <button className="btn primary" onClick={addTask}>+ Add task</button></div></div>{aiRoadmap&&<section className="panel" style={{padding:18,marginBottom:14}}><b>Learning plan · {aiRoadmap.mode==='ai'?'Gemini':aiRoadmap.mode==='demo-fallback'?'Demo fallback':'Demo'}</b><p>{aiRoadmap.data.summary}</p><small>Schedule: {profile?.studyHoursPerWeek?`${profile.studyHoursPerWeek} hours/week`: 'Set study hours in Settings'} · {profile?.learningDurationWeeks?`${profile.learningDurationWeeks} week target`:'Set a target duration in Settings'}.</small></section>}<div className="roadmap-layout"><aside className="panel roadmap-summary"><h2>Roadmap progress</h2><div className="progress-ring"><span>{progress===null?'—':`${progress}%`}</span></div><p><b>{doneCount}</b> of {tasks.length} tasks complete</p></aside><section className="roadmap-phases">{values.roadmap?.loading&&!tasks.length?<div className="panel">Loading your saved roadmap…</div>:tasks.length?tasks.map((task,index)=><div className="phase" key={task.id}><div className="phase-head"><span>{index+1}</span><h3>{task.week?`Week ${task.week} · `:''}{task.category || 'Personal'}</h3><small>{task.status}</small></div><div className="roadmap-task"><button className={task.done?'task-check done':'task-check'} onClick={()=>toggleTask(task)} aria-label={`${task.done?'Mark incomplete':'Mark complete'}: ${task.name}`}>{task.done&&<Check size={13}/>}</button><div><b>{task.name}</b><small>{task.category} · {task.duration||45} min</small></div><button className="icon-btn" onClick={()=>setNotice(`${task.name}: ${task.description||'Learning task in your roadmap.'}`)} aria-label={`View ${task.name}`}><ChevronRight size={15}/></button></div></div>):<div className="panel">Your roadmap is empty. Add a task to get started.</div>}</section></div></Shell>
}

function Resume(){
 const { refresh }=useStudentData()
 const [text,setText]=useState('')
 const [file,setFile]=useState(null)
 const [result,setResult]=useState(null)
 const [error,setError]=useState('')
 const [fileError,setFileError]=useState('')
 const [savedUploads,setSavedUploads]=useState([])
 const [uploadsLoading,setUploadsLoading]=useState(true)
 const [uploadAction,setUploadAction]=useState(null)
 const [loading,setLoading]=useState(false)
 const chooseFile=candidate=>{
   if(!candidate)return
   const extension=candidate.name.split('.').pop()?.toLowerCase()
   const allowedTypes=['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document']
   if(candidate.size>5*1024*1024||!['pdf','docx'].includes(extension)||candidate.type&&!allowedTypes.includes(candidate.type)){
     setFile(null)
     setError('Choose a PDF or DOCX resume that is no larger than 5 MB.')
     return
   }
   setFile(candidate)
   setError('')
 }
 const handleDrop=event=>{
   event.preventDefault()
   chooseFile(event.dataTransfer.files?.[0])
 }
 useEffect(()=>{
   api('/resume').then(saved=>{
     if(saved?.text)setText(saved.text)
     if(saved?.analysis)setResult(saved.analysis)
   }).catch(cause=>setError(cause.message))
   api('/resume/uploads').then(setSavedUploads).catch(cause=>setFileError(cause.message))
     .finally(()=>setUploadsLoading(false))
 },[])
 const analyze=async()=>{
   setLoading(true);setError('')
   try{
     const body=file?new FormData():JSON.stringify({text})
     if(file)body.append('resume',file)
     const analysis=await api('/resume/analyse',{method:'POST',body})
     setResult(analysis)
     if(analysis.savedUpload)setSavedUploads(current=>[analysis.savedUpload,...current])
     await refresh(['readiness'])
   }catch(cause){setError(cause.message)}
   finally{setLoading(false)}
 }
 const downloadSavedUpload=async upload=>{
   setUploadAction({id:upload.id,kind:'download'});setFileError('')
   try{await downloadFile(`/resume/uploads/${encodeURIComponent(upload.id)}/download`,upload.filename)}
   catch(cause){setFileError(cause.message)}
   finally{setUploadAction(null)}
 }
 const deleteSavedUpload=async upload=>{
   setUploadAction({id:upload.id,kind:'delete'});setFileError('')
   try{
     await api(`/resume/uploads/${encodeURIComponent(upload.id)}`,{method:'DELETE'})
     setSavedUploads(current=>current.filter(item=>item.id!==upload.id))
   }catch(cause){setFileError(cause.message)}
   finally{setUploadAction(null)}
 }
 const modeLabel=result?.mode==='ai'?'Gemini':result?.mode==='demo-fallback'?'Demo fallback':'Demo'
 return <Shell title="Resume Analyser">
   <div className="page-heading"><div><p className="overline">ROLE-SPECIFIC REVIEW</p><h1>Resume Analyser</h1><p>Get actionable feedback while preserving your original experience.</p></div></div>
   <div className="resume-layout">{!result?<section className="panel resume-upload">
     <div className="upload-zone" onDragOver={event=>event.preventDefault()} onDrop={handleDrop} aria-label="Resume upload drop zone">
       <Upload size={28} aria-hidden="true"/><h3>Upload resume</h3><p>PDF or DOCX, up to 5 MB</p>
       <button type="button" className="btn secondary" onClick={()=>document.querySelector('#resume-file')?.click()} aria-label={file?`Change selected resume, ${file.name}`:'Choose a PDF or DOCX resume'}><Upload size={15} aria-hidden="true"/>{file?file.name:'Choose file'}</button>
       <input id="resume-file" type="file" accept=".pdf,.docx" hidden onChange={event=>chooseFile(event.target.files?.[0])}/>
     </div>
     <div className="or-divider"><span>OR</span></div>
     <label htmlFor="resume-text">Paste resume text<textarea id="resume-text" value={text} onChange={event=>setText(event.target.value)} placeholder="Paste your resume content here..."/></label>
     <button className="btn primary" disabled={loading||(!file&&!text.trim())} onClick={analyze}>{loading?'Analysing…':'Analyse resume'} <Sparkles size={16}/></button>
     {error&&<p role="alert" className="form-error">{error}</p>}
   </section>:<>
     <section className="panel analysis-main"><div className="panel-head"><h2>Resume analysis</h2><span className="demo-pill">{modeLabel}</span></div><div className="resume-score"><div><strong>{result.score??'—'}</strong><small>{result.score==null?'unscored':'/100'}</small></div><p><b>{result.targetCareer||'Select a target role'}</b><br/>{result.summary}</p></div><h3>Suggested improvements</h3>{(result.suggestions||[]).map((suggestion,index)=><div className="suggestion" key={suggestion}><span><Check size={14}/></span><div><b>Suggestion {index+1}</b><p>{suggestion}</p></div></div>)}<p className="detail-note">{result.advisory}</p><button className="btn secondary" onClick={()=>setResult(null)}>Analyse another version</button></section>
     <aside className="panel keyword-panel"><h2>Target-skill keyword coverage</h2>{!(result.strengths||[]).length&&!(result.missingKeywords||[]).length?<p>Choose a target career to calculate keyword coverage.</p>:[...(result.strengths||[]).map(keyword=>[keyword,100]),...(result.missingKeywords||[]).map(keyword=>[keyword,0])].map(([keyword,score])=><div className="keyword-row" key={keyword}><span>{keyword}</span><div><i style={{width:`${score}%`}}/></div><b>{score?'Found':'Not found'}</b></div>)}</aside>
   </>}</div>
   <section className="panel resume-files" aria-labelledby="saved-resumes-heading">
     <div className="panel-head"><h2 id="saved-resumes-heading">Saved original resumes</h2><span className="status">Private to your account</span></div>
     <p className="detail-note">Original uploads remain available until you delete them. Deleting a file does not erase its separately saved extracted text or analysis.</p>
     {fileError&&<p role="alert" className="form-error">{fileError}</p>}
     {uploadsLoading?<p role="status">Loading saved files…</p>:savedUploads.length?
       <div className="resume-file-list">{savedUploads.map(upload=><div className="resume-file-row" key={upload.id}>
         <div><b>{upload.filename}</b><small>{Math.ceil(upload.sizeBytes/1024)} KB · {new Date(upload.createdAt).toLocaleDateString()}</small></div>
         <div className="resume-file-actions">
           <button className="btn secondary" type="button" disabled={Boolean(uploadAction)} onClick={()=>downloadSavedUpload(upload)}>{uploadAction?.id===upload.id&&uploadAction.kind==='download'?'Downloading…':'Download'}</button>
           <button className="btn ghost" type="button" disabled={Boolean(uploadAction)} onClick={()=>deleteSavedUpload(upload)}>{uploadAction?.id===upload.id&&uploadAction.kind==='delete'?'Deleting…':'Delete'}</button>
         </div>
       </div>)}</div>:<p>No original resume files saved.</p>}
   </section>
 </Shell>
}

function Projects(){
 const { values, refresh }=useStudentData()
 const project=values.projects?.data?.find(item=>item.id==='job-tracker')
 const evidenceLevel=values.twin?.data?.evidence?.length
   ? [...values.twin.data.evidence].sort((a,b)=>{
       const scores={VERIFIED:3,SUPPORTED:2,CLAIMED:1}
       return (scores[b.level]||0)-(scores[a.level]||0)
     })[0]?.level
   : null
 const started=project?.status==='in_progress' || project?.status==='submitted'
 const [github,setGithub]=useState('')
 const [evidenceStatus,setEvidenceStatus]=useState('')
 const [error,setError]=useState('')
 const [starting,setStarting]=useState(false)
 const [mentorQuestion,setMentorQuestion]=useState('')
 const [mentorResult,setMentorResult]=useState(null)
 const [projectIdeas,setProjectIdeas]=useState(null)
 const [aiLoading,setAiLoading]=useState(false)
 const [evidenceLoading,setEvidenceLoading]=useState(false)
 useEffect(()=>{
   api('/ai/reports/projectRecommendations').then(report=>{
     if(report)setProjectIdeas({...report,data:report.report})
   }).catch(cause=>setError(cause.message))
   api('/ai/reports/projectMentor').then(report=>{
     if(report)setMentorResult({...report,data:report.report})
   }).catch(cause=>setError(cause.message))
 },[])
 const startProject=async()=>{
   setStarting(true);setError('')
   try{await api('/projects/job-tracker/start',{method:'POST',body:JSON.stringify({title:'Job Application Tracker'})});await refresh(['projects','readiness'])}
   catch(cause){setError(cause.message)}
   finally{setStarting(false)}
 }
 const verifyGitHub=async()=>{if(!github.trim()){setEvidenceStatus('Enter a public GitHub repository URL first.');return}setEvidenceLoading(true);setEvidenceStatus('');try{const evidence=await api('/evidence/github',{method:'POST',body:JSON.stringify({github})});setEvidenceStatus(`${evidence.level}: ${evidence.repository} (${evidence.language||'language not detected'})`);await refresh(['twin','readiness'])}catch(cause){setEvidenceStatus(cause.message)}finally{setEvidenceLoading(false)}}
 const submitProjectEvidence=async()=>{if(!started){setEvidenceStatus('Start the project before submitting evidence.');return}if(!github.trim()){setEvidenceStatus('Enter a public GitHub repository URL first.');return}setEvidenceLoading(true);setEvidenceStatus('');try{await api('/projects/job-tracker/evidence',{method:'POST',body:JSON.stringify({github})});setEvidenceStatus('Project evidence submitted and saved.');await refresh(['projects','twin','readiness'])}catch(cause){setEvidenceStatus(cause.message)}finally{setEvidenceLoading(false)}}
 const getProjectIdeas=async()=>{
   setAiLoading(true);setError('')
   try{setProjectIdeas(await api('/projects/recommendations',{method:'POST'}))}
   catch(cause){setError(cause.message)}
   finally{setAiLoading(false)}
 }
 const askMentor=async()=>{
   if(!mentorQuestion.trim())return
   setAiLoading(true);setError('')
   try{setMentorResult(await api('/projects/mentor',{method:'POST',body:JSON.stringify({
     projectKey:started?'job-tracker':undefined,projectTitle:'Job Application Tracker',question:mentorQuestion
   })}));setMentorQuestion('')}
   catch(cause){setError(cause.message)}
   finally{setAiLoading(false)}
 }
 const modeLabel=aiModeLabel
 return <Shell title="AI Project Mentor">
   <div className="page-heading"><div><p className="overline">BUILD REAL EVIDENCE</p><h1>Project builder</h1><p>Turn missing skills into portfolio-ready experience.</p></div><button className="btn secondary" onClick={getProjectIdeas} disabled={aiLoading}>{aiLoading?'Working…':'Get AI project ideas'}</button></div>
   {projectIdeas&&<section className="panel project-ideas"><h2>Project ideas · {modeLabel(projectIdeas.mode)}</h2>{evidenceLevel&&<p>Matched to your strongest evidence level: <b>{evidenceLevel}</b>.</p>}{projectIdeas.data.recommendations.map((idea,index)=><div key={`${idea.title}-${index}`}><b>{idea.title}</b><p>{idea.description}</p><small>{idea.difficulty} · Skills: {idea.skills.join(', ')||'Explore a skill goal'} · {idea.rationale}</small></div>)}</section>}
   <div className="project-layout">
     <section className="panel project-feature"><div className="project-badge">INTERMEDIATE · STARTER TEMPLATE</div><h2>Job Application Tracker</h2><p>Build a full-stack dashboard that helps users organise applications and interview stages.</p><div className="tag-list">{['React','Node.js','MongoDB','REST APIs'].map(technology=><span key={technology}>{technology}</span>)}</div><h3>What you'll build</h3><ol><li>Design a responsive application dashboard</li><li>Create CRUD APIs for application records</li><li>Add status filtering and analytics</li><li>Write setup documentation and test the flow</li></ol><button className="btn primary" onClick={startProject} disabled={starting}>{starting?'Starting…':started?'Continue project':'Start project'} <ChevronRight size={16}/></button>{project&&<p>Saved project status: {project.status} · {project.progress}%</p>}{error&&<p role="alert" className="form-error">{error}</p>}</section>
     <aside className="panel mentor-panel"><h2><span className="copilot-dot" aria-hidden="true"><Sparkles size={15}/></span> Project mentor</h2><p>Ask for guidance based on your saved project history. The mentor does not inspect repository files.</p>{mentorResult&&<div className="mentor-chat" aria-live="polite"><b>Project guidance · {modeLabel(mentorResult.mode)}</b><p className="mentor-bubble">{mentorResult.data.reply}</p>{mentorResult.data.nextSteps.map((item,index)=><p key={index}>{index+1}. {item}</p>)}<small>{mentorResult.data.caveat}</small></div>}<label htmlFor="mentor-question">Question for the project mentor</label><textarea id="mentor-question" value={mentorQuestion} onChange={event=>setMentorQuestion(event.target.value)} maxLength={2000} placeholder="Ask a project question…"/><button className="btn secondary" onClick={askMentor} disabled={aiLoading||!mentorQuestion.trim()}>{aiLoading?'Thinking…':'Ask mentor'}</button><div className="repository-evidence"><label htmlFor="github-repository">Public GitHub repository URL</label><input id="github-repository" type="url" value={github} onChange={event=>setGithub(event.target.value)} placeholder="https://github.com/you/project"/><button className="btn secondary" onClick={verifyGitHub} disabled={evidenceLoading||!github.trim()}>{evidenceLoading?'Verifying…':'Verify repository evidence'}</button><button className="btn secondary" onClick={submitProjectEvidence} disabled={evidenceLoading||!started||!github.trim()}>{evidenceLoading?'Submitting…':'Submit project evidence'}</button>{evidenceStatus&&<p role="status">{evidenceStatus}</p>}</div></aside>
   </div>
 </Shell>
}

function Assessments(){
 const { values, refresh }=useStudentData()
 const history=values.assessments?.data || []
 const [skill,setSkill]=useState('JavaScript')
 const [status,setStatus]=useState('intro')
 const [questions,setQuestions]=useState([])
 const [answers,setAnswers]=useState({})
 const [result,setResult]=useState(null)
 const [error,setError]=useState('')
 const [loading,setLoading]=useState(false)
 const start=async()=>{
   setLoading(true);setError('')
   try{const data=await api(`/assessments/${encodeURIComponent(skill)}/start`,{method:'POST'});setQuestions(data.questions);setAnswers({});setStatus('test')}
   catch(cause){setError(cause.message)}
   finally{setLoading(false)}
 }
 const submit=async()=>{
   setLoading(true);setError('')
   try{
     const data=await api(`/assessments/${encodeURIComponent(skill)}/submit`,{method:'POST',body:JSON.stringify({answers:questions.map(question=>({questionId:question.id,answerIndex:answers[question.id]}))})})
     setResult(data);setStatus('result')
     await refresh(['assessments','twin','readiness'])
   }catch(cause){setError(cause.message)}
   finally{setLoading(false)}
 }
 return <Shell title="Skill Assessment">
   <div className="page-heading"><div><p className="overline">VALIDATE YOUR SKILLS</p><h1>Skill assessments</h1><p>Complete a scored assessment to add verified evidence. {history.length} saved attempts.</p></div></div>
   {status==='intro'?<section className="assessment-card panel"><div className="assessment-icon" aria-hidden="true"><ClipboardCheck size={30}/></div><h2>{skill} fundamentals</h2><label>Assessment skill<select value={skill} onChange={event=>setSkill(event.target.value)}><option>JavaScript</option><option>React</option><option>SQL</option><option>Python</option></select></label><p>5 questions · scored securely on the server</p>{values.assessments?.loading?<p role="status">Loading saved attempts…</p>:history.slice(0,3).map((attempt,index)=><p key={`${attempt.submittedAt}-${index}`}>Previous attempt: {attempt.skill} · {attempt.score}% · {new Date(attempt.submittedAt).toLocaleDateString()}</p>)}<button className="btn primary" disabled={loading} onClick={start}>{loading?'Loading…':'Begin assessment'}</button>{error&&<p role="alert" className="form-error">{error}</p>}</section>:status==='test'?<section className="assessment-card panel">
     <div className="quiz-progress"><span>{Object.keys(answers).length} of {questions.length} answered</span><div role="progressbar" aria-label="Assessment completion" aria-valuemin="0" aria-valuemax={questions.length} aria-valuenow={Object.keys(answers).length}><i style={{width:`${Object.keys(answers).length/questions.length*100}%`}}/></div></div>
     {questions.map((question,index)=><div className="question-block" key={question.id}><h2 id={`assessment-question-${question.id}`}>{index+1}. {question.prompt}</h2><div className="quiz-options" role="group" aria-labelledby={`assessment-question-${question.id}`}>{question.options.map((option,optionIndex)=><button type="button" aria-pressed={answers[question.id]===optionIndex} className={answers[question.id]===optionIndex?'selected':''} onClick={()=>setAnswers(current=>({...current,[question.id]:optionIndex}))} key={option}><span aria-hidden="true">{String.fromCharCode(65+optionIndex)}</span>{option}</button>)}</div></div>)}
     <button className="btn primary" disabled={loading||Object.keys(answers).length!==questions.length} onClick={submit}>{loading?'Submitting…':'Submit assessment'}</button>{error&&<p role="alert" className="form-error">{error}</p>}
   </section>:<section className="assessment-card panel result-card"><div className="success-ring" aria-hidden="true"><Check size={30}/></div><p className="overline">ASSESSMENT COMPLETE</p><h2>{result?.score}%</h2><p>{result?.score>=70?'Assessment passed; this result is now recorded as verified evidence.':'Review the explanations and try again to improve your result.'}</p>{result?.explanations?.map((explanation,index)=><p key={index}><b>Q{index+1}:</b> {explanation}</p>)}<button className="btn primary" onClick={()=>setStatus('intro')}>Return to assessments</button></section>}
 </Shell>
}

function Interviews(){
 const { values, refresh }=useStudentData()
 const [session,setSession]=useState(null)
 const [answer,setAnswer]=useState('')
 const [feedback,setFeedback]=useState(null)
 const [busy,setBusy]=useState(false)
 const history=values.interviews?.data || []
 const [type,setType]=useState('Technical interview')
 const [career,setCareer]=useState('Software Developer')
 const [difficulty,setDifficulty]=useState('Intermediate')
 const [error,setError]=useState('')
 const start=async()=>{
   setError('');setBusy(true)
   try{const data=await api('/interviews',{method:'POST',body:JSON.stringify({career,type,difficulty})});setSession(data);setFeedback(null);setAnswer('');await refresh(['interviews','readiness'])}
   catch(cause){setError(cause.message)}
   finally{setBusy(false)}
 }
 const submit=async()=>{
   if(!session)return
   setBusy(true)
   try{setFeedback(await api(`/interviews/${session.id}/submit`,{method:'POST',body:JSON.stringify({answer})}));await refresh(['interviews','readiness'])}
   catch(cause){setError(cause.message)}
   finally{setBusy(false)}
 }
 const modeLabel=mode=>mode==='ai'?'Gemini':mode==='demo-fallback'?'Demo fallback':'Demo'
 return <Shell title="Mock Interviews">
   <div className="page-heading"><div><p className="overline">PRACTICE WITH CONTEXT</p><h1>Mock interview</h1><p>Build confidence for technical, behavioural and placement interviews.</p></div></div>
   <div className="interview-layout">
     <section className="panel interview-start"><h2>Interview setup</h2><div className="setup-grid"><label>Target career<select value={career} onChange={event=>setCareer(event.target.value)}><option>Software Developer</option><option>Data Analyst</option></select></label><label>Interview type<select value={type} onChange={event=>setType(event.target.value)}><option>Technical interview</option><option>HR interview</option><option>Behavioral interview</option></select></label><label>Difficulty<select value={difficulty} onChange={event=>setDifficulty(event.target.value)}><option>Intermediate</option><option>Beginner</option><option>Advanced</option></select></label></div><button className="btn primary" onClick={start} disabled={busy}>{busy?'Preparing…':'Start interview'} <ChevronRight size={16}/></button>{error&&<p role="alert" className="form-error">{error}</p>}{history.length>0&&<div className="interview-history"><h3>Recent sessions</h3>{history.map(item=><p key={item.id}>{item.type} · {item.status} · {modeLabel(item.ai_mode||item.aiMode)}</p>)}</div>}</section>
     {session&&<section className="panel interview-chat"><div className="interviewer"><span>{modeLabel(session.mode||session.aiMode)}</span><p>{session.question}</p></div>{session.focus&&<small>Practice focus: {session.focus}</small>}{feedback?<div className="interview-feedback" role="status"><h3>Practice feedback · {modeLabel(feedback.mode)}</h3><p><b>Clarity:</b> {feedback.clarity}</p><p><b>Strengths:</b> {feedback.strengths}</p><p><b>Next improvement:</b> {feedback.missing}</p><p><b>Communication:</b> {feedback.communication}</p><small>{feedback.advisory}</small></div>:<><label htmlFor="interview-answer">Your answer</label><textarea id="interview-answer" value={answer} onChange={event=>setAnswer(event.target.value)} placeholder="Write your answer..." maxLength={5000}/><button className="btn primary" onClick={submit} disabled={busy||!answer.trim()}>{busy?'Reviewing…':'Submit answer'}</button></>}</section>}
   </div>
 </Shell>
}

function HireReady(){
 const { values }=useStudentData()
 const readiness=values.readiness?.data
 const profile=values.profile?.data
 const [hireAnalysis,setHireAnalysis]=useState(null)
 const [skillGapReport,setSkillGapReport]=useState(null)
 const [analysisError,setAnalysisError]=useState('')
 const [analysing,setAnalysing]=useState(false)
 const effectiveHireAnalysis=hireAnalysis||(readiness?.aiAnalysis?{...readiness.aiAnalysis,data:readiness.aiAnalysis.report}:null)
 const effectiveSkillGapReport=skillGapReport||(readiness?.skillGapAnalysis?{...readiness.skillGapAnalysis,data:readiness.skillGapAnalysis.report}:null)
 const categories=[
   ['Technical skills','technical'],
   ['Projects','projects'],
   ['Communication','communication'],
   ['Career preparation','careerPreparation'],
   ['Roadmap completion','roadmap'],
   ['Target alignment','targetAlignment']
 ].map(([label,key])=>({label,score:readiness?.categories?.[key],available:readiness?.categories?.[key]!==null&&readiness?.categories?.[key]!==undefined}))
 const downloadReport=()=>{
   const blob=new Blob([JSON.stringify({targetCareer:profile?.targetCareer || null,readiness,disclaimer:'Measured preparation indicators only; not an employment prediction.'},null,2)],{type:'application/json'})
   const url=URL.createObjectURL(blob)
   const link=document.createElement('a');link.href=url;link.download='nexora-readiness-report.json';link.click();URL.revokeObjectURL(url)
 }
 const analyse=async type=>{
   setAnalysing(true);setAnalysisError('')
   try{const result=await api(type==='gaps'?'/skill-gaps/analyse':'/readiness/analyse',{method:'POST'});if(type==='gaps')setSkillGapReport(result);else setHireAnalysis(result)}
   catch(error){setAnalysisError(error.message)}
   finally{setAnalysing(false)}
 }
 return <Shell title="HireReady AI"><div className="page-heading"><div><p className="overline">EXPLAINABLE READINESS</p><h1>HireReady AI</h1><p>{profile?.targetCareer || 'Choose a target career'} · Based on saved preparation activity</p>{analysisError&&<p role="alert">{analysisError}</p>}</div><div><button className="btn secondary" onClick={()=>analyse('readiness')} disabled={analysing}>{analysing?'Analysing…':'AI readiness analysis'}</button> <button className="btn secondary" onClick={()=>analyse('gaps')} disabled={analysing}>Analyse skill gaps</button> <button className="btn secondary" onClick={downloadReport} disabled={!readiness}>Download report</button></div></div>{values.readiness?.loading&&!readiness?<p>Loading your readiness data…</p>:<div className="hire-grid"><section className="panel readiness-score"><div className="big-ring"><span>{readiness?.score?.value ?? '—'}</span><small>{readiness?.score?.value==null?'not scored':'out of 100'}</small></div><h2>{readiness?.insufficientEvidence?'Build more evidence':'Measured preparation summary'}</h2><p>{readiness?.insufficientEvidence?'A readiness score is withheld until at least three categories and three saved evidence/activity items are available.':'Score is the average of available measured categories, not an employment prediction.'}</p>{readiness?.counts&&<p>{readiness.counts.evidence} saved evidence/activity items · assessment average {readiness.score.assessmentAverage ?? '—'}</p>}</section><section className="panel readiness-categories"><h2>Readiness breakdown</h2>{categories.map(category=><div className="readiness-row" key={category.label}><div><b>{category.label}</b><span>{category.available?'Measured from saved activity':'No data yet'}</span></div><div className="readiness-bar"><i style={{width:`${category.score || 0}%`}}/></div><strong>{category.available?`${category.score}%`:'—'}</strong></div>)}</section></div>}<AiAnalysisPanel title="HireReady analysis" result={effectiveHireAnalysis} items={[['Preparation strengths',effectiveHireAnalysis?.data?.strengths||[]],['Areas to work on',effectiveHireAnalysis?.data?.gaps||[]],['Suggested next steps',effectiveHireAnalysis?.data?.nextSteps||[]]]}/><AiAnalysisPanel title="Skill gap analysis" result={effectiveSkillGapReport} items={[['Skills to build',effectiveSkillGapReport?.data?.gaps||[]]]}/></Shell>
}

function Portfolio(){
 const { values, refresh, update }=useStudentData()
 const portfolio=values.portfolio?.data || {public:false,projects:[],introduction:''}
 const [error,setError]=useState('')
 const [addingProject,setAddingProject]=useState(false)
 const [projectTitle,setProjectTitle]=useState('')
 const [saving,setSaving]=useState(false)
 const updatePortfolio=async updates=>{
   setSaving(true)
   try{const saved=await api('/portfolio',{method:'PUT',body:JSON.stringify({...portfolio,...updates})});update('portfolio',saved);await refresh(['readiness']);setError('');return saved}
   catch(cause){setError(cause.message);return null}
   finally{setSaving(false)}
 }
 const addProject=async event=>{
   event.preventDefault()
   const title=projectTitle.trim()
   if(!title)return
   const saved=await updatePortfolio({projects:[...(portfolio.projects||[]),{title,description:'Student portfolio project'}]})
   if(saved){setProjectTitle('');setAddingProject(false)}
 }
 return <Shell title="Portfolio">
   <div className="page-heading"><div><p className="overline">YOUR PUBLIC STORY</p><h1>Portfolio</h1><p>Organise projects and achievements for your next opportunity.</p>{error&&<p role="alert" className="form-error">{error}</p>}</div><label className="switch-label"><span>Public portfolio</span><button type="button" className={`switch ${portfolio.public?'on':''}`} onClick={()=>updatePortfolio({public:!portfolio.public})} aria-label="Public portfolio visibility" aria-pressed={Boolean(portfolio.public)} disabled={saving}><i/></button></label></div>
   <div className="portfolio-layout">
     <section className="panel portfolio-profile"><div className="portfolio-avatar" aria-hidden="true">{(values.profile?.data?.name || 'Student').slice(0,2).toUpperCase()}</div><h2>{values.profile?.data?.name || 'Student profile'}</h2><label htmlFor="portfolio-introduction">Portfolio introduction</label><textarea id="portfolio-introduction" value={portfolio.introduction||''} onChange={event=>update('portfolio',{...portfolio,introduction:event.target.value})} placeholder="Write a short introduction..."/><button className="btn secondary" disabled={saving} onClick={()=>updatePortfolio({introduction:portfolio.introduction})}>{saving?'Saving…':'Save introduction'}</button><div className="tag-list"><span>Skills update from your CareerTwin</span></div></section>
     <section className="panel portfolio-projects"><div className="panel-head"><h2>Featured projects</h2><button type="button" className="btn secondary" onClick={()=>setAddingProject(true)} disabled={addingProject}>+ Add project</button></div>
       {addingProject&&<form className="portfolio-add-form" onSubmit={addProject}><label htmlFor="portfolio-project-title">Project title</label><input id="portfolio-project-title" value={projectTitle} onChange={event=>setProjectTitle(event.target.value)} maxLength={120} required/><button className="btn primary" type="submit" disabled={saving||!projectTitle.trim()}>{saving?'Saving…':'Save project'}</button><button className="btn secondary" type="button" onClick={()=>{setAddingProject(false);setProjectTitle('')}}>Cancel</button></form>}
       {values.portfolio?.loading?<p role="status">Loading portfolio…</p>:portfolio.projects?.length?portfolio.projects.map((project,index)=><div className="portfolio-project" key={project.id||project.title}><span className={`project-thumb t${index%3}`} aria-hidden="true"><Rocket size={20}/></span><div><h3>{project.title}</h3><p>{Array.isArray(project.technologies)?project.technologies.join(' · '):project.description||'Portfolio project'}</p></div></div>):<p>No portfolio projects yet. Add one to show your work.</p>}
     </section>
   </div>
 </Shell>
}

function Copilot(){
 const { values }=useStudentData()
 const [messages,setMessages]=useState([{role:'ai',text:'Hi — what would you like to work on in your career plan?'}])
 const [input,setInput]=useState('')
 const [mode,setMode]=useState(null)
 const [sending,setSending]=useState(false)
 const [error,setError]=useState('')
 const profile=values.profile?.data
 const readiness=values.readiness?.data
 const roadmap=values.roadmap?.data || []
 const send=async()=>{if(!input.trim()||sending)return;const question=input.trim();setMessages(m=>[...m,{role:'me',text:question}]);setInput('');setSending(true);setError('');try{const data=await api('/copilot',{method:'POST',body:JSON.stringify({message:question})});setMode(data.mode || 'demo');setMessages(m=>[...m,{role:'ai',text:data.reply}])}catch(cause){setError(cause.message);setMessages(m=>[...m,{role:'ai',text:'I could not complete that request. Please try again.'}])}finally{setSending(false)}}
 const modeLabel=mode==='ai'?'Gemini':mode==='demo-fallback'?'Demo fallback':mode==='demo'?'Demo':'Not checked'
 return <Shell title="AI Career Copilot"><div className="copilot-layout"><section className="panel chat-panel"><div className="chat-head"><div><span className="copilot-dot" aria-hidden="true"><Sparkles size={15}/></span><div><h2>Career Copilot</h2><small>Response mode: {modeLabel}</small></div></div></div>{error&&<p role="alert" className="form-error">{error}</p>}<div className="chat-messages" role="log" aria-label="Career Copilot conversation" aria-live="polite" aria-relevant="additions text" tabIndex="0">{messages.map((message,index)=><div className={message.role==='me'?'chat-message me':'chat-message ai'} key={index}><b>{message.role==='me'?'You':'Copilot'}:</b> {message.text}</div>)}</div><div className="chat-input"><label className="sr-only" htmlFor="copilot-message">Message Career Copilot</label><input id="copilot-message" value={input} onChange={event=>setInput(event.target.value)} onKeyDown={event=>event.key==='Enter'&&send()} placeholder="Ask about your career plan..."/><button type="button" aria-label="Send message" onClick={send} disabled={sending||!input.trim()}>{sending?'…':<ChevronRight size={18}/>}</button></div></section><aside className="panel context-panel"><h2>Saved context</h2>{values.profile?.loading||values.readiness?.loading||values.roadmap?.loading?<p role="status">Loading saved context…</p>:[`Target: ${profile?.targetCareer || 'Not selected'}`,`Profile: ${profile?.name || 'Not completed'}`,`Roadmap: ${roadmap.filter(task=>task.status==='completed').length} of ${roadmap.length} tasks complete`,`Readiness: ${readiness?.score?.value ?? 'Not enough evidence'}`].map(item=><p key={item}><Check size={14}/>{item}</p>)}</aside></div></Shell>
}

function Auth(){
 const navigate=useNavigate()
 const [mode,setMode]=useState('login')
 const [error,setError]=useState('')
 const [demoResetToken,setDemoResetToken]=useState('')
 const [submitting,setSubmitting]=useState(false)
 const submit=async event=>{
   event.preventDefault()
   setError('')
   setSubmitting(true)
   const form=new FormData(event.currentTarget)
   const email=form.get('email')
   const password=form.get('password')
   try{
     if(mode==='reset-request'){
       const result=await api('/auth/password-reset/request',{method:'POST',body:JSON.stringify({email})})
       setDemoResetToken(result.demoResetToken||'')
       setError(result.demoResetToken?'Demo reset token created. Enter a new password below.':result.message)
       if(result.demoResetToken)setMode('reset-confirm')
       return
     }
     if(mode==='reset-confirm'){
       await api('/auth/password-reset/confirm',{method:'POST',body:JSON.stringify({token:demoResetToken,password})})
       setDemoResetToken('')
       setError('Password reset successfully. Sign in with the new password.')
       setMode('login')
       return
     }
     const result=mode==='login'
       ?await login({email,password})
       :await register({name:form.get('name'),email,username:form.get('username')||email?.split('@')[0],password,
         college:form.get('college'),degree:form.get('degree'),graduationYear:form.get('year')})
     localStorage.removeItem('nexora-token')
     sessionStorage.removeItem('nexora-token')
     const storage=form.get('remember')==='on'?localStorage:sessionStorage
     storage.setItem('nexora-token',result.token)
     navigate('/app')
   }catch(cause){
     setError(cause.message)
   }finally{
     setSubmitting(false)
   }
 }
 return <div className="auth-page">
   <div className="auth-brand"><Logo/><p>Discover Your Potential.<br/>Build Your Future.</p></div>
   <div className="auth-card">
     <div className="auth-tabs" aria-label="Account options"><button type="button" aria-pressed={mode==='login'} className={mode==='login'?'active':''} onClick={()=>{setMode('login');setError('')}}>Sign in</button><button type="button" aria-pressed={mode==='register'} className={mode==='register'?'active':''} onClick={()=>{setMode('register');setError('')}}>Create account</button></div>
     <h1>{mode==='login'?'Welcome back':mode==='register'?'Create your account':'Reset password'}</h1>
     <p>{mode==='login'?'Continue building your career journey.':mode==='register'?'Use your email and create a Nexora password.':'Request a reset token, then choose a new password.'}</p>
     <form onSubmit={submit} aria-busy={submitting}>
       {mode==='register'&&<label>Full name<input name="name" autoComplete="name" required placeholder="Arjun Sharma"/></label>}
       <label>{mode==='login'?'Email or username':'Email'}<input name="email" type={mode==='login'?'text':'email'} autoComplete={mode==='login'?'username':'email'} required placeholder="you@example.com"/></label>
       {mode==='register'&&<><label>Username <small>(optional; defaults to your email prefix)</small><input name="username" autoComplete="username" placeholder="arjun"/></label><label>College or university<input name="college" required placeholder="Your university"/></label><div className="form-row"><label>Degree<input name="degree" required placeholder="B.Tech"/></label><label>Graduation year<input name="year" required type="number" min="1900" max="2100" inputMode="numeric" placeholder="2027"/></label></div></>}
       {mode!=='reset-request'&&<label>Password<input name="password" autoComplete={mode==='login'?'current-password':'new-password'} required minLength={8} type="password" placeholder="At least 8 characters"/></label>}
       {mode==='login'&&<div className="form-options"><label><input name="remember" type="checkbox"/> Remember me</label><button type="button" onClick={()=>{setMode('reset-request');setError('')}}>Forgot password?</button></div>}
       <button className="btn primary full" type="submit" disabled={submitting}>{submitting?'Please wait…':mode==='login'?'Sign in':mode==='register'?'Create my account':'Continue'} <ChevronRight size={16}/></button>
       {error&&<p role={error.includes('successfully')||error.startsWith('Demo reset token')?'status':'alert'} className={error.includes('successfully')||error.startsWith('Demo reset token')?'':'form-error'}>{error}</p>}
     </form>
     {mode==='login'&&<p className="auth-demo-note">Demo access is separate. To make your own persistent account, choose “Create account”.</p>}
   </div>
 </div>
}

function AdminPage(){
 const [data,setData]=useState(null)
 const [error,setError]=useState('')
 useEffect(()=>{api('/admin/dashboard').then(setData).catch(cause=>setError(cause.message))},[])
 return <Shell title="Administration"><div className="page-heading"><div><p className="overline">PROTECTED ADMIN</p><h1>Platform administration</h1></div></div>{error?<section className="panel" role="alert" style={{padding:'24px',color:'#ffaaa7'}}>{error}</section>:data?<div className="metrics-grid">{Object.entries(data).map(([key,value])=><article className="metric-card" key={key}><div><span>{key}</span><Settings size={16}/></div><strong>{String(value)}</strong></article>)}</div>:<p role="status">Loading administration data…</p>}</Shell>
}

function SettingsPage(){
 const { values, refresh, update }=useStudentData()
 const [draftProfile,setDraftProfile]=useState(null)
 const [message,setMessage]=useState('')
 const [saving,setSaving]=useState(false)
 const remoteProfile=values.profile?.data
 const profile=draftProfile||remoteProfile||{name:'',college:'',degree:'',graduationYear:'',targetCareer:'',studyHoursPerWeek:'',learningDurationWeeks:''}
 const changeProfile=updates=>setDraftProfile(current=>({...profile,...current,...updates}))
 const save=async()=>{
   setSaving(true)
   setMessage('')
   try{const saved=await api('/profile',{method:'PUT',body:JSON.stringify(profile)});setDraftProfile(saved);update('profile',saved);await refresh(['readiness','twin']);setMessage('Profile settings saved.')}
   catch(error){setMessage(error.message)}
   finally{setSaving(false)}
 }
 return <Shell title="Settings"><div className="page-heading"><div><p className="overline">ACCOUNT</p><h1>Settings</h1></div></div><section className="panel settings-panel"><h2>Profile settings</h2><label>Display name<input value={profile.name||''} onChange={event=>changeProfile({name:event.target.value})}/></label><label>College<input value={profile.college||''} onChange={event=>changeProfile({college:event.target.value})}/></label><label>Degree<input value={profile.degree||''} onChange={event=>changeProfile({degree:event.target.value})}/></label><label>Graduation year<input inputMode="numeric" value={profile.graduationYear||''} onChange={event=>changeProfile({graduationYear:event.target.value})}/></label><label>Target career<select value={profile.targetCareer||''} onChange={event=>changeProfile({targetCareer:event.target.value})}><option value="">Choose a target career</option><option>Software Developer</option><option>Data Analyst</option><option>AI/ML Engineer</option><option>Product Manager</option></select></label><label>Available study hours per week<input type="number" min="1" max="80" value={profile.studyHoursPerWeek||''} onChange={event=>changeProfile({studyHoursPerWeek:event.target.value})}/></label><label>Target learning duration in weeks<input type="number" min="1" max="520" value={profile.learningDurationWeeks||''} onChange={event=>changeProfile({learningDurationWeeks:event.target.value})}/></label><button type="button" className="btn primary" onClick={save} disabled={saving}>{saving?'Saving…':'Save changes'}</button>{message&&<p role={message.includes('saved')?'status':'alert'} className={message.includes('saved')?'':'form-error'} style={{marginTop:10}}>{message}</p>}</section></Shell>
}

export default function App(){
 const navigate=useNavigate()
 return <Routes>
   <Route path="/" element={<Landing onEnter={()=>navigate('/auth')}/>}/>
   <Route path="/auth" element={<Auth/>}/>
   <Route element={<RequireAuth/>}>
     <Route path="/app" element={<Dashboard/>}/>
     <Route path="/career-dna" element={<CareerDNA/>}/>
     <Route path="/careers" element={<CareerDiscovery/>}/>
     <Route path="/twin" element={<CareerTwin/>}/>
     <Route path="/roadmap" element={<Roadmap/>}/>
     <Route path="/resume" element={<Resume/>}/>
     <Route path="/projects" element={<Projects/>}/>
     <Route path="/assessments" element={<Assessments/>}/>
     <Route path="/interviews" element={<Interviews/>}/>
     <Route path="/hire-ready" element={<HireReady/>}/>
     <Route path="/portfolio" element={<Portfolio/>}/>
     <Route path="/copilot" element={<Copilot/>}/>
     <Route path="/settings" element={<SettingsPage/>}/>
     <Route path="/admin" element={<AdminPage/>}/>
   </Route>
   <Route path="*" element={<Navigate to="/" replace/>}/>
 </Routes>
}

function RequireAuth(){
 const navigate=useNavigate()
 useEffect(()=>{
   const onExpired=()=>navigate('/auth',{replace:true})
   window.addEventListener('nexora:auth-expired',onExpired)
   return()=>window.removeEventListener('nexora:auth-expired',onExpired)
 },[navigate])
 return localStorage.getItem('nexora-token')||sessionStorage.getItem('nexora-token')
   ?<StudentDataProvider><Outlet/></StudentDataProvider>
   :<Navigate to="/auth" replace/>
}
