import express from 'express';
import { getRooms, createRoom, getRoomById, joinRoom, closeRoom } from '../controllers/roomController';
import { protect } from '../middlewares/authMiddleware';

const router = express.Router();

router.route('/')
  .get(protect, getRooms)
  .post(protect, createRoom);

router.route('/:id')
  .get(protect, getRoomById);

router.post('/:id/join', protect, joinRoom);
router.post('/:id/close', protect, closeRoom);

export default router;
