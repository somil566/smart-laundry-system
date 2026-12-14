const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const http = require('http');
const path = require('path');
const fs = require('fs');
const { Server } = require('socket.io');

dotenv.config();

const db = require('./config/db');
const apiRoutes = require('./routes/api');
const { extractSessionId } = require('./middleware/auth');
const { globalRateLimiter } = require('./middleware/rateLimit');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: process.env.CORS_ORIGIN || '*',
        methods: ['GET', 'POST', 'PUT', 'DELETE']
    }
});

// Security Headers
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
});

app.use(cors({ origin: process.env.CORS_ORIGIN || '*' }));
app.use(express.json({ limit: '1mb' }));
app.use(globalRateLimiter);
app.use(extractSessionId);

app.set('io', io);

io.on('connection', (socket) => {
    socket.emit('connected', { message: 'Laundry Loop Real-Time Sync Active' });
});

app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', app: 'Laundry Loop', encryption: 'AES-256-GCM' });
});

app.use('/api', apiRoutes);

// Serve production React build when deployed to web
const distPath = path.resolve(__dirname, '../frontend/dist');
if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get(/^\/(?!api).*/, (req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
    });
}

const PORT = process.env.PORT || 5002;

db.ensureSchema()
    .then(() => {
        server.listen(PORT, () => {
            console.log(`Laundry Loop running on port ${PORT} (AES-256-GCM + Rate Limiting + Session Isolation)`);
        });
    })
    .catch((err) => {
        console.error('Database initialization failed:', err);
        process.exit(1);
    });
