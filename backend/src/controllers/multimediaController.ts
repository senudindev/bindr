import { Request, Response } from 'express';
import fs from 'fs';
import Multimedia from '../models/Multimedia';
import * as driveService from '../services/driveService';

export const uploadProxy = async (req: Request, res: Response) => {
  try {
    const file = (req as any).file;
    const { title } = req.body;

    if (!file) {
      return res.status(400).json({ message: 'No file uploaded' });
    }

    if (!title) {
      return res.status(400).json({ message: 'Title is required' });
    }

    const fileStream = fs.createReadStream(file.path);

    const driveFile = await driveService.uploadFileStream(
      file.originalname,
      file.mimetype,
      fileStream
    );

    // Clean up temp file
    fs.unlink(file.path, (err) => {
      if (err) console.error('Failed to delete temp file:', err);
    });

    const multimedia = new Multimedia({
      title,
      driveFileId: driveFile.id,
      mimeType: driveFile.mimeType,
      size: driveFile.size ? Number(driveFile.size) : file.size,
      originalFileName: file.originalname,
      owner: (req as any).user.id,
    });

    await multimedia.save();
    res.status(201).json(multimedia);
  } catch (error: any) {
    const file = (req as any).file;
    if (file && file.path) {
      fs.unlink(file.path, () => {});
    }
    console.error('Upload proxy error:', error);
    res.status(500).json({ message: 'Error uploading file via proxy', error: error.message });
  }
};

export const getUploadUrl = async (req: Request, res: Response) => {
  try {
    const { fileName, mimeType } = req.body;
    if (!fileName || !mimeType) {
      return res.status(400).json({ message: 'fileName and mimeType are required' });
    }

    const uploadUrl = await driveService.getResumableUploadUrl(fileName, mimeType);
    res.json({ uploadUrl });
  } catch (error: any) {
    console.error('Error getting upload URL:', error);
    res.status(500).json({ message: 'Error initiating upload', error: error.message });
  }
};

export const saveMultimedia = async (req: Request, res: Response) => {
  try {
    const { title, driveFileId, mimeType, size, originalFileName } = req.body;
    if (!title || !driveFileId || !mimeType) {
      return res.status(400).json({ message: 'title, driveFileId, and mimeType are required' });
    }

    const existing = await Multimedia.findOne({ driveFileId });
    if (existing) {
      return res.status(409).json({ message: 'Multimedia already exists' });
    }

    const multimedia = new Multimedia({
      title,
      driveFileId,
      mimeType,
      size,
      originalFileName,
      owner: (req as any).user.id,
    });

    await multimedia.save();
    res.status(201).json(multimedia);
  } catch (error: any) {
    res.status(500).json({ message: 'Error saving multimedia', error: error.message });
  }
};

export const getAllMultimedia = async (req: Request, res: Response) => {
  try {
    const multimedia = await Multimedia.find().sort({ createdAt: -1 });
    res.json(multimedia);
  } catch (error: any) {
    res.status(500).json({ message: 'Error fetching multimedia', error: error.message });
  }
};

export const streamMultimedia = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const multimedia = await Multimedia.findById(id);
    if (!multimedia) {
      return res.status(404).json({ message: 'Multimedia not found' });
    }

    const range = req.headers.range;
    const { stream, status, headers } = await driveService.getFileStream(multimedia.driveFileId, range);

    res.writeHead(status, headers as any);
    stream.pipe(res);
  } catch (error: any) {
    console.error('Streaming error:', error);
    res.status(500).json({ message: 'Error streaming multimedia', error: error.message });
  }
};

export const deleteMultimedia = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const multimedia = await Multimedia.findById(id);

    if (!multimedia) {
      return res.status(404).json({ message: 'Multimedia not found' });
    }

    // Check ownership is handled by ownerOnly middleware, but let's be safe
    await driveService.deleteFile(multimedia.driveFileId);
    await Multimedia.findByIdAndDelete(id);

    res.json({ message: 'Multimedia deleted successfully' });
  } catch (error: any) {
    res.status(500).json({ message: 'Error deleting multimedia', error: error.message });
  }
};

export const updateMultimedia = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { title } = req.body;

    if (!title) {
      return res.status(400).json({ message: 'title is required' });
    }

    const multimedia = await Multimedia.findById(id);
    if (!multimedia) {
      return res.status(404).json({ message: 'Multimedia not found' });
    }

    await driveService.updateFileTitle(multimedia.driveFileId, title);
    multimedia.title = title;
    await multimedia.save();

    res.json(multimedia);
  } catch (error: any) {
    res.status(500).json({ message: 'Error updating multimedia', error: error.message });
  }
};
