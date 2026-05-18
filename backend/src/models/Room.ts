export interface Room {
  id: string;
  name: string;
  ownerId: string;
  hostId: string; // Current host (can be transferred)
  participants: string[]; // User IDs
  bookId?: string;
  currentPage?: number;
  isClosed?: boolean;
}

export interface OnlineUser {
  socketId: string;
  userId: string;
  username: string;
  roomId: string;
}

// In-memory store for Phase 3
export const rooms: Room[] = [];
export const onlineUsers: OnlineUser[] = [];
