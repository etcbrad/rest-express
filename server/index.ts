import express from 'express';
import path from 'path';
import { serveStatic } from './static';
import { storageRoutes } from './storage';
import { apiRoutes } from './routes';

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Routes
app.use('/api', apiRoutes);
app.use('/storage', storageRoutes);
app.use('/', serveStatic);

// Serve the main app for all other routes (SPA fallback)
app.get(/.*/, (req, res) => {
  res.sendFile(path.join(process.cwd(), 'dist/public/index.html'));
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
