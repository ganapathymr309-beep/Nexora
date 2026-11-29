process.env.JWT_SECRET = 'vitest-secret-that-is-at-least-32-characters'
process.env.NODE_ENV = 'test'
process.env.AI_PROVIDER = 'demo'
process.env.RESET_DEMO_ENABLED = 'true'
delete process.env.GEMINI_API_KEY
delete process.env.MONGODB_URI
