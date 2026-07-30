const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const db = require('./server/db');
const { setupSocket } = require('./server/socket');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

// ─── Simple admin session store ───────────────────────────────────────────────
const adminSessions = new Set();

function requireAdmin(req, res, next) {
    const token = req.headers['x-admin-token'];
    if (token && adminSessions.has(token)) return next();
    res.status(401).json({ error: 'Não autorizado.' });
}

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── Driver Auth ──────────────────────────────────────────────────────────────
app.post('/api/login', (req, res) => {
    const { cpf } = req.body;
    if (!cpf) return res.status(400).json({ error: 'CPF é obrigatório.' });
    const driver = db.authenticateDriver(cpf);
    if (driver) {
        let adminToken = null;
        if (driver.isOperator) {
            adminToken = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
            adminSessions.add(adminToken);
        }
        res.json({ success: true, driver, adminToken });
    } else {
        res.status(401).json({ error: 'CPF não encontrado.' });
    }
});

// ─── Admin Auth ───────────────────────────────────────────────────────────────
app.post('/api/admin/login', (req, res) => {
    const { username, password } = req.body;
    const admin = db.authenticateAdmin(username, password);
    if (!admin) return res.status(401).json({ error: 'Usuário ou senha inválidos.' });
    const token = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    adminSessions.add(token);
    res.json({ success: true, token, name: admin.name });
});

app.post('/api/admin/logout', (req, res) => {
    const token = req.headers['x-admin-token'];
    if (token) adminSessions.delete(token);
    res.json({ success: true });
});

// ─── Drivers CRUD ─────────────────────────────────────────────────────────────
app.get('/api/admin/drivers', requireAdmin, (req, res) => {
    res.json(db.getDrivers());
});

app.post('/api/admin/drivers', requireAdmin, (req, res) => {
    const { cpf, name } = req.body;
    if (!cpf || !name) return res.status(400).json({ error: 'CPF e nome são obrigatórios.' });
    const driver = db.addDriver(cpf, name);
    if (!driver) return res.status(409).json({ error: 'CPF já cadastrado.' });
    db.addLog({ action: 'driver_added', target: name, cpf: cpf.replace(/\D/g, '') });
    res.json({ success: true, driver });
});

app.delete('/api/admin/drivers/:id', requireAdmin, (req, res) => {
    const ok = db.removeDriver(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Motorista não encontrado.' });
    db.addLog({ action: 'driver_removed', targetId: req.params.id });
    res.json({ success: true });
});

// ─── Clients CRUD ─────────────────────────────────────────────────────────────
app.get('/api/admin/clients', requireAdmin, (req, res) => {
    res.json(db.getClients());
});

app.post('/api/admin/clients', requireAdmin, (req, res) => {
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: 'Nome é obrigatório.' });
    const client = db.addClient(name);
    db.addLog({ action: 'client_added', target: name });
    res.json({ success: true, client });
});

app.delete('/api/admin/clients/:id', requireAdmin, (req, res) => {
    const ok = db.removeClient(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Cliente não encontrado.' });
    db.addLog({ action: 'client_removed', targetId: req.params.id });
    res.json({ success: true });
});

// ─── Lines CRUD ───────────────────────────────────────────────────────────────
app.get('/api/admin/lines', requireAdmin, (req, res) => {
    res.json(db.getLines());
});

app.post('/api/admin/lines', requireAdmin, (req, res) => {
    const { number, clientId, vehicleType } = req.body;
    if (!number || !clientId || !vehicleType) return res.status(400).json({ error: 'Todos os campos são obrigatórios.' });
    const line = db.addLine(number, clientId, vehicleType);
    if (!line) return res.status(409).json({ error: 'Número de linha já cadastrado.' });
    db.addLog({ action: 'line_added', target: number, clientId });
    res.json({ success: true, line });
});

app.delete('/api/admin/lines/:id', requireAdmin, (req, res) => {
    const ok = db.removeLine(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Linha não encontrada.' });
    db.addLog({ action: 'line_removed', targetId: req.params.id });
    res.json({ success: true });
});

// ─── Logs ─────────────────────────────────────────────────────────────────────
app.get('/api/admin/logs', requireAdmin, (req, res) => {
    res.json(db.getLogs());
});

// ─── Parking state (public read for TV) ──────────────────────────────────────
app.get('/api/parking', (req, res) => {
    res.json(db.getParkingState());
});

// ─── Socket ───────────────────────────────────────────────────────────────────
setupSocket(io);

// ─── Midnight cleanup ─────────────────────────────────────────────────────────
let lastClearedDate = null;
setInterval(() => {
    const now = new Date();
    if (now.getHours() === 0 && now.getMinutes() === 0) {
        const dateStr = now.toDateString();
        if (lastClearedDate !== dateStr) {
            const state = db.getParkingState();
            Object.keys(state).forEach(pos => {
                db.vacateParkingPosition(pos);
                io.emit('positionVacated', pos);
            });
            lastClearedDate = dateStr;
            db.addLog({ action: 'midnight_cleanup', spots: Object.keys(state).length });
            console.log(`[${new Date().toISOString()}] Estacionamento limpo automaticamente.`);
        }
    }
}, 30000);

server.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
