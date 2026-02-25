let cplayer;
let wcount;
let bcount;
let oldr;
let oldc;
let end = false;
let bremovedc = 0;
let wremovedc = 0;
let alert_t = false;
let remove_m = false;
let positions;
let selected = false;
let active = [];

let ws = null;
let myPlayerNum = null;
let isConnected = false;
let messageIdCounter = 0;
let pendingMessages = new Map();
let reconnectAttempts = 0;
const MAX_RECONNECT_ATTEMPTS = 5;
const BASE_RECONNECT_DELAY = 2000;
const ACK_TIMEOUT = 5000;

let heartbeatInterval = null;
const HEARTBEAT_INTERVAL = 3000;

function generateMessageId() {
    return `msg_${Date.now()}_${messageIdCounter++}`;
}

async function connectToServer(serverAddress) {
    return new Promise((resolve, reject) => {
        try {
            console.log(`Attempting to connect to ${serverAddress}...`);
            
            ws = new WebSocket(serverAddress);

            ws.onopen = () => {
                console.log('Connected to server');
                isConnected = true;
                reconnectAttempts = 0;
                document.querySelector("input").value = "Újraindítás";

                startHeartbeat();
                
                updateConnectionStatus('Csatlakozva');
                resolve();
            };

            ws.onmessage = (event) => {
                handleServerMessage(event.data);
            };

            ws.onclose = () => {
                console.log('Disconnected from server');
                isConnected = false;
                stopHeartbeat();
                document.querySelector("input").value = "Csatlakozás";
                updateConnectionStatus('Kapcsolat megszakadt');

                if (reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
                    const delay = BASE_RECONNECT_DELAY * Math.pow(2, reconnectAttempts);
                    reconnectAttempts++;
                    
                    console.log(`Reconnecting in ${delay}ms...`);
                    updateConnectionStatus(`Újracsatlakozás ${delay/1000} mp múlva...`);
                    
                    setTimeout(() => {
                        connectToServer(serverAddress).catch(err => {
                            console.error('Reconnection failed:', err);
                        });
                    }, delay);
                }
            };

            ws.onerror = (error) => {
                console.error('WebSocket error:', error);
                reject(error);
            };

            setTimeout(() => {
                if (!isConnected) {
                    reject(new Error('Connection timeout'));
                }
            }, 10000);

        } catch (error) {
            reject(error);
        }
    });
}

function startHeartbeat() {
    stopHeartbeat();

    heartbeatInterval = setInterval(async () => {
        if (isConnected && ws && ws.readyState === WebSocket.OPEN) {
            try {
                const id = generateMessageId();
                await sendMessageWithAck({
                    type: 'heartbeat',
                    id: id,
                    timestamp: Date.now()
                });
            } catch (error) {
                console.error('Heartbeat failed:', error);
            }
        }
    }, HEARTBEAT_INTERVAL);
}

function stopHeartbeat() {
    if (heartbeatInterval) {
        clearInterval(heartbeatInterval);
        heartbeatInterval = null;
    }
}

function sendMessageWithAck(message) {
    return new Promise((resolve, reject) => {
        if (!isConnected || !ws || ws.readyState !== WebSocket.OPEN) {
            reject(new Error('Not connected to server'));
            return;
        }

        const messageId = message.id || generateMessageId();
        message.id = messageId;

        const timeoutId = setTimeout(() => {
            pendingMessages.delete(messageId);
            reject(new Error('ACK timeout - server did not respond'));
        }, ACK_TIMEOUT);

        pendingMessages.set(messageId, {
            resolve: resolve,
            reject: reject,
            timeout: timeoutId
        });

        try {
            ws.send(JSON.stringify(message));
            console.log('Sent:', message.type, messageId);
        } catch (error) {
            clearTimeout(timeoutId);
            pendingMessages.delete(messageId);
            reject(error);
        }
    });
}

function handleServerMessage(data) {
    try {
        const message = JSON.parse(data);
        console.log('Received:', message.type);

        switch (message.type) {
            case 'assign_player':
                myPlayerNum = message.playerNum;
                updatePlayerInfo(`${message.message}`);
                updateConnectionStatus('Várakozás ellenfélre...');
                break;

            case 'waiting':
                updateConnectionStatus(message.message);
                break;

            case 'state_update':
                updateGameState(message.state, message.mills, message.newMills);
                if (message.message) {
                    showNotification(message.message);
                }
                break;

            case 'ack':
                handleAck(message.id);
                break;

            case 'error':
                console.error('Server error:', message.message);
                if (message.id) {
                    handleError(message.id, message.message);
                } else {
                    showNotification(message.message);
                }
                break;

            case 'opponent_left':
                handleOpponentLeft(message.message);
                break;

            default:
                console.warn('Unknown message type:', message.type);
        }
    } catch (error) {
        console.error('Error handling server message:', error);
    }
}

function handleAck(messageId) {
    const pending = pendingMessages.get(messageId);
    if (pending) {
        clearTimeout(pending.timeout);
        pending.resolve();
        pendingMessages.delete(messageId);
    }
}

function handleError(messageId, errorMessage) {
    const pending = pendingMessages.get(messageId);
    if (pending) {
        clearTimeout(pending.timeout);
        pending.reject(new Error(errorMessage));
        pendingMessages.delete(messageId);
    }
    showNotification(errorMessage);
}

function handleOpponentLeft(message) {
    showNotification(message);
    updateConnectionStatus('Ellenfél kilépett - várunk új játékosra');
    end = true;
}

function updateGameState(state, mills, newMills) {
	r_highlights(); 
    remove_m = false;
    selected = false;
	
    positions = state.positions;
    cplayer = state.currentPlayer;
    wcount = state.wcount;
    bcount = state.bcount;
    wremovedc = state.wremovedc;
    bremovedc = state.bremovedc;
    alert_t = state.alert_t;
    end = state.end;
	positions = state.positions;
    cplayer = state.currentPlayer;
    active = state.active || [];

    updateBoard();
    updatePlayerDisplay();

    if (mills && mills.length > 0) {
        highlightMills(mills);
    }

    if (newMills && newMills.length > 0 && state.millPlayer === myPlayerNum) {
        enableRemovalMode();
    }

    if (state.end) {
        const winnerText = state.winner === 1 ? '1. Játékos ⚪' : '2. Játékos ⚫';
        setTimeout(() => {
            alert(`${winnerText} a nyertes!`);
            enableInput();
        }, 200);
    }
}

function updateBoard() {
    const table = document.querySelector("table");
    if (!table) return;

    for (let r = 0; r < positions.length; r++) {
        for (let c = 0; c < positions[r].length; c++) {
            const cell = table.rows[r]?.cells[c];
            if (!cell) continue;

            const value = positions[r][c];
            
            if (value === 2 || value === 5 || value === 7) {

                cell.innerHTML = '';
                cell.className = '';

                if (value === 2) {
                    const circle = document.createElement("img");
                    circle.src = "circle.png";
                    circle.className = "circle";
                    cell.appendChild(circle);
                } else if (value === 5) {
                    const piece = document.createElement("img");
                    piece.className = "piece";
                    piece.src = "white.png";
                    cell.appendChild(piece);
                } else if (value === 7) {
                    const piece = document.createElement("img");
                    piece.className = "piece";
                    piece.src = "black.png";
                    cell.appendChild(piece);
                }
            }
        }
    }
}

function updatePlayerDisplay() {
    const ptextElement = document.getElementById("ptext");
    const egyElement = document.getElementById("egy");
    const kettoElement = document.getElementById("ketto");

    if (ptextElement) {
        const playerText = cplayer === 1 ? "1. Játékos: ⚪" : "2. Játékos: ⚫";
        const turnIndicator = cplayer === myPlayerNum ? " (TE)" : " (Ellenfél)";
        ptextElement.innerText = playerText + turnIndicator;
    }

    if (egyElement) {
        if (!alert_t) {
            egyElement.innerText = "1. Lerakható ⚪ még: " + (9 - wcount);
        } else {
            egyElement.innerText = "1. Hátralévő ⚪ bábuk: " + wcount;
        }
    }

    if (kettoElement) {
        if (!alert_t) {
            kettoElement.innerText = "2. Lerakható ⚫ még: " + (9 - bcount);
        } else {
            kettoElement.innerText = "2. Hátralévő ⚫ bábuk: " + bcount;
        }
    }
}

function highlightMills(mills) {
    const cells = document.querySelectorAll(".mill");
    cells.forEach(cell => cell.classList.remove("mill"));

    mills.forEach(mill => {
        mill.forEach(([row, col]) => {
            const cell = document.querySelector("table").rows[row]?.cells[col];
            if (cell) {
                cell.classList.add("mill");
            }
        });
    });
}

function enableRemovalMode() {
    remove_m = true;
    const cells = document.querySelectorAll("td");
    const opponentValue = myPlayerNum === 1 ? 7 : 5;

    let removable = false;

    for (let i = 0; i < cells.length; i++) {
        const cell = cells[i];
        const row = cell.parentNode.rowIndex;
        const col = cell.cellIndex;
        const value = positions[row][col];

        if (value === opponentValue && !cell.classList.contains("mill")) {
            cell.classList.add("remove");
            removable = true;
        }
    }

    if (!removable) {
        for (let i = 0; i < cells.length; i++) {
            const cell = cells[i];
            const row = cell.parentNode.rowIndex;
            const col = cell.cellIndex;

            if (positions[row][col] === opponentValue) {
                cell.classList.remove("mill");
                cell.classList.add("remove");
            }
        }
    }
}

async function place(cell) {
    if (cplayer !== myPlayerNum) {
        showNotification('Nem te következel!');
        return;
    }

    if (cell.querySelector(".piece")) return;

    const row = cell.parentNode.rowIndex;
    const col = cell.cellIndex;

    if (positions[row][col] !== 2) return;

    try {
        disableInput();

        await sendMessageWithAck({
            type: 'place',
            row: row,
            col: col,
            id: generateMessageId()
        });
		
		enableInput();

    } catch (error) {
        console.error('Place failed:', error);
        showNotification('Lépés sikertelen: ' + error.message);
        enableInput();
    }
}

async function move(cell) {
    if (cplayer !== myPlayerNum) {
        showNotification('Nem te következel!');
        return;
    }

    const row = cell.parentNode.rowIndex;
    const col = cell.cellIndex;
    const pcs = (myPlayerNum === 1) ? wcount : bcount;

    const myPieceValue = myPlayerNum === 1 ? 5 : 7;

    if (positions[row][col] === myPieceValue) {
        if (selected) {
            r_highlights();
        }

		enableInput();

        highlight2(cell);
       
        if (pcs <= 3) {
            highlight4();
        } else {
            highlight(row, col);
        }
       
        selected = true;
        oldr = row;
        oldc = col;
    }
    else if (selected && cell.classList.contains("highlight")) {
        try {
            disableInput();

            await sendMessageWithAck({
                type: 'move',
                oldRow: oldr,
                oldCol: oldc,
                newRow: row,
                newCol: col,
                id: generateMessageId()
            });

            selected = false;
            r_highlights();
            
        } catch (error) {
            console.error('Move failed:', error);
            showNotification('Lépés sikertelen: ' + error.message);
            enableInput();
        }
    }
}

async function removeOpponentPiece(cell) {
    if (!remove_m) return;
    if (!cell.classList.contains("remove")) return;

    const row = cell.parentNode.rowIndex;
    const col = cell.cellIndex;

    try {
        disableInput();

        await sendMessageWithAck({
            type: 'remove',
            row: row,
            col: col,
            id: generateMessageId()
        });

        remove_m = false;
        const removeCells = document.querySelectorAll(".remove");
        removeCells.forEach(c => c.classList.remove("remove"));
        
        enableInput();
        
    } catch (error) {
        console.error('Remove failed:', error);
        showNotification('Levétel sikertelen: ' + error.message);
        enableInput();
    }
}

function highlight4() {
    const cells = document.querySelectorAll("td");
   
    for (let i = 0; i < cells.length; i++) {
        const row = cells[i].parentNode.rowIndex;
        const col = cells[i].cellIndex;
       
        if (positions[row][col] === 2) {
            cells[i].classList.add("highlight");
        }
    }
}

function highlight2(c) {
    c.classList.add("selected");
}

function r_highlights() {
    const cells = document.querySelectorAll("td");

    for (let i = 0; i < cells.length; i++) {
        cells[i].classList.remove("highlight");
        cells[i].classList.remove("selected");
    }
}

function highlight(r, c) {
    const directions = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1]
    ];

    for (let i = 0; i < directions.length; i++) {
        let row = r;
        let col = c;
        let empty = false;

        while (true) {
            row += directions[i][0];
            col += directions[i][1];

            if (row < 0 || row >= positions.length || col < 0 || col >= positions[row].length) break;

            const cell = document.querySelector("table").rows[row].cells[col];
            const value = positions[row][col];

            if (value === 5 || value === 7) break;
            if (value === 0) break;

            if (value === 2 && !empty) {
                cell.classList.add("highlight");
                empty = true;
            }

            if (value === 2 && empty) {
                break;
            }
        }
    }
}

function disableInput() {
    document.body.style.pointerEvents = 'none';
}

function enableInput() {
    document.body.style.pointerEvents = 'auto';
}

function updateConnectionStatus(message) {
    const ptextElement = document.getElementById("ptext");
    if (ptextElement) {
        ptextElement.innerText = message;
    }
}

function updatePlayerInfo(message) {
    const ptextElement = document.getElementById("ptext");
    if (ptextElement) {
        ptextElement.innerText = message;
    }
}

function showNotification(message) {
    const ptextElement = document.getElementById("ptext");
    if (ptextElement) {
        const originalText = ptextElement.innerText;
        ptextElement.innerText = message;
        setTimeout(() => {
            updatePlayerDisplay();
        }, 2000);
    }
}

function generate() {
	enableInput();
    positions = [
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
    ];

    alert_t = false;
    end = false;
    remove_m = false;
    cplayer = 1;
    wcount = 0;
    bcount = 0;
    wremovedc = 0;
    bremovedc = 0;
    active = [];
    selected = false;

    const board = document.querySelector("table");
    board.innerHTML = "";
    
    document.querySelector("input").value = "Csatlakozás"
    document.getElementById("ptext").innerText = "Nincs csatlakozva";
    document.getElementById("egy").innerText = "1. Lerakható ⚪ még: 9";
    document.getElementById("ketto").innerText = "2. Lerakható ⚫ még: 9";

    const tableTemplate = [
        [0, 2, 2, 2, 2, 0, 2, 2, 2, 2, 0],
        [1, 4, 4, 4, 4, 1, 4, 4, 4, 4, 1],
        [1, 4, 0, 2, 2, 0, 2, 2, 0, 4, 1],
        [1, 4, 1, 4, 4, 1, 4, 4, 1, 4, 1],
        [1, 4, 1, 4, 0, 0, 0, 4, 1, 4, 1],
        [0, 2, 0, 2, 0, 4, 0, 2, 0, 2, 0],
    ];

    gen_table(board, tableTemplate);
}

async function promptForServerAddress() {
    const defaultAddress = 'localhost:3210';
    const serverAddress = prompt('Add meg a szerver címét (pl.: 192.168.1.100:3210):', defaultAddress);
    
    if (!serverAddress) {
        updateConnectionStatus('Kapcsolódás megszakítva');
        return;
    }
    
    const fullAddress = `ws://${serverAddress}`;
    
    try {
        updateConnectionStatus('Csatlakozás...');
        await connectToServer(fullAddress);
    } catch (error) {
        console.error('Connection failed:', error);
        updateConnectionStatus('Kapcsolódás sikertelen: ' + error.message);
        
        setTimeout(() => {
            const retry = confirm('Újra próbálod?');
            if (retry) {
                promptForServerAddress();
            }
        }, 1000);
    }
}

function gen_table(board, table) {
    for (let i = 0; i < 11; i++) {
        const row = document.createElement("tr");

        let rowData = [];
        if (i < 6) { rowData = table[i]; }
        else { rowData = table[11 - i - 1]; }

        for (let j = 0; j < 11; j++) {
            const cell = document.createElement("td");
            const content = rowData[j];

            if (content === 0) {
                const circle = document.createElement("img");
                circle.src = "circle.png";
                circle.className = "circle";
                cell.appendChild(circle);
                
                cell.addEventListener("click", function() {
                    if (remove_m) {
                        removeOpponentPiece(cell);
                    }
                    else if (!alert_t && !remove_m) {
                        place(cell);
                    }
                    else if ((wcount >= 2 || bcount >= 2) && !remove_m && alert_t && !end) {
                        move(cell);
                    }
                });
            } else if (content === 1) {
                const line = document.createElement("img");
                line.src = "horizontal-line.png";
                line.className = "line";
                cell.appendChild(line);
            } else if (content === 2) {
                const line = document.createElement("img");
                line.src = "vertical-line.png";
                line.className = "line";
                cell.appendChild(line);
            }

            row.appendChild(cell);
        }

        board.appendChild(row);
        }
    }
	
	async function requestRestart() {
        if (!isConnected) {
            generate(); 
            return;
        }

        try {
            await sendMessageWithAck({
                type: 'restart',
                id: generateMessageId()
            });
        } catch (error) {
            console.error('Restart failed:', error);
        }
    }
	
	async function handleRestartClick() {
        if (isConnected && ws && ws.readyState === WebSocket.OPEN) {
            try {
                await sendMessageWithAck({
                    type: 'restart',
                    id: generateMessageId()
                });
            } catch (error) {
                console.error('Restart request failed:', error);
                promptForServerAddress();
            }
        } else {
            generate();
            promptForServerAddress();
        }
    }

generate();