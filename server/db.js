const DB_URL = 'https://trans-pinho-frota-3f936-default-rtdb.firebaseio.com';

// ─── Helpers ─────────────────────────────────────────────────────────────────
async function fbGet(path) {
    const res = await fetch(`${DB_URL}/${path}.json`);
    return await res.json() || null;
}

async function fbPut(path, data) {
    await fetch(`${DB_URL}/${path}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    });
}

async function fbDelete(path) {
    await fetch(`${DB_URL}/${path}.json`, { method: 'DELETE' });
}

// ─── Seed Defaults ───────────────────────────────────────────────────────────
// Garante que existam os dados iniciais caso o banco esteja vazio
async function ensureSeed() {
    const admins = await fbGet('admins');
    if (!admins) {
        await fbPut('admins', { '1': { id: 1, username: 'admin', password: 'admin123', name: 'Administrador' } });
        await fbPut('drivers', { 
            '1': { id: 1, cpf: '12345678900', name: 'João Motorista' },
            '0': { id: 0, cpf: '02186809028', name: 'Operador', isOperator: true }
        });
        await fbPut('clients', { '1': { id: 1, name: 'ADM Transportes' } });
        await fbPut('lines', { '1': { id: 1, number: '401', clientId: 1, vehicleType: 'micro' } });
        await fbPut('logs', {});
        await fbPut('parkingState', {});
    }
}
ensureSeed();

// ─── Admin Sessions (Firebase-backed for Vercel serverless) ─────────────────────
async function addSession(token) {
    await fbPut(`sessions/${token.replace(/\./g, '_')}`, { createdAt: new Date().toISOString() });
}

async function hasSession(token) {
    const s = await fbGet(`sessions/${token.replace(/\./g, '_')}`);
    return !!s;
}

async function removeSession(token) {
    await fbDelete(`sessions/${token.replace(/\./g, '_')}`);
}

// ─── Admins ──────────────────────────────────────────────────────────────────
async function authenticateAdmin(username, password) {
    const admins = await fbGet('admins') || {};
    return Object.values(admins).find(a => a.username === username && a.password === password) || null;
}

// ─── Drivers ─────────────────────────────────────────────────────────────────
async function getDrivers() {
    const d = await fbGet('drivers') || {};
    return Object.values(d);
}

async function addDriver(cpf, name) {
    const clean = cpf.replace(/\D/g, '');
    const d = await fbGet('drivers') || {};
    if (Object.values(d).find(x => x.cpf === clean)) return null;
    const id = Date.now();
    const newDriver = { id, cpf: clean, name };
    await fbPut(`drivers/${id}`, newDriver);
    return newDriver;
}

async function removeDriver(id) {
    await fbDelete(`drivers/${id}`);
    return true;
}

async function authenticateDriver(cpf) {
    const clean = cpf.replace(/\D/g, '');
    const drivers = await getDrivers();
    const driver = drivers.find(d => d.cpf === clean);
    if (!driver) return null;
    return { id: driver.id, cpf: driver.cpf, name: driver.name, isOperator: !!driver.isOperator };
}

// ─── Clients ─────────────────────────────────────────────────────────────────
async function getClients() {
    const c = await fbGet('clients') || {};
    return Object.values(c);
}

async function addClient(name) {
    const id = Date.now();
    const newClient = { id, name };
    await fbPut(`clients/${id}`, newClient);
    return newClient;
}

async function removeClient(id) {
    await fbDelete(`clients/${id}`);
    return true;
}

// ─── Lines ───────────────────────────────────────────────────────────────────
async function getLines() {
    const l = await fbGet('lines') || {};
    const clients = await getClients();
    return Object.values(l).map(line => ({
        ...line,
        clientName: (clients.find(c => c.id === line.clientId) || {}).name || '—'
    }));
}

async function addLine(number, clientId, vehicleType) {
    const lines = await fbGet('lines') || {};
    if (Object.values(lines).find(l => l.number === String(number))) return null;
    const id = Date.now();
    const newLine = { id, number: String(number), clientId: Number(clientId), vehicleType };
    await fbPut(`lines/${id}`, newLine);
    return newLine;
}

async function removeLine(id) {
    await fbDelete(`lines/${id}`);
    return true;
}

// ─── Logs ────────────────────────────────────────────────────────────────────
async function addLog(entry) {
    const id = Date.now();
    const newLog = { ...entry, timestamp: new Date().toISOString() };
    await fbPut(`logs/${id}`, newLog);
}

async function getLogs() {
    const logs = await fbGet('logs') || {};
    return Object.values(logs).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
}

// ─── Parking State ───────────────────────────────────────────────────────────
async function getParkingState() {
    return await fbGet('parkingState') || {};
}
async function updateParkingPosition(position, data) {
    await fbPut(`parkingState/${position}`, data);
}
async function vacateParkingPosition(position) {
    await fbDelete(`parkingState/${position}`);
}

async function resetParkingState() {
    await fbPut('parkingState', {});
}

module.exports = {
    authenticateAdmin,
    addSession, hasSession, removeSession,
    getDrivers, addDriver, removeDriver, authenticateDriver,
    getClients, addClient, removeClient,
    getLines, addLine, removeLine,
    addLog, getLogs,
    getParkingState, updateParkingPosition, vacateParkingPosition, resetParkingState
};
