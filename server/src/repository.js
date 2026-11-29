const crypto = require('crypto')

const id = prefix => `${prefix}-${crypto.randomUUID()}`
const now = () => new Date().toISOString()

module.exports = (database, parseJson) => {
  const health = {
    check() {
      database.prepare('SELECT 1').get()
      return true
    }
  }

  const profile = {
    get(userId) {
      const row = database.prepare('SELECT * FROM student_profiles WHERE user_id = ?').get(userId)
      if (!row) return null
      return {
        ...parseJson(row.profile_json, {}),
        name: row.name,
        college: row.college,
        degree: row.degree,
        graduationYear: row.graduation_year,
        targetCareer: row.target_career || '',
        completion: row.completion
      }
    },
    update(userId, updates) {
      const current = this.get(userId) || {}
      const merged = { ...current, ...updates }
      database.prepare(`
        INSERT INTO student_profiles (user_id,name,college,degree,graduation_year,target_career,completion,profile_json,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?)
        ON CONFLICT(user_id) DO UPDATE SET name=excluded.name,college=excluded.college,degree=excluded.degree,
          graduation_year=excluded.graduation_year,target_career=excluded.target_career,
          completion=excluded.completion,profile_json=excluded.profile_json,updated_at=excluded.updated_at
      `).run(userId, merged.name || '', merged.college || '', merged.degree || '',
        merged.graduationYear || '', merged.targetCareer || null, Number(merged.completion || 35),
        JSON.stringify(merged), now())
      return this.get(userId)
    }
  }

  const roadmap = {
    ensureRoadmap(userId) {
      const roadmapId = `roadmap-${userId}`
      database.prepare(`INSERT OR IGNORE INTO roadmaps (id,user_id,title,status,updated_at)
        VALUES (?,?,?,?,?)`).run(roadmapId, userId, 'Personal Career Roadmap', 'active', now())
      return roadmapId
    },
    listTasks(userId) {
      return database.prepare(`
        SELECT id,name,category,status,priority,duration_minutes AS duration,week_number AS week
        FROM roadmap_tasks WHERE user_id=? ORDER BY COALESCE(week_number, 521),created_at
      `).all(userId)
    },
    updateTask(userId, taskId, updates) {
      const task = database.prepare('SELECT * FROM roadmap_tasks WHERE id=? AND user_id=?').get(taskId, userId)
      if (!task) return null
      const status = updates.status || task.status
      const name = updates.name || task.name
      database.prepare(`
        UPDATE roadmap_tasks SET name=?,status=?,completed_at=?,updated_at=? WHERE id=? AND user_id=?
      `).run(name, status, status === 'completed' ? now() : null, now(), taskId, userId)
      return database.prepare(`
        SELECT id,name,category,status,priority,duration_minutes AS duration,week_number AS week
        FROM roadmap_tasks WHERE id=? AND user_id=?
      `).get(taskId, userId)
    },
    addTask(userId, values) {
      const roadmapId = this.ensureRoadmap(userId)
      const task = {
        id: `task-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        roadmap_id: roadmapId,
        user_id: userId,
        name: values.name,
        category: values.category || 'Personal',
        status: 'in_progress',
        priority: 'medium',
        duration_minutes: 45,
        prerequisites_json: '[]',
        completed_at: null,
        updated_at: now()
      }
      database.prepare(`
        INSERT INTO roadmap_tasks
        (id,roadmap_id,user_id,name,category,status,priority,duration_minutes,prerequisites_json,completed_at,updated_at)
        VALUES (@id,@roadmap_id,@user_id,@name,@category,@status,@priority,@duration_minutes,@prerequisites_json,@completed_at,@updated_at)
      `).run(task)
      return this.updateTask(userId, task.id, {}) || task
    },
    addGeneratedTasks(userId, tasks) {
      const roadmapId = this.ensureRoadmap(userId)
      const insert = database.prepare(`
        INSERT INTO roadmap_tasks
        (id,roadmap_id,user_id,name,category,status,priority,duration_minutes,week_number,prerequisites_json,completed_at,updated_at)
        VALUES (?,?,?,?,?,'in_progress',?,?,?, '[]',NULL,?)
      `)
      const transaction = database.transaction(() => tasks.map(task => {
        const taskId = id('task')
        insert.run(taskId,roadmapId,userId,task.name,task.category,task.priority,task.duration,task.week,now())
        return database.prepare(`
          SELECT id,name,category,status,priority,duration_minutes AS duration,week_number AS week
          FROM roadmap_tasks WHERE id=? AND user_id=?
        `).get(taskId,userId)
      }))
      return transaction()
    }
  }

  const evidence = {
    list(userId) {
      return database.prepare(`
        SELECT skill,level,source,metadata_json,event_date AS date
        FROM career_evidence WHERE user_id=? ORDER BY event_date DESC
      `).all(userId).map(row => ({
        skill: row.skill, level: row.level, source: row.source,
        date: row.date, metadata: parseJson(row.metadata_json, {})
      }))
    },
    add(userId, event) {
      database.prepare(`
        INSERT INTO career_evidence (id,user_id,skill,level,source,metadata_json,event_date)
        VALUES (?,?,?,?,?,?,?)
      `).run(id('evidence'), userId, event.skill, event.level, event.source,
        JSON.stringify(event.metadata || {}), event.date || now())
    },
    ensureDemo(userId) {
      if (this.list(userId).length) return
      this.add(userId, { skill:'JavaScript',level:'VERIFIED',source:'Assessment',date:now() })
      this.add(userId, { skill:'React',level:'SUPPORTED',source:'Project evidence',date:now() })
      this.add(userId, { skill:'SQL',level:'CLAIMED',source:'Profile',date:now() })
    }
  }

  const portfolio = {
    ensure(userId) {
      database.prepare(`
        INSERT OR IGNORE INTO portfolios (user_id,public,introduction,career_goals,portfolio_json,updated_at)
        VALUES (?,'0','','','{}',?)
      `).run(userId, now())
    },
    get(userId) {
      this.ensure(userId)
      const row = database.prepare('SELECT * FROM portfolios WHERE user_id=?').get(userId)
      const stored = parseJson(row.portfolio_json, {})
      const projects = database.prepare(`
        SELECT id,title,description,item_json FROM portfolio_items
        WHERE user_id=? AND item_type='project' ORDER BY created_at
      `).all(userId).map(item => ({
        id: item.id,
        title: item.title,
        description: item.description,
        ...parseJson(item.item_json, {})
      }))
      return {
        ...stored,
        public: Boolean(row.public),
        introduction: row.introduction,
        careerGoals: row.career_goals,
        projects
      }
    },
    update(userId, updates) {
      const current = this.get(userId)
      const merged = { ...current, ...updates }
      database.prepare(`
        UPDATE portfolios SET public=?,introduction=?,career_goals=?,portfolio_json=?,updated_at=? WHERE user_id=?
      `).run(merged.public ? 1 : 0, merged.introduction || '', merged.careerGoals || '',
        JSON.stringify(merged), now(), userId)
      if (Array.isArray(updates.projects)) {
        const existingIds = new Set(database.prepare(`
          SELECT id FROM portfolio_items WHERE user_id=? AND item_type='project'
        `).all(userId).map(row => row.id))
        const incomingIds = new Set(updates.projects.filter(item => item.id).map(item => item.id))
        for (const oldId of existingIds) {
          if (!incomingIds.has(oldId)) {
            database.prepare('DELETE FROM portfolio_items WHERE id=? AND user_id=?').run(oldId, userId)
          }
        }
        for (const project of updates.projects) {
          const projectId = project.id && existingIds.has(project.id) ? project.id : id('portfolio-project')
          database.prepare(`
            INSERT INTO portfolio_items (id,user_id,item_type,title,description,item_json,updated_at)
            VALUES (?,?,?,?,?,?,?)
            ON CONFLICT(id) DO UPDATE SET title=excluded.title,description=excluded.description,
              item_json=excluded.item_json,updated_at=excluded.updated_at
          `).run(projectId, userId, 'project', project.title || 'Portfolio project',
            project.description || '', JSON.stringify(project), now())
        }
      }
      return this.get(userId)
    }
  }

  const notifications = {
    ensureDefaults(userId) {
      const count = database.prepare('SELECT COUNT(*) AS count FROM notifications WHERE user_id=?').get(userId).count
      if (count) return
      for (const item of [
        { id:'n1',type:'roadmap',title:'Complete SQL joins practice' },
        { id:'n2',type:'twin',title:'CareerTwin refresh is available' }
      ]) {
        database.prepare(`
          INSERT OR IGNORE INTO notifications (id,user_id,type,title,read,created_at)
          VALUES (?,?,?,?,0,?)
        `).run(`${userId}-${item.id}`, userId, item.type, item.title, now())
      }
    },
    list(userId) {
      this.ensureDefaults(userId)
      return database.prepare(`
        SELECT id,type,title,read,created_at FROM notifications WHERE user_id=? ORDER BY created_at DESC
      `).all(userId).map(row => ({
        id: row.id.startsWith(`${userId}-`) ? row.id.slice(userId.length + 1) : row.id,
        type: row.type,
        title: row.title,
        read: Boolean(row.read),
        created_at: row.created_at
      }))
    },
    markRead(userId, notificationId) {
      const storedId = `${userId}-${notificationId}`
      database.prepare('UPDATE notifications SET read=1 WHERE (id=? OR id=? ) AND user_id=?')
        .run(storedId, notificationId, userId)
      const row = database.prepare('SELECT id,type,title,read FROM notifications WHERE (id=? OR id=?) AND user_id=?')
        .get(storedId, notificationId, userId)
      if (!row) return null
      return {
        id: notificationId,
        type: row.type,
        title: row.title,
        read: Boolean(row.read)
      }
    }
  }

  const projects = {
    list(userId) {
      const rows = database.prepare('SELECT * FROM projects WHERE user_id=? ORDER BY created_at').all(userId)
      if (!rows.length) return []
      return rows.map(row => ({
        id: row.project_key, title: row.title, status: row.status, difficulty: row.difficulty,
        technologies: parseJson(row.technologies_json, []),
        evidence: [],
        progress: row.progress
      }))
    },
    start(userId, projectKey, title) {
      const projectId = id('project')
      database.prepare(`
        INSERT INTO projects (id,user_id,project_key,title,status,difficulty,technologies_json,progress,project_json,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(user_id,project_key) DO UPDATE SET title=excluded.title,
          status=CASE WHEN projects.status='submitted' THEN 'submitted' ELSE 'in_progress' END,
          progress=projects.progress,updated_at=excluded.updated_at
      `).run(projectId, userId, projectKey, title || 'Job Application Tracker', 'in_progress',
        'Intermediate', JSON.stringify(['React','Node.js','MongoDB']), 0, '{}', now())
      const row = database.prepare('SELECT * FROM projects WHERE user_id=? AND project_key=?').get(userId, projectKey)
      return { id: row.project_key, title: row.title, status: row.status, evidence: [], progress: row.progress }
    },
    submitEvidence(userId, projectKey, evidenceValue) {
      const row = database.prepare('SELECT * FROM projects WHERE user_id=? AND project_key=?').get(userId, projectKey)
      if (!row) throw new Error('Start the project before submitting evidence.')
      const submissionId = id('submission')
      database.prepare(`
        INSERT INTO project_submissions (id,project_id,user_id,submission_json,submitted_at)
        VALUES (?,?,?,?,?)
      `).run(submissionId, row.id, userId, JSON.stringify(evidenceValue), now())
      database.prepare('UPDATE projects SET status=?,progress=?,updated_at=? WHERE id=?')
        .run('submitted', 100, now(), row.id)
    }
  }

  const aiReports = {
    save(userId, reportType, providerMode, model, report) {
      const reportId = id('ai-report')
      const createdAt = now()
      database.prepare(`
        INSERT INTO ai_reports (id,user_id,report_type,provider_mode,model,report_json,created_at)
        VALUES (?,?,?,?,?,?,?)
      `).run(reportId,userId,reportType,providerMode,model || null,JSON.stringify(report),createdAt)
      return { id:reportId, type:reportType, mode:providerMode, model:model || null, report, createdAt }
    },
    latest(userId, reportType) {
      const row = database.prepare(`
        SELECT id,report_type,provider_mode,model,report_json,created_at
        FROM ai_reports WHERE user_id=? AND report_type=? ORDER BY created_at DESC LIMIT 1
      `).get(userId,reportType)
      if (!row) return null
      return {
        id:row.id, type:row.report_type, mode:row.provider_mode, model:row.model,
        report:parseJson(row.report_json,{}), createdAt:row.created_at
      }
    }
  }

  const skillGapReports = {
    save(userId, report) {
      const profile = database.prepare(
        'SELECT target_career FROM student_profiles WHERE user_id=?'
      ).get(userId)
      const career = profile?.target_career
        ? database.prepare('SELECT id FROM careers WHERE title=?').get(profile.target_career)
        : null
      database.prepare(`
        INSERT INTO skill_gap_reports (id,user_id,career_id,report_json,created_at)
        VALUES (?,?,?,?,?)
      `).run(id('skill-gap'),userId,career?.id || null,JSON.stringify(report),now())
    }
  }

  const assessments = {
    ensure() {
      const catalog = [
        ['assessment-javascript','JavaScript',[
          { id:'q1',prompt:'What does Array.map() return?',options:['A new array','The original array','A boolean','A value'],answer:0,explanation:'map creates a new array containing the mapped values.'},
          { id:'q2',prompt:'Which method compares values without coercion?',options:['==','===','=','!=='],answer:1,explanation:'=== checks strict equality without coercion.'},
          { id:'q3',prompt:'What does [1,2,3].filter(value => value > 1) return?',options:['[2,3]','[1]','true','3'],answer:0,explanation:'filter returns a new array containing each value that passes the predicate.'},
          { id:'q4',prompt:'What does an async function return?',options:['A generator','A Promise','A callback','An event'],answer:1,explanation:'An async function always returns a Promise.'},
          { id:'q5',prompt:'Which operation creates a new array with 4 appended?',options:['items.push(4)','items.sort()','items.concat(4)','items.reverse()'],answer:2,explanation:'concat returns a new array and leaves the original unchanged.'}
        ]],
        ['assessment-react','React',[
          { id:'r1',prompt:'Which hook stores component state?',options:['useMemo','useState','useEffect','useRef'],answer:1,explanation:'useState creates state that a component can update and rerender.'},
          { id:'r2',prompt:'How should a list item be identified in React?',options:['Using an index alone','Using a stable key','Using an event','Using inline CSS'],answer:1,explanation:'A stable key helps React identify list items across renders.'},
          { id:'r3',prompt:'How does a parent normally pass data to a child component?',options:['Through props','Through the DOM','Through a CSS selector','Through a key'],answer:0,explanation:'Props pass values from a parent component to its child.'},
          { id:'r4',prompt:'What should an event handler use to update React state?',options:['The setter returned by useState','Direct mutation of the state variable','A DOM query','A component key'],answer:0,explanation:'Use the state setter so React can schedule a render with the new value.'},
          { id:'r5',prompt:'When does an effect with an empty dependency array normally run?',options:['After every render','Before the first render','After the initial render','Only on unmount'],answer:2,explanation:'An effect with no dependencies runs after the component first renders.'}
        ]],
        ['assessment-sql','SQL',[
          { id:'s1',prompt:'Which clause filters joined or grouped rows?',options:['WHERE','ORDER BY','SELECT','LIMIT'],answer:0,explanation:'WHERE filters rows before grouping and selection.'},
          { id:'s2',prompt:'Which JOIN keeps unmatched rows from the left table?',options:['INNER JOIN','LEFT JOIN','CROSS JOIN','RIGHT JOIN'],answer:1,explanation:'LEFT JOIN retains rows from the left table even when no right-table match exists.'},
          { id:'s3',prompt:'Which expression counts every row, including rows with NULL values?',options:['COUNT(*)','COUNT(column)','SUM(*)','DISTINCT(*)'],answer:0,explanation:'COUNT(*) counts rows without requiring a particular column to be non-NULL.'},
          { id:'s4',prompt:'Which clause filters groups after GROUP BY?',options:['WHERE','ORDER BY','HAVING','LIMIT'],answer:2,explanation:'HAVING filters grouped results after aggregation.'},
          { id:'s5',prompt:'What is the safest way to include user input in a SQL query?',options:['Concatenate it into the SQL string','Use a parameterized query','Escape only spaces','Put it in a comment'],answer:1,explanation:'Parameterized queries separate data from SQL syntax and help prevent injection.'}
        ]],
        ['assessment-python','Python',[
          { id:'p1',prompt:'Which structure stores unique values?',options:['List','Tuple','Set','Dictionary'],answer:2,explanation:'A set stores unique values.'},
          { id:'p2',prompt:'Which keyword handles an exception?',options:['except','throw','catch','raise'],answer:0,explanation:'except handles an exception raised inside a try block.'},
          { id:'p3',prompt:'Which is a valid list comprehension for squares of values in numbers?',options:['[x * x for x in numbers]','(x * x each numbers)','numbers.map(x => x*x)','{x*x: numbers}'],answer:0,explanation:'A list comprehension uses an expression followed by a for clause in brackets.'},
          { id:'p4',prompt:'Which operator checks whether two values are equal?',options:['==','is','=','equals'],answer:0,explanation:'== compares values for equality; is checks object identity.'},
          { id:'p5',prompt:'What does dictionary.get("missing", 0) return when the key is absent?',options:['KeyError','None always','False','0'],answer:3,explanation:'get returns the supplied default value when the key is absent.'}
        ]]
      ]
      const insert = database.prepare(`
        INSERT OR IGNORE INTO assessments (id,skill,questions_json,pass_score)
        VALUES (?,?,?,70)
      `)
      const readQuestions = database.prepare('SELECT questions_json FROM assessments WHERE skill=?')
      const updateQuestions = database.prepare('UPDATE assessments SET questions_json=? WHERE skill=?')
      for (const [assessmentId, skill, questions] of catalog) {
        insert.run(assessmentId, skill, JSON.stringify(questions))
        const existing = parseJson(readQuestions.get(skill)?.questions_json, [])
        if (existing.length < questions.length) {
          updateQuestions.run(JSON.stringify(questions),skill)
        }
      }
    },
    start(skill) {
      this.ensure()
      const row = database.prepare('SELECT * FROM assessments WHERE skill=? COLLATE NOCASE').get(skill)
      if (!row) return null
      const questions = parseJson(row.questions_json, [])
      const answers = questions.map(question => ({ id:question.id,answer:question.answer }))
      const publicQuestions = questions.map(question => ({ id:question.id,prompt:question.prompt,options:question.options }))
      return { skill: row.skill, questions:publicQuestions, _answers:answers }
    },
    submit(userId, skill, submittedAnswers) {
      this.ensure()
      const row = database.prepare('SELECT * FROM assessments WHERE skill=? COLLATE NOCASE').get(skill)
      if (!row) throw new Error('Assessment not found.')
      const questions = parseJson(row.questions_json, [])
      const answerKey = questions.map(question => ({
        id:question.id,
        answer:question.answer,
        explanation:question.explanation
      }))
      if (submittedAnswers.length !== questions.length || submittedAnswers.some(item =>
        !item || !questions.some(question => question.id === item.questionId) ||
        !Number.isInteger(item.answerIndex) || item.answerIndex < 0 || item.answerIndex > 3)) {
        throw new Error('Submit one valid answer for each assessment question.')
      }
      const correct = answerKey.reduce((count, question) =>
        count + (submittedAnswers.find(answer => answer.questionId === question.id)?.answerIndex === question.answer ? 1 : 0), 0)
      const score = Math.round(correct / answerKey.length * 100)
      const attemptId = id('attempt')
      const submittedAt = now()
      database.prepare(`
        INSERT INTO assessment_attempts
        (id,user_id,assessment_id,skill,score,answers_json,explanations_json,correct_count,total_count,passed,submitted_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?)
      `).run(attemptId,userId,row.id,skill,score,JSON.stringify(submittedAnswers),
        JSON.stringify(answerKey.map(item=>item.explanation)),correct,answerKey.length,
        score >= row.pass_score ? 1 : 0,submittedAt)
      if (score >= row.pass_score) {
        evidence.add(userId,{skill,level:'VERIFIED',source:'Properly scored assessment',date:submittedAt})
      }
      return { skill,score,submittedAt,explanations:answerKey.map(item=>item.explanation),
        correct,total:answerKey.length }
    },
    history(userId) {
      return database.prepare(`
        SELECT skill,score,answers_json,explanations_json,correct_count,total_count,submitted_at
        FROM assessment_attempts WHERE user_id=? ORDER BY submitted_at DESC
      `).all(userId).map(row => ({
        skill:row.skill,score:row.score,submittedAt:row.submitted_at,
        explanations:parseJson(row.explanations_json,[]),correct:row.correct_count,total:row.total_count
      }))
    }
  }

  const interviews = {
    create(userId, values) {
      const interviewId = id('interview')
      database.prepare(`
        INSERT INTO interview_sessions
        (id,user_id,career,type,difficulty,question,status,created_at,ai_mode)
        VALUES (?,?,?,?,?,?,?, ?,?)
      `).run(interviewId,userId,values.career || 'Software Developer',
        values.type || 'Technical interview',values.difficulty || 'Intermediate',
        values.question || 'Tell me about a project and explain a technical decision you made.',
        'in_progress',now(),values.aiMode || 'demo')
      return this.get(userId, interviewId)
    },
    get(userId, interviewId) {
      const row = database.prepare('SELECT * FROM interview_sessions WHERE id=? AND user_id=?')
        .get(interviewId,userId)
      if (!row) return null
      return { id:row.id,career:row.career,type:row.type,difficulty:row.difficulty,
        question:row.question,status:row.status,aiMode:row.ai_mode,createdAt:row.created_at }
    },
    submit(userId, interviewId, answer, feedback) {
      const row = database.prepare('SELECT * FROM interview_sessions WHERE id=? AND user_id=?')
        .get(interviewId,userId)
      if (!row) return null
      const safeFeedback = {
        ...feedback,
        advisory:'Practice feedback is advisory and is not an employer evaluation.'
      }
      const transaction = database.transaction(() => {
        database.prepare('UPDATE interview_sessions SET answer=?,status=?,completed_at=? WHERE id=? AND user_id=?')
          .run(answer,'completed',now(),interviewId,userId)
        database.prepare(`
          INSERT INTO interview_feedback (id,interview_id,user_id,feedback_json,created_at)
          VALUES (?,?,?,?,?)
        `).run(id('feedback'),interviewId,userId,JSON.stringify(safeFeedback),now())
      })
      transaction()
      return safeFeedback
    },
    list(userId) {
      return database.prepare(`
        SELECT sessions.id,sessions.career,sessions.type,sessions.difficulty,sessions.question,
          sessions.status,sessions.answer,sessions.ai_mode,sessions.created_at,sessions.completed_at,
          feedback.feedback_json
        FROM interview_sessions sessions
        LEFT JOIN interview_feedback feedback ON feedback.interview_id=sessions.id AND feedback.user_id=sessions.user_id
        WHERE sessions.user_id=? ORDER BY sessions.created_at DESC
      `).all(userId).map(row => ({
        ...row,
        feedback:parseJson(row.feedback_json,null),
        aiMode:row.ai_mode,
        createdAt:row.created_at
      }))
    }
  }

  const resumes = {
    save(userId, text, analysis) {
      database.prepare(`
        INSERT INTO resumes (id,user_id,text,analysis_json,updated_at)
        VALUES (?,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET text=excluded.text,analysis_json=excluded.analysis_json,updated_at=excluded.updated_at
      `).run(`resume-${userId}`,userId,text,JSON.stringify(analysis),now())
    },
    get(userId) {
      const row = database.prepare('SELECT * FROM resumes WHERE user_id=?').get(userId)
      if (!row) return null
      return { text:row.text,analysis:parseJson(row.analysis_json,{}),updatedAt:row.updated_at }
    }
  }

  const resumeUploads = {
    save(userId, upload) {
      const uploadId = id('resume-upload')
      database.prepare(`
        INSERT INTO resume_uploads
          (id,user_id,original_filename,mime_type,size_bytes,content,created_at)
        VALUES (?,?,?,?,?,?,?)
      `).run(uploadId,userId,upload.filename,upload.mimeType,upload.content.length,upload.content,now())
      return this.list(userId).find(item => item.id === uploadId)
    },
    list(userId) {
      return database.prepare(`
        SELECT id,original_filename AS filename,mime_type AS contentType,
          size_bytes AS sizeBytes,created_at AS createdAt
        FROM resume_uploads WHERE user_id=? ORDER BY created_at DESC,id DESC
      `).all(userId)
    },
    get(userId, uploadId) {
      return database.prepare(`
        SELECT id,original_filename AS filename,mime_type AS contentType,
          size_bytes AS sizeBytes,content,created_at AS createdAt
        FROM resume_uploads WHERE id=? AND user_id=?
      `).get(uploadId,userId) || null
    },
    remove(userId, uploadId) {
      return database.prepare('DELETE FROM resume_uploads WHERE id=? AND user_id=?')
        .run(uploadId,userId).changes > 0
    }
  }

  const careerDna = {
    get(userId) {
      const row = database.prepare(
        'SELECT answers_json,profile_label,summary,updated_at FROM career_dna WHERE user_id=?'
      ).get(userId)
      if (!row) return null
      return {
        answers: parseJson(row.answers_json, []),
        profileLabel: row.profile_label,
        summary: row.summary,
        updatedAt: row.updated_at
      }
    },
    save(userId, answers, label, summary) {
      database.prepare(`
        INSERT INTO career_dna (user_id,answers_json,profile_label,summary,updated_at)
        VALUES (?,?,?,?,?)
        ON CONFLICT(user_id) DO UPDATE SET answers_json=excluded.answers_json,
          profile_label=excluded.profile_label,summary=excluded.summary,updated_at=excluded.updated_at
      `).run(userId,JSON.stringify(answers),label,summary,now())
    }
  }

  const careerRecommendations = {
    saveSelection(userId, career) {
      database.prepare(`
        INSERT OR REPLACE INTO career_recommendations (user_id,career_id,match_score,reason)
        VALUES (?,?,?,?)
      `).run(userId, career.id, career.match, 'Selected by the student')
    }
  }

  const auth = {
    createSession(userId, jti, expiresAt) {
      database.prepare(`
        INSERT INTO auth_sessions (jti,user_id,expires_at,created_at)
        VALUES (?,?,?,?)
      `).run(jti,userId,expiresAt,now())
    },
    sessionIsActive(jti, userId) {
      const row = database.prepare(`
        SELECT jti FROM auth_sessions
        WHERE jti=? AND user_id=? AND revoked_at IS NULL AND expires_at>?
      `).get(jti,userId,new Date().toISOString())
      return Boolean(row)
    },
    revokeSession(jti, userId) {
      database.prepare(`
        UPDATE auth_sessions SET revoked_at=? WHERE jti=? AND user_id=? AND revoked_at IS NULL
      `).run(now(),jti,userId)
    },
    revokeAllSessions(userId) {
      database.prepare(`
        UPDATE auth_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL
      `).run(now(),userId)
    },
    createResetToken(userId) {
      const token = crypto.randomBytes(32).toString('base64url')
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex')
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString()
      database.prepare(`
        UPDATE password_reset_tokens SET used_at=? WHERE user_id=? AND used_at IS NULL
      `).run(now(),userId)
      database.prepare(`
        INSERT INTO password_reset_tokens (id,user_id,token_hash,expires_at,created_at)
        VALUES (?,?,?,?,?)
      `).run(id('reset'),userId,tokenHash,expiresAt,now())
      return { token, expiresAt }
    },
    resetPassword(token, passwordHash) {
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex')
      const row = database.prepare(`
        SELECT * FROM password_reset_tokens
        WHERE token_hash=? AND used_at IS NULL AND expires_at>?
      `).get(tokenHash,now())
      if (!row) return null
      const transaction = database.transaction(() => {
        database.prepare('UPDATE users SET password_hash=?,updated_at=? WHERE id=?')
          .run(passwordHash,now(),row.user_id)
        database.prepare('UPDATE password_reset_tokens SET used_at=? WHERE id=?')
          .run(now(),row.id)
        this.revokeAllSessions(row.user_id)
      })
      transaction()
      return row.user_id
    }
  }

  const admin = {
    audit(actorUserId, action, details) {
      database.prepare(`
        INSERT INTO admin_audit_logs (id,actor_user_id,action,details_json,created_at)
        VALUES (?,?,?,?,?)
      `).run(id('audit'),actorUserId || null,action,JSON.stringify(details || {}),now())
    },
    dashboard() {
      return {
        users:database.prepare('SELECT COUNT(*) AS count FROM users').get().count,
        profiles:database.prepare('SELECT COUNT(*) AS count FROM student_profiles').get().count,
        projects:database.prepare('SELECT COUNT(*) AS count FROM projects').get().count,
        assessments:database.prepare('SELECT COUNT(*) AS count FROM assessment_attempts').get().count,
        interviews:database.prepare('SELECT COUNT(*) AS count FROM interview_sessions').get().count,
        careers:database.prepare('SELECT COUNT(*) AS count FROM careers').get().count
      }
    },
    users() {
      return database.prepare(`
        SELECT id,name,email,username,college,degree,graduation_year,role,created_at
        FROM users ORDER BY created_at DESC
      `).all()
    }
  }

  const readiness = {
    get(userId) {
      const evidenceList = evidence.list(userId)
      const completed = database.prepare(`
        SELECT COUNT(*) AS count FROM roadmap_tasks WHERE user_id=? AND status='completed'
      `).get(userId).count
      const taskCount = database.prepare('SELECT COUNT(*) AS count FROM roadmap_tasks WHERE user_id=?').get(userId).count
      const attemptSummary = database.prepare(`
        SELECT COUNT(*) AS count,ROUND(AVG(score)) AS average FROM assessment_attempts WHERE user_id=?
      `).get(userId)
      const projectSummary = database.prepare(`
        SELECT COUNT(*) AS total,SUM(CASE WHEN status='submitted' THEN 1 ELSE 0 END) AS submitted
        FROM projects WHERE user_id=?
      `).get(userId)
      const interviewSummary = database.prepare(`
        SELECT COUNT(*) AS total,SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) AS completed
        FROM interview_sessions WHERE user_id=?
      `).get(userId)
      const resume = resumes.get(userId)
      const portfolioData = portfolio.get(userId)
      const preparationMilestones = [
        Boolean(resume),
        Boolean(portfolioData.introduction?.trim()),
        portfolioData.projects.length > 0
      ]
      const completedPreparationMilestones = preparationMilestones.filter(Boolean).length
      const profileData = profile.get(userId) || {}
      const targetCareer = database.prepare('SELECT id FROM careers WHERE title=?').get(profileData.targetCareer)
      const targetSkills = targetCareer ? database.prepare(`
        SELECT s.name FROM skills s JOIN career_skills cs ON cs.skill_id=s.id WHERE cs.career_id=?
      `).all(targetCareer.id).map(row=>row.name) : []
      const verifiedSkills = new Set(evidenceList.filter(item=>item.level==='VERIFIED').map(item=>item.skill.toLowerCase()))
      const alignedSkills = targetSkills.filter(skill=>verifiedSkills.has(skill.toLowerCase())).length
      const categories = {
        technical:targetSkills.length ? Math.round(alignedSkills/targetSkills.length*100) : null,
        projects:Number(projectSummary.total) ? Math.round(Number(projectSummary.submitted || 0)/Number(projectSummary.total)*100) : null,
        communication:Number(interviewSummary.total) ? Math.round(Number(interviewSummary.completed || 0)/Number(interviewSummary.total)*100) : null,
        careerPreparation:completedPreparationMilestones
          ? Math.round(completedPreparationMilestones / preparationMilestones.length * 100)
          : null,
        roadmap:taskCount ? Math.round(completed/taskCount*100) : null,
        targetAlignment:evidenceList.length && targetSkills.length
          ? Math.round(targetSkills.filter(skill=>evidenceList.some(item=>item.skill.toLowerCase()===skill.toLowerCase())).length/targetSkills.length*100)
          : null
      }
      const availableCategories = Object.values(categories).filter(value=>value !== null)
      const evidenceCount = evidenceList.length + Number(attemptSummary.count || 0) +
        Number(projectSummary.submitted || 0) + Number(interviewSummary.completed || 0)
      const enoughEvidence = evidenceCount >= 3 && availableCategories.length >= 3
      const value = enoughEvidence
        ? Math.round(availableCategories.reduce((sum,item)=>sum+item,0)/availableCategories.length)
        : null
      return { categories,
        score:{ method:'Average of available measured categories',value,assessmentAverage:attemptSummary.average },
        counts:{ evidence:evidenceCount,roadmapCompleted:completed,roadmapTotal:taskCount,
          projectsSubmitted:Number(projectSummary.submitted || 0),projectsTotal:Number(projectSummary.total || 0),
          interviewsCompleted:Number(interviewSummary.completed || 0),interviewsTotal:Number(interviewSummary.total || 0),
          assessments:Number(attemptSummary.count || 0) },
        insufficientEvidence:!enoughEvidence
      }
    }
  }

  return { health, profile, roadmap, evidence, portfolio, notifications, projects, assessments,
    interviews, resumes, resumeUploads, careerDna, careerRecommendations, readiness, aiReports,
    skillGapReports, auth, admin }
}
