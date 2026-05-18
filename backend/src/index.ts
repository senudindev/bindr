import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import connectDB from './config/db';
import authRoutes from './routes/authRoutes';
import multimediaRoutes from './routes/multimediaRoutes';
import roomRoutes from './routes/roomRoutes';
import { rooms, onlineUsers } from './models/Room';

dotenv.config();

// Connect to Database
connectDB();

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    methods: ["GET", "POST"]
  }
});

app.use(helmet());
app.use(cors());
app.use(express.json());

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/multimedia', multimediaRoutes);
app.use('/api/rooms', roomRoutes);

app.get('/', (req, res) => {
  res.send('Bindr API is running...');
});

const getOnlineUsersForRoom = (roomId: string) =>
  onlineUsers
    .filter(u => u.roomId === roomId)
    .map(u => ({ userId: u.userId, username: u.username }));

io.on('connection', (socket) => {
  console.log('A user connected:', socket.id);

  socket.on('join-room', (data: { roomId: string; userId: string; username: string }) => {
    const { roomId, userId, username } = data;
    socket.join(roomId);

    const existing = onlineUsers.findIndex(u => u.userId === userId && u.roomId === roomId);
    if (existing !== -1) {
      onlineUsers[existing].socketId = socket.id;
    } else {
      onlineUsers.push({ socketId: socket.id, userId, username, roomId });
    }

    const room = rooms.find(r => r.id === roomId);
    if (room) {
      if (!room.participants.includes(userId)) {
        room.participants.push(userId);
      }
      io.to(roomId).emit('room-updated', room);
      socket.emit('room-state', {
        currentPage: room.currentPage || 1,
        bookId: room.bookId,
        hostId: room.hostId,
      });
    }

    io.to(roomId).emit('presence-update', getOnlineUsersForRoom(roomId));
  });

  socket.on('page-change', (data: { roomId: string; pageNumber: number }) => {
    const room = rooms.find(r => r.id === data.roomId);
    if (room) {
      room.currentPage = data.pageNumber;
    }
    socket.to(data.roomId).emit('page-updated', data.pageNumber);
  });

  socket.on('close-room', (roomId: string) => {
    const room = rooms.find(r => r.id === roomId);
    if (room) {
      room.isClosed = true;
    }
    io.to(roomId).emit('room-closed');
  });

  socket.on('transfer-host', (data: { roomId: string; newHostId: string }) => {
    const room = rooms.find(r => r.id === data.roomId);
    if (room) {
      room.hostId = data.newHostId;
      io.to(data.roomId).emit('host-changed', data.newHostId);
    }
  });

  socket.on('chat-message', (data: { roomId: string; userId: string; username: string; message: string }) => {
    io.to(data.roomId).emit('new-message', {
      userId: data.userId,
      username: data.username,
      message: data.message,
      timestamp: Date.now(),
    });
  });

  socket.on('play-audio', (data) => {
    io.emit('start-playback', data);
  });

  socket.on('disconnect', () => {
    const idx = onlineUsers.findIndex(u => u.socketId === socket.id);
    if (idx !== -1) {
      const { roomId } = onlineUsers[idx];
      onlineUsers.splice(idx, 1);
      io.to(roomId).emit('presence-update', getOnlineUsersForRoom(roomId));
    }
  });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
