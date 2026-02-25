const WebSocket = require('ws');
const http = require('http');

const PORT = 3210;
const HEARTBEAT_INTERVAL = 5000;
const HEARTBEAT_TIMEOUT = 15000;

let clients = [];
let gameState = null;
const server = http.createServer();
const wss = new WebSocket.Server({ server });

function initializeGameState() {
    return {
        positions: [
            [2, 1, 1, 1, 1, 2, 1, 1, 1, 1, 2],
            [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
            [1, 0, 2, 1, 1, 2, 1, 1, 2, 0, 1],
            [1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1],
            [1, 0, 1, 0, 2, 2, 2, 0, 1, 0, 1],
            [2, 1, 2, 1, 2, 0, 2, 1, 2, 1, 2],
            [1, 0, 1, 0, 2, 2, 2, 0, 1, 0, 1],
            [1, 0, 1, 0, 0, 1, 0, 0, 1, 0, 1],
            [1, 0, 2, 1, 1, 2, 1, 1, 2, 0, 1],
            [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
            [2, 1, 1, 1, 1, 2, 1, 1, 1, 1, 2],
        ],
        currentPlayer: 1,
        wcount: 0,
        bcount: 0,
        wremovedc: 0,
        bremovedc: 0,
        alert_t: false,
        end: false,
        active: []
    };
}

function sendMessage(client, message) {
    if (client.readyState === WebSocket.OPEN) {
        client.send(JSON.stringify(message));
    }
}

function broadcast(message, excludeClient = null) {
    clients.forEach(client => {
        if (client.ws !== excludeClient && client.ws.readyState === WebSocket.OPEN) {
            sendMessage(client.ws, message);
        }
    });
}

function isValidPlacement(row, col) {
    return gameState.positions[row] && 
           gameState.positions[row][col] === 2;
}

function isValidMove(oldRow, oldCol, newRow, newCol, playerNum) {
    const playerValue = playerNum === 1 ? 5 : 7;

    if (gameState.positions[oldRow][oldCol] !== playerValue) {
        return false;
    }

    if (gameState.positions[newRow][newCol] !== 2) {
        return false;
    }
    
    const pieceCount = playerNum === 1 ? 
        (9 - gameState.wremovedc) : (9 - gameState.bremovedc);
    
    if (gameState.alert_t && pieceCount <= 3) {
        return true;
    }
    
    return isAdjacent(oldRow, oldCol, newRow, newCol);
}

function isAdjacent(r1, c1, r2, c2) {
    const rowDiff = Math.abs(r1 - r2);
    const colDiff = Math.abs(c1 - c2);
    
    if (r1 !== r2 && c1 !== c2) return false;
    
    if (r1 === r2) {
        const start = Math.min(c1, c2);
        const end = Math.max(c1, c2);
        for (let c = start + 1; c < end; c++) {
            if (gameState.positions[r1][c] === 0) return false;
        }
    } else {
        const start = Math.min(r1, r2);
        const end = Math.max(r1, r2);
        for (let r = start + 1; r < end; r++) {
            if (gameState.positions[r][c1] === 0) return false;
        }
    }
    
    return true;
}

function checkMills() {
    const millPositions = [
        [[0, 0], [5, 0], [10, 0]],
        [[0, 5], [5, 5], [10, 5]],
        [[0, 0], [0, 5], [0, 10]],
        [[0, 10], [5, 10], [10, 10]],
        [[2, 2], [2, 5], [2, 8]],
        [[4, 4], [4, 5], [4, 6]],
        [[5, 0], [5, 2], [5, 4]],
        [[5, 6], [5, 8], [5, 10]],
        [[6, 4], [6, 5], [6, 6]],
        [[8, 2], [8, 5], [8, 8]],
        [[2, 2], [5, 2], [8, 2]],
        [[2, 8], [5, 8], [8, 8]],
        [[10, 0], [10, 5], [10, 10]],
        [[4, 6], [5, 6], [6, 6]],
        [[4, 4], [5, 4], [6, 4]],
        [[0, 5], [2, 5], [4, 5]],
        [[6, 5], [8, 5], [10, 5]]
    ];

    let newMills = [];
    let allMills = [];

    for (let mill of millPositions) {
        const [a, b, c] = mill;
        const [r1, c1] = a;
        const [r2, c2] = b;
        const [r3, c3] = c;

        const val1 = gameState.positions[r1][c1];
        const val2 = gameState.positions[r2][c2];
        const val3 = gameState.positions[r3][c3];

        if (val1 === val2 && val2 === val3 && (val1 === 5 || val1 === 7)) {
            allMills.push(mill);
            
            let isNew = true;
            for (let activeMill of gameState.active) {
                if (compareMills(activeMill, mill)) {
                    isNew = false;
                    break;
                }
            }
            
            if (isNew) {
                newMills.push(mill);
            }
        }
    }

    gameState.active = allMills;
    return { newMills, allMills };
}

function compareMills(mill1, mill2) {
    const normalize = (mill) => {
        return mill.map(cell => `${cell[0]},${cell[1]}`).sort().join(';');
    };
    return normalize(mill1) === normalize(mill2);
}

wss.on('connection', (ws, req) => {
    console.log('New connection attempt from:', req.socket.remoteAddress);

    if (clients.length >= 2) {
        console.log('Rejecting connection: Maximum 2 players allowed');
        sendMessage(ws, {
            type: 'error',
            message: 'Game is full. Maximum 2 players allowed.'
        });
        ws.close();
        return;
    }

    const playerNum = clients.length + 1;
    
    const client = {
        ws: ws,
        playerNum: playerNum,
        lastHeartbeat: Date.now(),
        heartbeatInterval: setInterval(() => {
            const now = Date.now();
            if (now - client.lastHeartbeat > HEARTBEAT_TIMEOUT) {
                console.log(`Player ${playerNum} heartbeat timeout - disconnecting`);
                clearInterval(client.heartbeatInterval);
                handleDisconnect(client);
            }
        }, HEARTBEAT_INTERVAL)
    };

    clients.push(client);
    console.log(`Player ${playerNum} connected. Total players: ${clients.length}`);

    sendMessage(ws, {
        type: 'assign_player',
        playerNum: playerNum,
        message: `Te vagy a ${playerNum}. játékos (${playerNum === 1 ? '⚪' : '⚫'})`
    });

    if (clients.length === 2) {
        gameState = initializeGameState();
        console.log('Both players connected. Game initialized.');
        
        broadcast({
            type: 'state_update',
            state: gameState,
            message: 'Mindkét játékos csatlakozott. Játék kezdődik!'
        });
    } else {
        sendMessage(ws, {
            type: 'waiting',
            message: 'Várakozás a másik játékosra...'
        });
    }

    ws.on('message', (data) => {
        try {
            const message = JSON.parse(data);
            console.log(`Received from Player ${playerNum}:`, message.type);

            client.lastHeartbeat = Date.now();

            switch (message.type) {
                case 'heartbeat':
                    sendMessage(ws, {
                        type: 'ack',
                        id: message.id,
                        timestamp: Date.now()
                    });
                    break;

                case 'place':
                    handlePlace(client, message);
                    break;

                case 'move':
                    handleMove(client, message);
                    break;

                case 'remove':
                    handleRemove(client, message);
                    break;
				case 'restart':
					console.log(`Player ${playerNum} requested a restart.`);
					
					gameState = initializeGameState();
					
					sendMessage(ws, {
						type: 'ack',
						id: message.id
					});

					broadcast({
						type: 'state_update',
						state: gameState,
						message: 'A játék újraindult!'
					});
					break;

                default:
                    sendMessage(ws, {
                        type: 'error',
                        id: message.id,
                        message: 'Valami óriási baj van'
                    });
            }
        } catch (error) {
            console.error('Error processing message:', error);
            sendMessage(ws, {
                type: 'error',
                message: 'Valami óriási baj van'
            });
        }
    });

    ws.on('close', () => {
        console.log(`Player ${playerNum} disconnected`);
        handleDisconnect(client);
    });

    ws.on('error', (error) => {
        console.error(`Player ${playerNum} error:`, error);
    });
});

function handlePlace(client, message) {
    const { row, col, id } = message;

    if (gameState.currentPlayer !== client.playerNum) {
        sendMessage(client.ws, {
            type: 'error',
            id: id,
            message: 'Nem te jössz'
        });
        return;
    }

    if (gameState.alert_t) {
        sendMessage(client.ws, {
            type: 'error',
            id: id,
            message: 'A lerakási fázis véget ért'
        });
        return;
    }

    if (!isValidPlacement(row, col)) {
        sendMessage(client.ws, {
            type: 'error',
            id: id,
            message: 'Érvénytelen pozíció'
        });
        return;
    }

    const pieceValue = client.playerNum === 1 ? 5 : 7;
    gameState.positions[row][col] = pieceValue;

    if (client.playerNum === 1) {
        gameState.wcount++;
    } else {
        gameState.bcount++;
    }

    if (gameState.wcount >= 9 && gameState.bcount >= 9) {
        gameState.alert_t = true;
        gameState.wcount = 9 - gameState.wremovedc;
        gameState.bcount = 9 - gameState.bremovedc;
    }

    const { newMills, allMills } = checkMills();

    if (newMills.length > 0) {
        gameState.millFormed = true;
        gameState.millPlayer = client.playerNum;
    } else {
        gameState.currentPlayer = gameState.currentPlayer === 1 ? 2 : 1;
        gameState.millFormed = false;
    }

    sendMessage(client.ws, {
        type: 'ack',
        id: id
    });

    broadcast({
        type: 'state_update',
        state: gameState,
        mills: allMills,
        newMills: newMills
    });
}

function handleMove(client, message) {
    const { oldRow, oldCol, newRow, newCol, id } = message;

    if (gameState.currentPlayer !== client.playerNum) {
        sendMessage(client.ws, {
            type: 'error',
            id: id,
            message: 'Nem te jössz'
        });
        return;
    }

    if (!gameState.alert_t) {
        sendMessage(client.ws, {
            type: 'error',
            id: id,
            message: 'Még a lerakási fázisban vagy'
        });
        return;
    }

    if (!isValidMove(oldRow, oldCol, newRow, newCol, client.playerNum)) {
        sendMessage(client.ws, {
            type: 'error',
            id: id,
            message: 'Érvénytelen lépés'
        });
        return;
    }

    const pieceValue = gameState.positions[oldRow][oldCol];
    gameState.positions[newRow][newCol] = pieceValue;
    gameState.positions[oldRow][oldCol] = 2;

    const { newMills, allMills } = checkMills();

    if (newMills.length > 0) {
        gameState.millFormed = true;
        gameState.millPlayer = client.playerNum;
    } else {
        gameState.currentPlayer = gameState.currentPlayer === 1 ? 2 : 1;
        gameState.millFormed = false;
    }

    sendMessage(client.ws, {
        type: 'ack',
        id: id
    });

    broadcast({
        type: 'state_update',
        state: gameState,
        mills: allMills,
        newMills: newMills
    });
}

function handleRemove(client, message) {
    const { row, col, id } = message;

    if (!gameState.millFormed || gameState.millPlayer !== client.playerNum) {
        sendMessage(client.ws, {
            type: 'error',
            id: id,
            message: 'Nincs jogod bábut levenni'
        });
        return;
    }

    const opponentValue = client.playerNum === 1 ? 7 : 5;
    if (gameState.positions[row][col] !== opponentValue) {
        sendMessage(client.ws, {
            type: 'error',
            id: id,
            message: 'Csak ellenfél bábját veheted le'
        });
        return;
    }

    gameState.positions[row][col] = 2;

    if (client.playerNum === 1) {
        gameState.bremovedc++;
        if (gameState.alert_t) {
            gameState.bcount = 9 - gameState.bremovedc;
            if (gameState.bcount < 3) {
                gameState.end = true;
                gameState.winner = 1;
            }
        }
    } else {
        gameState.wremovedc++;
        if (gameState.alert_t) {
            gameState.wcount = 9 - gameState.wremovedc;
            if (gameState.wcount < 3) {
                gameState.end = true;
                gameState.winner = 2;
            }
        }
    }

    gameState.currentPlayer = gameState.currentPlayer === 1 ? 2 : 1;
    gameState.millFormed = false;
    gameState.millPlayer = null;

    sendMessage(client.ws, {
        type: 'ack',
        id: id
    });

    broadcast({
        type: 'state_update',
        state: gameState
    });
}

function handleDisconnect(client) {
    if (client.heartbeatInterval) {
        clearInterval(client.heartbeatInterval);
    }

    const index = clients.indexOf(client);
    if (index > -1) {
        clients.splice(index, 1);
    }

    broadcast({
        type: 'opponent_left',
        message: 'Az ellenfél kilépett a játékból'
    }, client.ws);

    if (gameState) {
        gameState = null;
    }

    console.log(`Player ${client.playerNum} removed. Remaining players: ${clients.length}`);
}

server.listen(PORT, '0.0.0.0', () => {
    console.log(`localhost:${PORT}`);
});

server.on('error', (error) => {
    console.error('Server error:', error);
});

process.on('SIGINT', () => {
    clients.forEach(client => {
        if (client.heartbeatInterval) {
            clearInterval(client.heartbeatInterval);
        }
        client.ws.close();
    });
    server.close(() => {
        console.log('Server stopped.');
        process.exit(0);
    });
});
