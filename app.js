import express from 'express'
import { serve } from './server.js'

const app = express()
app.disable('x-powered-by')
app.use(serve)

export default app
