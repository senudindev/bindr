import { apiRequest } from './api';

export interface Room {
  id: string;
  name: string;
  ownerId: string;
  hostId: string;
  participants: string[];
  bookId?: string;
  currentPage?: number;
  isClosed?: boolean;
}

export const roomService = {
  getRooms: async (token: string) => {
    return apiRequest<Room[]>('/rooms', { token });
  },

  createRoom: async (name: string, token: string, bookId?: string) => {
    return apiRequest<Room>('/rooms', {
      method: 'POST',
      body: JSON.stringify({ name, bookId }),
      token,
    });
  },

  getRoom: async (id: string, token: string) => {
    return apiRequest<Room>(`/rooms/${id}`, { token });
  },

  joinRoom: async (id: string, token: string) => {
    return apiRequest<Room>(`/rooms/${id}/join`, {
      method: 'POST',
      token,
    });
  },

  closeRoom: async (id: string, token: string) => {
    return apiRequest<{ message: string }>(`/rooms/${id}`, {
      method: 'DELETE',
      token,
    });
  },
};
