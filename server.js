require('dotenv').config();

const express = require('express');
const path = require('path');
const swaggerUi = require('swagger-ui-express');

const { connectDatabase } = require('./services/database');
const statusService = require('./services/statusService');
const processorService = require('./services/processorService');
const masterFieldService = require('./services/masterFieldService');
const processorDbService = require('./services/processorDbService');
const userRoutes = require('./routes/userRoutes');
const authRoutes = require('./routes/authRoutes');
const fileRoutes = require('./routes/fileRoutes');
const chargeRoutes = require('./routes/chargeRoutes');
const chargingRoutes = require('./routes/chargingRoutes');
const processorDbRoutes = require('./routes/processorDbRoutes');
const settingsRoutes = require('./routes/settingsRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const statusRoutes = require('./routes/statusRoutes');
const accessPortalRoutes = require('./routes/accessPortalRoutes');
const externalAuthRoutes = require('./routes/externalAuthRoutes');
const { requestLogger } = require('./middleware/requestLogger');
const openapiSpec = require('./docs/openapi');

const app = express();
const PORT = process.env.PORT || 3000;

// Behind nginx on the same box: take the client IP and scheme from it, but only
// from a proxy on loopback — a forwarded header from anywhere else is ignored.
// The handoff's rate limit keys on the client IP.
app.set('trust proxy', 'loopback');

// First, so every API request is logged — including ones whose body cannot be
// parsed and never reach a route.
app.use(requestLogger);

app.use(express.json({ limit: '5mb' }));
// The Access Portal handoff page. Served directly rather than as a directory
// index, which express.static would first redirect to a trailing slash.
app.get('/auth/handoff', (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.sendFile(path.join(__dirname, 'public', 'auth', 'handoff', 'index.html'));
});

app.use(express.static(path.join(__dirname, 'public')));

// API Documentation
app.use(
    '/api/docs',
    swaggerUi.serve,
    swaggerUi.setup(openapiSpec, {
        customSiteTitle: 'VNP Charge Central API Docs',
    })
);
app.get('/api/docs.json', (req, res) => res.json(openapiSpec));

app.use('/api/users', userRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/files', fileRoutes);
app.use('/api/charges', chargeRoutes);
app.use('/api/charging', chargingRoutes);
app.use('/api/processor-db', processorDbRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/statuses', statusRoutes);
app.use('/api/access-portal/v1', accessPortalRoutes);
app.use('/api/external-auth', externalAuthRoutes);

app.use((err, req, res, next) => {
    // The request id matches this to its [api] line and to X-Request-Id.
    console.error(`[error] id=${req.id} ${req.method} ${req.originalUrl.split('?')[0]}`, err);
    // A body that is not valid JSON is the caller's mistake, not ours.
    const status = err.statusCode || err.status || 500;
    res.status(status).json({ error: err.message || 'Internal server error' });
});

async function start() {
    try {
        await connectDatabase();
        await statusService.loadCustomStatuses();
        statusService.startAutoRefresh();
        await masterFieldService.load();
        masterFieldService.startAutoRefresh();
        await processorService.seedBuiltins();
        await processorDbService.seedIfEmpty();
        app.listen(PORT, () => {
            console.log(`Server running at http://localhost:${PORT}`);
        });
    } catch (err) {
        console.error('Failed to start server:', err);
        process.exit(1);
    }
}

start();