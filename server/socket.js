const db = require('./db');

function setupSocket(io) {
    io.on('connection', (socket) => {
        console.log('A user connected:', socket.id);

        // Send the current parking state to the newly connected client
        socket.emit('initialState', db.getParkingState());

        // When a driver selects a position
        socket.on('updatePosition', (data) => {
            const { position, line, vehicleType, cpf } = data;
            
            // Check if driver is already parked somewhere else
            const currentState = db.getParkingState();
            Object.keys(currentState).forEach(pos => {
                if (currentState[pos].cpf === cpf && pos !== position) {
                    db.vacateParkingPosition(pos);
                    io.emit('positionVacated', pos);
                }
            });

            // Update state
            db.updateParkingPosition(position, { line, vehicleType, cpf });
            console.log(`Position ${position} occupied by ${line} (${vehicleType}) - Driver: ${cpf}`);

            // Broadcast the update
            io.emit('positionUpdated', { position, line, vehicleType, cpf });
        });

        // When a driver vacates a position
        socket.on('vacatePosition', (position) => {
            db.vacateParkingPosition(position);
            console.log(`Position ${position} vacated`);
            io.emit('positionVacated', position);
        });

        socket.on('disconnect', () => {
            console.log('User disconnected:', socket.id);
        });
    });
}

module.exports = { setupSocket };
