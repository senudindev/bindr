import { google } from 'googleapis';
import { Readable } from 'stream';

const SCOPES = ['https://www.googleapis.com/auth/drive.file'];

const auth = new google.auth.OAuth2(
  process.env.GCP_CLIENT_ID,
  process.env.GCP_CLIENT_SECRET,
  "https://developers.google.com/oauthplayground"
);

auth.setCredentials({
  refresh_token: process.env.GCP_REFRESH_TOKEN
});

const drive = google.drive({ version: 'v3', auth });

export const getResumableUploadUrl = async (fileName: string, mimeType: string) => {
  const folderId = process.env.DRIVE_FOLDER_ID;
  const accessToken = await auth.getAccessToken();
  const token = typeof accessToken === 'string' ? accessToken : accessToken?.token;

  if (!token) {
    throw new Error('Failed to obtain Google access token');
  }

  const metadata = {
    name: fileName,
    parents: folderId ? [folderId] : [],
  };

  const uploadRes = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,mimeType,size', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': mimeType,
    },
    body: JSON.stringify(metadata),
  });

  if (!uploadRes.ok) {
    throw new Error('Failed to initiate resumable upload');
  }

  const uploadUrl = uploadRes.headers.get('Location');
  if (!uploadUrl) {
    console.error('Drive API headers:', Object.fromEntries(uploadRes.headers.entries()));
    throw new Error('Missing resumable upload URL');
  }

  return uploadUrl;
};

export const uploadFileStream = async (fileName: string, mimeType: string, fileStream: Readable) => {
  const folderId = process.env.DRIVE_FOLDER_ID;
  
  const response = await drive.files.create({
    requestBody: {
      name: fileName,
      parents: folderId ? [folderId] : [],
    },
    media: {
      mimeType: mimeType,
      body: fileStream,
    },
    fields: 'id, name, mimeType, size',
  });

  return response.data;
};

export const getFileStream = async (fileId: string, range?: string) => {
  const response = await drive.files.get(
    { fileId, alt: 'media' },
    { responseType: 'stream', headers: range ? { Range: range } : {} }
  );

  return {
    stream: response.data as Readable,
    status: response.status,
    headers: response.headers,
  };
};

export const deleteFile = async (fileId: string) => {
  await drive.files.delete({ fileId });
};

export const updateFileTitle = async (fileId: string, newTitle: string) => {
  await drive.files.update({
    fileId,
    requestBody: {
      name: newTitle,
    },
  });
};
