import { Request, Response } from 'express';
import { rooms, Room } from '../models/Room';
import { v4 as uuidv4 } from 'uuid';

export const getRooms = (req: Request, res: Response) => {
  res.json(rooms.filter(r => !r.isClosed));
};

export const createRoom = (req: Request, res: Response) => {
  const { name, bookId } = req.body;
  const user = (req as any).user;

  if (!name) {
    return res.status(400).json({ message: 'Room name is required' });
  }

  const newRoom: Room = {
    id: uuidv4(),
    name,
    ownerId: user?.id || 'anonymous',
    hostId: user?.id || 'anonymous',
    participants: user ? [user.id] : [],
    bookId: bookId || undefined,
    currentPage: bookId ? 1 : undefined
  };

  rooms.push(newRoom);
  res.status(201).json(newRoom);
};

export const getRoomById = (req: Request, res: Response) => {
  const { id } = req.params;
  const room = rooms.find(r => r.id === id);

  if (!room) {
    return res.status(404).json({ message: 'Room not found' });
  }

  res.json(room);
};

export const joinRoom = (req: Request, res: Response) => {
  const { id } = req.params;
  const user = (req as any).user;
  const room = rooms.find(r => r.id === id);

  if (!room) {
    return res.status(404).json({ message: 'Room not found' });
  }

  if (user && !room.participants.includes(user.id)) {
    room.participants.push(user.id);
  }

  res.json(room);
};

export const closeRoom = (req: Request, res: Response) => {
  const { id } = req.params;
  const user = (req as any).user;
  const roomIndex = rooms.findIndex(r => r.id === id);

  if (roomIndex === -1) {
    return res.status(404).json({ message: 'Room not found' });
  }

  const room = rooms[roomIndex];

  if (user && room.ownerId !== 'anonymous' && room.ownerId !== user.id) {
    return res.status(403).json({ message: 'Only the room owner can close the room' });
  }

  rooms.splice(roomIndex, 1);

  res.json({ message: 'Room closed and deleted successfully' });
};
