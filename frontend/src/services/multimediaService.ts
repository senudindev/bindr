import { apiRequest } from "./api";

export type MultimediaItem = {
  _id: string;
  title: string;
  driveFileId: string;
  mimeType: string;
  size?: number;
  originalFileName?: string;
  createdAt: string;
};

export type UploadUrlResponse = {
  uploadUrl: string;
};

export type SaveMultimediaPayload = {
  title: string;
  driveFileId: string;
  mimeType: string;
  size?: number;
  originalFileName?: string;
};

export const getUploadUrl = (payload: { fileName: string; mimeType: string }, token: string) =>
  apiRequest<UploadUrlResponse>("/multimedia/upload-url", {
    method: "POST",
    body: JSON.stringify(payload),
    token,
  });

export const saveMultimedia = (payload: SaveMultimediaPayload, token: string) =>
  apiRequest<MultimediaItem>("/multimedia/save", {
    method: "POST",
    body: JSON.stringify(payload),
    token,
  });

export const listMultimedia = (token: string) =>
  apiRequest<MultimediaItem[]>("/multimedia", {
    method: "GET",
    token,
  });

export const updateMultimediaTitle = (id: string, title: string, token: string) =>
  apiRequest<MultimediaItem>(`/multimedia/${id}`, {
    method: "PUT",
    body: JSON.stringify({ title }),
    token,
  });

export const deleteMultimedia = (id: string, token: string) =>
  apiRequest<{ message: string }>(`/multimedia/${id}`, {
    method: "DELETE",
    token,
  });
