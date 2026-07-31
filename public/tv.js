// Firebase SDK handles realtime updates

const parkingGrid = document.getElementById('parkingGrid');
const timeDisplay = document.getElementById('timeDisplay');

function createGrid() {
    spotDefinitions.forEach(def => {
        const spot = document.createElement('div');
        spot.className = `spot spot-${def.type}`;
        spot.id = `spot-${def.id}`;
        spot.setAttribute('data-id', def.id);
        
        // Background text with the spot ID so drivers know where to park
        const spotIdLabel = document.createElement('div');
        spotIdLabel.className = 'spot-id';
        spotIdLabel.textContent = def.id;
        
        spot.appendChild(spotIdLabel);
        parkingGrid.appendChild(spot);
    });
}

function updateSpot(position, data) {
    const spot = document.getElementById(`spot-${position}`);
    if (!spot) return;

    if (data) {
        // Occupied
        spot.classList.add('occupied');
        spot.setAttribute('data-type', data.vehicleType); // onibus, micro, van
        
        // Remove existing info if any
        const existingInfo = spot.querySelectorAll('.line-number');
        existingInfo.forEach(el => el.remove());

        const lineNumber = document.createElement('div');
        lineNumber.className = 'line-number';
        lineNumber.textContent = data.line;

        spot.appendChild(lineNumber);
    } else {
        // Vacated
        spot.classList.remove('occupied');
        spot.removeAttribute('data-type');
        
        // Remove line info
        const existingInfo = spot.querySelectorAll('.line-number');
        existingInfo.forEach(el => el.remove());
    }
}

// Generate QR Code dynamically pointing to the local IP
const loginUrl = window.location.origin + '/login.html';
new QRCode(document.getElementById("qrcode"), {
    text: loginUrl,
    width: 180,
    height: 180,
});

// Initialize Firebase listener
setTimeout(() => {
    const parkingRef = window.firebaseRef(window.firebaseDb, 'parkingState');
    window.firebaseOnValue(parkingRef, (snapshot) => {
        const state = snapshot.val() || {};
        // Clear all spots first
        spotDefinitions.forEach(def => {
            updateSpot(def.id, state[def.id] || null);
        });
    });
}, 500);

const dateDisplay = document.getElementById('dateDisplay');
setInterval(() => {
    const now = new Date();
    timeDisplay.textContent = now.toLocaleTimeString('pt-BR');
    if (dateDisplay) {
        dateDisplay.textContent = now.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' });
    }
}, 1000);

createGrid();
