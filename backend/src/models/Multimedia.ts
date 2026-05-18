import mongoose, { Schema, Document } from 'mongoose';

export interface IMultimedia extends Document {
  title: string;
  driveFileId: string;
  owner: mongoose.Types.ObjectId;
  mimeType: string;
  size?: number;
  originalFileName?: string;
  createdAt: Date;
}

const MultimediaSchema: Schema = new Schema({
  title: { type: String, required: true },
  driveFileId: { type: String, required: true, unique: true },
  owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  mimeType: { type: String, required: true },
  size: { type: Number },
  originalFileName: { type: String },
  createdAt: { type: Date, default: Date.now },
});

export default mongoose.model<IMultimedia>('Multimedia', MultimediaSchema);
