const mongoose = require('mongoose')

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true, index: true },
  username: { type: String, required: true, unique: true, index: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['student', 'admin'], default: 'student' }
}, { timestamps: true })

const profileSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  name: String, profileImage: String, college: String, degree: String, department: String,
  graduationYear: Number, semester: Number, cgpa: Number,
  technicalSkills: [String], softSkills: [String], interests: [String], hobbies: [String],
  projects: [mongoose.Schema.Types.Mixed], certifications: [mongoose.Schema.Types.Mixed],
  internships: [mongoose.Schema.Types.Mixed], experience: [mongoose.Schema.Types.Mixed],
  preferredDomains: [String], workEnvironment: String, preferredLocation: String,
  careerGoals: String, targetCareer: String, completion: { type: Number, default: 0 }
}, { timestamps: true })

const evidenceSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  skill: { type: String, required: true },
  level: { type: String, enum: ['CLAIMED', 'SUPPORTED', 'VERIFIED'], required: true },
  source: { type: String, required: true },
  metadata: mongoose.Schema.Types.Mixed
}, { timestamps: true })

const roadmapSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  careerId: String, title: String, status: { type: String, default: 'active' },
  tasks: [{ id: String, name: String, description: String, category: String,
    priority: String, durationMinutes: Number, prerequisites: [String],
    resources: [mongoose.Schema.Types.Mixed], status: String, completedAt: Date }]
}, { timestamps: true })

const projectSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  title: String, description: String, status: String, difficulty: String,
  technologies: [String], githubUrl: String, documentation: String,
  screenshots: [String], evidenceLevel: String
}, { timestamps: true })

const assessmentSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  skill: String, score: Number, answers: [mongoose.Schema.Types.Mixed],
  explanations: [String], passed: Boolean
}, { timestamps: true })

const interviewSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  career: String, type: String, difficulty: String, durationMinutes: Number,
  turns: [mongoose.Schema.Types.Mixed], feedback: mongoose.Schema.Types.Mixed
}, { timestamps: true })

const portfolioSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  public: { type: Boolean, default: false }, introduction: String, careerGoals: String,
  projects: [mongoose.Schema.Types.Mixed], certificates: [mongoose.Schema.Types.Mixed],
  achievements: [String]
}, { timestamps: true })

module.exports = {
  User: mongoose.model('User', userSchema),
  StudentProfile: mongoose.model('StudentProfile', profileSchema),
  CareerEvidence: mongoose.model('CareerEvidence', evidenceSchema),
  Roadmap: mongoose.model('Roadmap', roadmapSchema),
  Project: mongoose.model('Project', projectSchema),
  Assessment: mongoose.model('Assessment', assessmentSchema),
  Interview: mongoose.model('Interview', interviewSchema),
  Portfolio: mongoose.model('Portfolio', portfolioSchema)
}
