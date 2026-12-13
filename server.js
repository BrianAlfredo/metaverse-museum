const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const fs = require('fs'); // NEW: File system to save data

const app = express();
app.use(cors());
app.use(express.static('public'));

const server = http.createServer(app);
const io = new Server(server, {
    cors: { origin: '*', methods: ['GET', 'POST'] }
});

const players = {};
let globalQuestions = [];

// NEW: Load saved questions from file on startup
const DATA_FILE = 'questions.json';
if (fs.existsSync(DATA_FILE)) {
    try {
        const data = fs.readFileSync(DATA_FILE, 'utf8');
        globalQuestions = JSON.parse(data);
        console.log(`Loaded ${globalQuestions.length} saved questions from file.`);
    } catch (e) {
        console.error("Error loading questions file:", e);
    }
}

// NEW: Function to save questions to file
function saveQuestionsToFile() {
    fs.writeFileSync(DATA_FILE, JSON.stringify(globalQuestions, null, 2), 'utf8');
}

io.on('connection', (socket) => {
    console.log('Player connected:', socket.id);

    socket.on('player-join', (data) => {
        players[socket.id] = {
            id: socket.id,
            name: data.name || 'Anonymous',
            x: data.x || 700,
            y: data.y || 400,
            facing: data.facing || 'down',
            walkFrame: data.walkFrame || 0,
            color: data.color || '#6a9eff',
            gender: data.gender || 'male'
        };
        
        socket.emit('players-update', players);
        socket.emit('sync-questions', globalQuestions); 
        
        socket.broadcast.emit('player-joined', players[socket.id]);
        console.log(`Player ${players[socket.id].name} joined. Total: ${Object.keys(players).length}`);
    });

    socket.on('player-move', (data) => {
        if (players[socket.id]) {
            players[socket.id].x = data.x;
            players[socket.id].y = data.y;
            players[socket.id].facing = data.facing;
            players[socket.id].walkFrame = data.walkFrame;
            socket.broadcast.emit('player-moved', {
                id: socket.id,
                x: data.x,
                y: data.y,
                facing: data.facing,
                walkFrame: data.walkFrame
            });
        }
    });

    socket.on('chat-message', (data) => {
        socket.broadcast.emit('chat-message', {
            name: data.name,
            text: data.text
        });
    });

    // ===== QUESTION SYNCING =====
    socket.on('add-question', (q) => {
        globalQuestions.push(q);
        saveQuestionsToFile(); // NEW: Save to file
        socket.broadcast.emit('sync-questions', globalQuestions);
        console.log(`New question added. Total: ${globalQuestions.length}`);
    });

    socket.on('edit-question', (data) => {
        if (data.index >= 0 && data.index < globalQuestions.length) {
            globalQuestions[data.index] = data.question;
            saveQuestionsToFile(); // NEW: Save to file
            socket.broadcast.emit('sync-questions', globalQuestions);
            console.log(`Question ${data.index} edited.`);
        }
    });

    socket.on('delete-question', (index) => {
        if (index >= 0 && index < globalQuestions.length) {
            globalQuestions.splice(index, 1);
            saveQuestionsToFile(); // NEW: Save to file
            socket.broadcast.emit('sync-questions', globalQuestions);
            console.log(`Question ${index} deleted. Total: ${globalQuestions.length}`);
        }
    });

    socket.on('disconnect', () => {
        if (players[socket.id]) {
            const name = players[socket.id].name;
            delete players[socket.id];
            io.emit('player-left', socket.id);
            console.log(`Player ${name} left. Total: ${Object.keys(players).length}`);
        }
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on port ${PORT}`);
});