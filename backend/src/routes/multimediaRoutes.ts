import express from 'express';
import multer from 'multer';
import { 
  getUploadUrl, 
  saveMultimedia, 
  getAllMultimedia, 
  streamMultimedia,
  deleteMultimedia,
  updateMultimedia,
  uploadProxy
} from '../controllers/multimediaController';
import { protect, ownerOnly } from '../middlewares/authMiddleware';

const router = express.Router();
const upload = multer({ dest: '/tmp' });

router.get('/', protect, getAllMultimedia);
router.post('/upload-url', protect, ownerOnly, getUploadUrl);
router.post('/save', protect, ownerOnly, saveMultimedia);
router.post('/upload-proxy', protect, ownerOnly, upload.single('file'), uploadProxy);
router.get('/stream/:id', protect, streamMultimedia);
router.delete('/:id', protect, ownerOnly, deleteMultimedia);
router.put('/:id', protect, ownerOnly, updateMultimedia);

export default router;
