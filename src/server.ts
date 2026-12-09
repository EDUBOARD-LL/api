
import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import router from './routes.js'

const app = express()

app.use(helmet())

app.use(
  cors({
    origin: (process.env.CORS_ORIGIN || 'http://localhost:5173')
      .split(',')
      .map((x) => x.trim()),
  })
)

app.use(express.json({ limit: '2mb' }))

app.get('/', (_req, res) => {
  res.json({
    status: 'ok',
    message: 'Bienvenue sur EDUBOARD API',
    documentation: 'API opérationnelle'
  })
})

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'EDUBOARD API',
  })
})

app.use('/api', router)

app.use(
  (
    err: any,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    console.error(err)

    if (err?.name === 'ZodError') {
      return res.status(400).json({
        message: 'Données invalides.',
        errors: err.errors,
      })
    }

    if (err?.code === 'P2002') {
      return res.status(409).json({
        message: 'Cette valeur existe déjà.',
      })
    }

    if (err?.code === 'P2025') {
      return res.status(404).json({
        message: 'Élément introuvable.',
      })
    }

    res.status(500).json({
      message: 'Une erreur interne est survenue.',
    })
  }
)

// En local, Express démarre normalement.
// Sur Vercel, l'application est exportée comme fonction.
if (!process.env.VERCEL) {
  const port = Number(process.env.PORT || 4000)

  app.listen(port, () => {
    console.log(`EDUBOARD API démarrée sur http://localhost:${port}`)
  })
}

export default app
