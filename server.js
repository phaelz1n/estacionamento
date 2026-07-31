const express = require('express');
const path = require('path');
const db = require('./server/db');

const app = express();
const PORT = process.env.PORT || 3000;

// ─── Admin session helpers (Firebase-backed — works across Vercel instances) ────
function requireAdmin(req, res, next) {
    const token = req.headers['x-admin-token'];
    if (!token) return res.status(401).json({ error: 'Não autorizado.' });
    db.hasSession(token).then(valid => {
        if (valid) return next();
        res.status(401).json({ error: 'Não autorizado.' });
    }).catch(() => res.status(401).json({ error: 'Não autorizado.' }));
}

// ─── Middleware ───────────────────────────────────────────────────────────────
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ─── Driver Auth ──────────────────────────────────────────────────────────────
app.post('/api/login', async (req, res) => {
    const { cpf } = req.body;
    if (!cpf) return res.status(400).json({ error: 'CPF é obrigatório.' });
    const driver = await db.authenticateDriver(cpf);
    if (driver) {
        let adminToken = null;
        if (driver.isOperator) {
            adminToken = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
            await db.addSession(adminToken);
        }
        res.json({ success: true, driver, adminToken });
    } else {
        res.status(401).json({ error: 'CPF não encontrado.' });
    }
});

// ─── Admin Auth ───────────────────────────────────────────────────────────────
app.post('/api/admin/login', async (req, res) => {
    const { username, password } = req.body;
    const admin = await db.authenticateAdmin(username, password);
    if (!admin) return res.status(401).json({ error: 'Usuário ou senha inválidos.' });
    const token = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    await db.addSession(token);
    res.json({ success: true, token, name: admin.name });
});

app.post('/api/admin/logout', async (req, res) => {
    const token = req.headers['x-admin-token'];
    if (token) await db.removeSession(token);
    res.json({ success: true });
});

// ─── Drivers CRUD ─────────────────────────────────────────────────────────────
app.get('/api/admin/drivers', requireAdmin, async (req, res) => {
    res.json(await db.getDrivers());
});

app.post('/api/admin/drivers', requireAdmin, async (req, res) => {
    const { cpf, name } = req.body;
    if (!cpf || !name) return res.status(400).json({ error: 'CPF e nome são obrigatórios.' });
    const driver = await db.addDriver(cpf, name);
    if (!driver) return res.status(409).json({ error: 'CPF já cadastrado.' });
    await db.addLog({ action: 'driver_added', target: name, cpf: cpf.replace(/\D/g, '') });
    res.json({ success: true, driver });
});

app.delete('/api/admin/drivers/:id', requireAdmin, async (req, res) => {
    const ok = await db.removeDriver(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Motorista não encontrado.' });
    await db.addLog({ action: 'driver_removed', targetId: req.params.id });
    res.json({ success: true });
});

// ─── Clients CRUD ─────────────────────────────────────────────────────────────
app.get('/api/admin/clients', requireAdmin, async (req, res) => {
    res.json(await db.getClients());
});

app.post('/api/admin/clients', requireAdmin, async (req, res) => {
    const { name } = req.body;
    if (!name) return res.status(400).json({ error: 'Nome é obrigatório.' });
    const client = await db.addClient(name);
    await db.addLog({ action: 'client_added', target: name });
    res.json({ success: true, client });
});

app.delete('/api/admin/clients/:id', requireAdmin, async (req, res) => {
    const ok = await db.removeClient(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Cliente não encontrado.' });
    await db.addLog({ action: 'client_removed', targetId: req.params.id });
    res.json({ success: true });
});

// ─── Lines CRUD ───────────────────────────────────────────────────────────────
app.get('/api/admin/lines', requireAdmin, async (req, res) => {
    res.json(await db.getLines());
});

app.post('/api/admin/lines', requireAdmin, async (req, res) => {
    const { number, clientId, vehicleType } = req.body;
    if (!number || !clientId || !vehicleType) return res.status(400).json({ error: 'Todos os campos são obrigatórios.' });
    const line = await db.addLine(number, clientId, vehicleType);
    if (!line) return res.status(409).json({ error: 'Número de linha já cadastrado.' });
    await db.addLog({ action: 'line_added', target: number, clientId });
    res.json({ success: true, line });
});

app.delete('/api/admin/lines/:id', requireAdmin, async (req, res) => {
    const ok = await db.removeLine(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Linha não encontrada.' });
    await db.addLog({ action: 'line_removed', targetId: req.params.id });
    res.json({ success: true });
});

// ─── Public log ingestion (used by driver frontend) ──────────────────────────
app.post('/api/log', async (req, res) => {
    const { action, ...rest } = req.body;
    if (!action) return res.status(400).json({ error: 'action é obrigatório.' });
    await db.addLog({ action, ...rest });
    res.json({ success: true });
});

// ─── Logs ─────────────────────────────────────────────────────────────────────
app.get('/api/admin/logs', requireAdmin, async (req, res) => {
    res.json(await db.getLogs());
});

// ─── Parking state (public read for TV) ──────────────────────────────────────
app.get('/api/parking', async (req, res) => {
    res.json(await db.getParkingState());
});

// ─── Cron: reset parking at midnight (Brasília) ───────────────────────────────
app.post('/api/reset-parking', async (req, res) => {
    const secret = process.env.CRON_SECRET;
    const auth = req.headers['authorization'];
    if (!secret || auth !== `Bearer ${secret}`) {
        return res.status(401).json({ error: 'Não autorizado.' });
    }
    await db.resetParkingState();
    await db.addLog({ action: 'parking_reset', target: 'all', triggeredBy: 'cron' });
    res.json({ success: true, message: 'Estacionamento resetado com sucesso.' });
});

// ─── Vercel Serverless Export or Local Listen ────────────────────────────────
if (process.env.VERCEL) {
    module.exports = app;
} else {
    app.listen(PORT, () => {
        console.log(`Server running on http://localhost:${PORT}`);
    });
}
