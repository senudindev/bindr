import express from 'express';
import { loginUser, createMember, getUsers, deleteUser, getUserById } from '../controllers/authController';
import { protect, ownerOnly } from '../middlewares/authMiddleware';

const router = express.Router();

router.post('/login', loginUser);
router.post('/create-member', protect, ownerOnly, createMember);
router.get('/users', protect, ownerOnly, getUsers);
router.get('/users/:id', protect, getUserById);
router.delete('/users/:id', protect, ownerOnly, deleteUser);

export default router;
