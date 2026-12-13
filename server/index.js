const express = require('express');
const path = require('path');
const cors = require('cors');
const { seedIfNeeded } = require('./seed');

const authRoutes = require('./routes/auth');
const resourceRoutes = require('./routes/resources');
const mcqRoutes = require('./routes/mcqs');
const mockTestRoutes = require('./routes/mockTests');
const announcementRoutes = require('./routes/announcements');
const adminRoutes = require('./routes/admin');

const PORT = Number(process.env.PORT) || 4000;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');

async function startServer() {
  await seedIfNeeded();

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true }));

  // API routes
  app.use('/api/auth', authRoutes);
  app.use('/api/resources', resourceRoutes);
  app.use('/api/mcqs', mcqRoutes);
  app.use('/api/mock-tests', mockTestRoutes);
  app.use('/api/announcements', announcementRoutes);
  app.use('/api/admin', adminRoutes);

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, app: 'Udyan Vigyan', owner: 'Harsh Kumar' });
  });

  // Serve static frontend
  app.use(express.static(PUBLIC_DIR));

  // SPA fallback for non-API routes
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'API endpoint not found.' });
    }
    return res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
  });

  app.listen(PORT, () => {
    console.log('');
    console.log('======================================================');
    console.log('  UDYAN VIGYAN by Harsh Kumar');
    console.log('  "Learn Horticulture, Grow Your Future."');
    console.log(`  Server running at: http://localhost:${PORT}`);
    console.log('======================================================');
    console.log('');
  });
}

startServer().catch((err) => {
  console.error('Failed to start Udyan Vigyan server:', err);
  process.exit(1);
});
