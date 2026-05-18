import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import User from './models/User.js';
import connectDB from './config/db.js';

dotenv.config();

const seedOwner = async () => {
  await connectDB();

  const username = 'admin'; // Ganti sesuai keinginan
  const password = 'password123'; // Ganti dengan password aman!

  try {
    const userExists = await User.findOne({ username });

    if (userExists) {
      console.log('Owner already exists');
      process.exit();
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    await User.create({
      username,
      password: hashedPassword,
      role: 'owner',
    });

    console.log('Initial Owner Created Successfully!');
    console.log(`Username: ${username}`);
    console.log(`Password: ${password}`);
    process.exit();
  } catch (error) {
    console.error('Error seeding owner:', error);
    process.exit(1);
  }
};

seedOwner();
