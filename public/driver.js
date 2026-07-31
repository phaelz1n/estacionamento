// ─── Auth check ──────────────────────────────────────────────────────────────
const driverStr = localStorage.getItem('driver');
if (!driverStr) window.location.href = '/login.html';
const driverInfo = JSON.parse(driverStr);

// Header
document.getElementById('driverNameDisplay').textContent = driverInfo.name;
document.getElementById('driverAvatar').textContent = driverInfo.name.charAt(0).toUpperCase();

// ─── Operator mode detection ─────────────────────────────────────────────────
const IS_OPERATOR = !!driverInfo.isOperator;

// ─── Log helper ──────────────────────────────────────────────────────────────
function logEvent(payload) {
    fetch('/api/log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
    }).catch(() => {}); // fire-and-forget
}

function logout() {
    localStorage.removeItem('driver');
    localStorage.removeItem('adminToken');
    localStorage.removeItem('adminName');
    window.location.href = '/login.html';
}

// ─── Socket ──────────────────────────────────────────────────────────────────
// Firebase SDK handles realtime updates

// ─── DOM refs ────────────────────────────────────────────────────────────────
const vehicleTypeSelect = document.getElementById('vehicleTypeSelect');
const lineInput         = document.getElementById('lineInput');
const positionSelect    = document.getElementById('positionSelect');
const form              = document.getElementById('driverForm');
const btnEstacionar     = document.getElementById('btnEstacionar');
const btnSair           = document.getElementById('btnSair');
const statusMessage     = document.getElementById('statusMessage');
const driverGrid        = document.getElementById('driverGrid');
const parkedBanner      = document.getElementById('parkedBanner');
const bannerSpot        = document.getElementById('bannerSpot');
const bannerLine        = document.getElementById('bannerLine');

let currentPosition = null;

// ─── Line validation ─────────────────────────────────────────────────────────
function isValidLine(s) {
    const n = parseInt(s, 10);
    if (isNaN(n)) return false;
    return (n >= 401 && n <= 432) ||
           (n >= 101 && n <= 103) ||
           (n >= 201 && n <= 204) ||
           (n >= 301 && n <= 305) ||
           (n >= 801 && n <= 804);
}

// ─── UI helpers ──────────────────────────────────────────────────────────────
function showMessage(msg, type) {
    statusMessage.textContent = msg;
    statusMessage.className = `toast show ${type}`;
    setTimeout(() => { statusMessage.className = 'toast'; }, 5000);
}

function setParkedUI(parked, position, data) {
    if (parked) {
        btnEstacionar.style.display = 'none';
        btnSair.style.display = 'block';
        vehicleTypeSelect.disabled = true;
        lineInput.disabled = true;
        document.querySelector('.interactive-map').style.pointerEvents = 'none';

        parkedBanner.classList.add('visible');
        bannerSpot.textContent = `Vaga ${position}`;
        bannerLine.textContent = data ? `Linha ${data.line} · ${data.vehicleType}` : '';
    } else {
        btnEstacionar.style.display = 'block';
        btnEstacionar.disabled = true;
        btnSair.style.display = 'none';
        vehicleTypeSelect.disabled = false;
        lineInput.disabled = false;
        document.querySelector('.interactive-map').style.pointerEvents = 'auto';

        parkedBanner.classList.remove('visible');
    }
}

// ─── Grid creation ───────────────────────────────────────────────────────────
function createDriverGrid() {
    spotDefinitions.forEach(def => {
        const spot = document.createElement('div');
        spot.className = `spot spot-${def.type} empty`;
        spot.id = `driver-spot-${def.id}`;
        spot.setAttribute('data-id', def.id);

        const idLabel = document.createElement('div');
        idLabel.className = 'spot-id';
        idLabel.textContent = def.id;
        spot.appendChild(idLabel);

        spot.addEventListener('click', () => {
            if (currentPosition) return;
            if (spot.classList.contains('occupied-by-other')) {
                showMessage('Vaga já ocupada!', 'error');
                return;
            }
            document.querySelectorAll('.interactive-map .spot').forEach(s => s.classList.remove('selected'));
            spot.classList.add('selected');
            positionSelect.value = def.id;
            checkFormValid();
        });

        driverGrid.appendChild(spot);
    });
}

function checkFormValid() {
    btnEstacionar.disabled = !(vehicleTypeSelect.value && lineInput.value.trim() && positionSelect.value);
}

vehicleTypeSelect.addEventListener('change', checkFormValid);
lineInput.addEventListener('input', checkFormValid);

// ─── Spot update ─────────────────────────────────────────────────────────────
function updateDriverSpot(position, data) {
    const spot = document.getElementById(`driver-spot-${position}`);
    if (!spot) return;

    if (data) {
        spot.classList.add('occupied');
        if (position !== currentPosition) spot.classList.add('occupied-by-other');
        spot.setAttribute('data-type', data.vehicleType);

        // Clear previous line numbers
        spot.querySelectorAll('.line-number').forEach(el => el.remove());

        const ln = document.createElement('div');
        ln.className = 'line-number';
        ln.textContent = data.line;
        spot.appendChild(ln);
    } else {
        spot.classList.remove('occupied', 'occupied-by-other');
        spot.removeAttribute('data-type');
        spot.querySelectorAll('.line-number').forEach(el => el.remove());
    }
}

// ─── Socket events ───────────────────────────────────────────────────────────
// ─── Firebase events ─────────────────────────────────────────────────────────
setTimeout(() => {
    const parkingRef = window.firebaseRef(window.firebaseDb, 'parkingState');
    window.firebaseOnValue(parkingRef, (snapshot) => {
        const state = snapshot.val() || {};
        
        // Reset driver grid
        if (!IS_OPERATOR) {
            document.querySelectorAll('.interactive-map .spot').forEach(s => {
                s.classList.remove('occupied', 'occupied-by-other');
                s.removeAttribute('data-type');
                s.querySelectorAll('.line-number').forEach(el => el.remove());
            });
        }

        let myPos = null;
        Object.keys(state).forEach(pos => {
            if (IS_OPERATOR) {
                updateOperatorSpot(pos, state[pos]);
            } else {
                updateDriverSpot(pos, state[pos]);
                if (state[pos] && state[pos].cpf === driverInfo.cpf) myPos = pos;
            }
        });

        // Clear spots that are in DOM but no longer in state
        if (IS_OPERATOR) {
            spotDefinitions.forEach(def => {
                if (!state[def.id]) updateOperatorSpot(def.id, null);
            });
        }

        if (myPos && !IS_OPERATOR) {
            currentPosition = myPos;
            vehicleTypeSelect.value = state[myPos].vehicleType;
            lineInput.value = state[myPos].line;
            positionSelect.value = myPos;
            const mySpot = document.getElementById(`driver-spot-${myPos}`);
            if (mySpot) mySpot.classList.add('selected');
            setParkedUI(true, myPos, state[myPos]);
            showMessage(`Você está na vaga ${myPos}.`, 'success');
        }
    });
}, 500);

// ─── Form submit ─────────────────────────────────────────────────────────────
form.addEventListener('submit', (e) => {
    e.preventDefault();
    const vehicleType = vehicleTypeSelect.value;
    const line = lineInput.value.trim().toUpperCase();
    const position = positionSelect.value;

    if (!vehicleType || !line || !position) {
        showMessage('Preencha todos os campos e selecione uma vaga.', 'error');
        return;
    }
    if (!isValidLine(line)) {
        showMessage('Linha inválida. Use: 401–432, 101–103, 201–204, 301–305 ou 801–804.', 'error');
        return;
    }

    window.firebaseSet(window.firebaseRef(window.firebaseDb, 'parkingState/' + position), {
        line, vehicleType, cpf: driverInfo.cpf
    });
    currentPosition = position;

    logEvent({ action: 'driver_parked', name: driverInfo.name, cpf: driverInfo.cpf, line, position, vehicleType });

    // Immediately stamp the line number on own spot
    updateDriverSpot(position, { line, vehicleType, cpf: driverInfo.cpf });

    setParkedUI(true, position, { line, vehicleType });
    showMessage(`Estacionado com sucesso na vaga ${position}!`, 'success');
});

// ─── Leave ───────────────────────────────────────────────────────────────────
btnSair.addEventListener('click', () => {
    if (!currentPosition) return;
    logEvent({ action: 'driver_left', name: driverInfo.name, cpf: driverInfo.cpf, position: currentPosition });
    window.firebaseRemove(window.firebaseRef(window.firebaseDb, 'parkingState/' + currentPosition));
    const spot = document.getElementById(`driver-spot-${currentPosition}`);
    if (spot) spot.classList.remove('selected');
    currentPosition = null;
    vehicleTypeSelect.value = '';
    lineInput.value = '';
    positionSelect.value = '';
    setParkedUI(false);
    showMessage('Vaga liberada com sucesso!', 'success');
});

// ─── Init ────────────────────────────────────────────────────────────────────
if (IS_OPERATOR) {
    // Hide the normal driver form, show operator section
    document.getElementById('driverForm').style.display = 'none';
    document.getElementById('parkedBanner').style.display = 'none';
    document.getElementById('operatorSection').style.display = 'block';
    initOperatorMode();
} else {
    createDriverGrid();
}

// ─── OPERATOR MODE ───────────────────────────────────────────────────────────
let opTargetSpot = null; // the spot the operator clicked

function initOperatorMode() {
    const grid = document.getElementById('operatorGrid');
    spotDefinitions.forEach(def => {
        const spot = document.createElement('div');
        spot.className = `spot spot-${def.type} empty`;
        spot.id = `op-spot-${def.id}`;
        spot.setAttribute('data-id', def.id);

        const idLabel = document.createElement('div');
        idLabel.className = 'spot-id';
        idLabel.textContent = def.id;
        spot.appendChild(idLabel);

        // Reserva spots are not clickable
        if (def.type === 'reserva') {
            grid.appendChild(spot);
            return;
        }

        spot.addEventListener('click', () => {
            if (spot.classList.contains('occupied')) {
                // Remove vehicle from this spot
                if (!confirm(`Remover veículo da vaga ${def.id}?`)) return;
                logEvent({ action: 'operator_vacated', operatorName: driverInfo.name, position: def.id });
                window.firebaseRemove(window.firebaseRef(window.firebaseDb, 'parkingState/' + def.id));
                opShowMessage(`Vaga ${def.id} liberada.`, 'success');
            } else {
                // Open modal to add vehicle
                opTargetSpot = def.id;
                document.getElementById('opModalSpotLabel').textContent = `Vaga: ${def.id}`;
                document.getElementById('opVehicleType').value = '';
                document.getElementById('opLineNumber').value = '';
                document.getElementById('opModalOverlay').classList.add('open');
                setTimeout(() => document.getElementById('opLineNumber').focus(), 100);
            }
        });

        grid.appendChild(spot);
    });
}

function updateOperatorSpot(position, data) {
    const spot = document.getElementById(`op-spot-${position}`);
    if (!spot) return;
    if (data) {
        spot.classList.add('occupied');
        spot.classList.remove('empty');
        spot.setAttribute('data-type', data.vehicleType);
        spot.querySelectorAll('.line-number').forEach(el => el.remove());
        const ln = document.createElement('div');
        ln.className = 'line-number';
        ln.textContent = data.line;
        spot.appendChild(ln);
    } else {
        spot.classList.remove('occupied');
        spot.classList.add('empty');
        spot.removeAttribute('data-type');
        spot.querySelectorAll('.line-number').forEach(el => el.remove());
    }
}

function closeOpModal() {
    document.getElementById('opModalOverlay').classList.remove('open');
    opTargetSpot = null;
}

function confirmOpAdd() {
    const vehicleType = document.getElementById('opVehicleType').value;
    const line = document.getElementById('opLineNumber').value.trim().toUpperCase();
    if (!vehicleType || !line) {
        alert('Selecione o tipo de veículo e informe a linha.');
        return;
    }
    if (!isValidLine(line)) {
        alert('Linha inválida! Use apenas os intervalos permitidos:\n401–432 · 101–103 · 201–204 · 301–305 · 801–804');
        return;
    }
    window.firebaseSet(window.firebaseRef(window.firebaseDb, 'parkingState/' + opTargetSpot), {
        line,
        vehicleType,
        cpf: driverInfo.cpf
    });
    logEvent({ action: 'operator_parked', operatorName: driverInfo.name, line, position: opTargetSpot, vehicleType });
    opShowMessage(`Veículo adicionado na vaga ${opTargetSpot} (Linha ${line}).`, 'success');
    closeOpModal();
}

function opShowMessage(msg, type) {
    const el = document.getElementById('opStatusMessage');
    el.textContent = msg;
    el.className = `toast show ${type}`;
    setTimeout(() => { el.className = 'toast'; }, 4000);
}

// Close modal on overlay click
document.getElementById('opModalOverlay').addEventListener('click', (e) => {
    if (e.target === document.getElementById('opModalOverlay')) closeOpModal();
});

// Operator updates are now handled by the main Firebase listener above
