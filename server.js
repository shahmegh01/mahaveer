require('dotenv').config();
const express = require('express');
const cors = require('cors');
const apiRoutes = require('./routes');

const app = express();

app.use(express.json());
app.use(cors({
  origin: [
    'http://localhost:3000',
    'http://localhost:5173',
    'http://localhost:4173',
    'http://localhost:8080',
    'https://maydx.netlify.app',
    process.env.FRONTEND_URL
  ],
  credentials: true
}));

app.use('/api', apiRoutes);

// Error handler
app.use((err, req, res, next) => {
  console.error('Unhandled Error:', err);
  res.status(500).json({ error: err.message || 'Internal Server Error' });
});

const serverless = require('serverless-http');

// Local development server (runs only when started directly: node server.js / npm start)
if (require.main === module) {
  const port = process.env.PORT || 5000;
  app.listen(port, () => {
    console.log(`\n🚀 Care By Mayur API running → http://localhost:${port}`);
    console.log(`📋 Health check → http://localhost:${port}/api/health\n`);
  });
}

// Export for Netlify Functions
module.exports.handler = serverless(app);
module.exports.app = app;
