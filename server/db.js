const fs = require('fs');
const path = require('path');

const LOGS_FILE = path.join(__dirname, '..', 'logs.json');

// ─── Admins ──────────────────────────────────────────────────────────────────
let admins = [
    { id: 1, username: 'admin', password: 'admin123', name: 'Administrador' }
];

// ─── Drivers ─────────────────────────────────────────────────────────────────
let drivers = [
    { id: 1, cpf: '12345678900', name: 'João Motorista' },
    { id: 2, cpf: '09876543211', name: 'Maria Silva' },
    { id: 3, cpf: '11122233344', name: 'Carlos Santos' },
    // Operador do pátio — acesso especial via CPF
    { id: 0, cpf: '02186809028', name: 'Operador', isOperator: true }
];

// ─── Clients ─────────────────────────────────────────────────────────────────
let clients = [
    { id: 1, name: 'ADM Transportes' },
    { id: 2, name: 'Turno Express' },
    { id: 3, name: 'Pescar Linhas' }
];

// ─── Lines ───────────────────────────────────────────────────────────────────
let lines = [
    { id: 1, number: '401', clientId: 1, vehicleType: 'micro' },
    { id: 2, number: '407', clientId: 1, vehicleType: 'onibus' },
    { id: 3, number: '101', clientId: 2, vehicleType: 'van' },
    { id: 4, number: '201', clientId: 2, vehicleType: 'micro' },
    { id: 5, number: '801', clientId: 3, vehicleType: 'onibus' }
];

// ─── Parking State ───────────────────────────────────────────────────────────
let parkingState = {};

// ─── Logs ────────────────────────────────────────────────────────────────────
function loadLogs() {
    try {
        if (fs.existsSync(LOGS_FILE)) {
            return JSON.parse(fs.readFileSync(LOGS_FILE, 'utf8'));
        }
    } catch (e) { /* ignore */ }
    return [];
}

function saveLogs(logs) {
    try { fs.writeFileSync(LOGS_FILE, JSON.stringify(logs, null, 2)); } catch (e) { /* ignore */ }
}

let activityLogs = loadLogs();

function addLog(entry) {
    activityLogs.push({ ...entry, timestamp: new Date().toISOString() });
    saveLogs(activityLogs);
}

function getLogs() { return [...activityLogs].reverse(); }

// ─── Admin Auth ──────────────────────────────────────────────────────────────
function authenticateAdmin(username, password) {
    return admins.find(a => a.username === username && a.password === password) || null;
}

// ─── Driver CRUD ─────────────────────────────────────────────────────────────
function getDrivers() { return drivers; }

function addDriver(cpf, name) {
    const clean = cpf.replace(/\D/g, '');
    if (drivers.find(d => d.cpf === clean)) return null; // already exists
    const newDriver = { id: Date.now(), cpf: clean, name };
    drivers.push(newDriver);
    return newDriver;
}

function removeDriver(id) {
    const idx = drivers.findIndex(d => d.id === Number(id));
    if (idx === -1) return false;
    drivers.splice(idx, 1);
    return true;
}

function authenticateDriver(cpf) {
    const clean = cpf.replace(/\D/g, '');
    const driver = drivers.find(d => d.cpf === clean);
    if (!driver) return null;
    // Return isOperator flag so the frontend can activate operator mode
    return { id: driver.id, cpf: driver.cpf, name: driver.name, isOperator: !!driver.isOperator };
}

// ─── Client CRUD ─────────────────────────────────────────────────────────────
function getClients() { return clients; }

function addClient(name) {
    const newClient = { id: Date.now(), name };
    clients.push(newClient);
    return newClient;
}

function removeClient(id) {
    const idx = clients.findIndex(c => c.id === Number(id));
    if (idx === -1) return false;
    clients.splice(idx, 1);
    return true;
}

// ─── Line CRUD ───────────────────────────────────────────────────────────────
function getLines() {
    return lines.map(l => ({
        ...l,
        clientName: (clients.find(c => c.id === l.clientId) || {}).name || '—'
    }));
}

function addLine(number, clientId, vehicleType) {
    if (lines.find(l => l.number === String(number))) return null;
    const newLine = { id: Date.now(), number: String(number), clientId: Number(clientId), vehicleType };
    lines.push(newLine);
    return newLine;
}

function removeLine(id) {
    const idx = lines.findIndex(l => l.id === Number(id));
    if (idx === -1) return false;
    lines.splice(idx, 1);
    return true;
}

// ─── Parking State ───────────────────────────────────────────────────────────
function getParkingState() { return parkingState; }

function updateParkingPosition(position, data) { parkingState[position] = data; }

function vacateParkingPosition(position) {
    if (parkingState[position]) { delete parkingState[position]; }
}

module.exports = {
    authenticateAdmin,
    getDrivers, addDriver, removeDriver, authenticateDriver,
    getClients, addClient, removeClient,
    getLines, addLine, removeLine,
    getParkingState, updateParkingPosition, vacateParkingPosition,
    addLog, getLogs
};
