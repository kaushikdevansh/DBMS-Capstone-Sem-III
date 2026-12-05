require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./models/User');
const Show = require('./models/Show');
const Booking = require('./models/Booking');
const Message = require('./models/Message');

const days = (n, h = 19) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setHours(h, 0, 0, 0);
  return d;
};

(async () => {
  await mongoose.connect(process.env.MONGO_URI);
  await Promise.all([User.deleteMany(), Show.deleteMany(), Booking.deleteMany(), Message.deleteMany()]);

  const admin = await User.create({
    name: 'Admin',
    email: process.env.ADMIN_EMAIL || 'admin@showtime.com',
    password: process.env.ADMIN_PASSWORD || 'Admin@123',
    role: 'admin'
  });
  await User.create({ name: 'Demo User', email: 'user@showtime.com', password: 'User@123' });

  await Show.insertMany([
    { title: 'Interstellar IMAX Re-release', description: 'Christopher Nolan’s space epic on the biggest screen.', category: 'movie', venue: 'PVR IMAX', city: 'Delhi', date: days(2), price: 450, totalSeats: 60 },
    { title: 'Arijit Singh Live', description: 'An evening of soulful Bollywood hits.', category: 'concert', venue: 'JLN Stadium', city: 'Delhi', date: days(9, 20), price: 2500, totalSeats: 100 },
    { title: 'Hamlet', description: 'Shakespeare’s tragedy performed by the National Theatre Company.', category: 'theatre', venue: 'Kamani Auditorium', city: 'Delhi', date: days(5), price: 800, totalSeats: 50 },
    { title: 'Zakir Khan Stand-up', description: 'A night of relatable humour and storytelling.', category: 'comedy', venue: 'Siri Fort Auditorium', city: 'Delhi', date: days(7, 20), price: 1200, totalSeats: 80 },
    { title: 'IPL: Mumbai vs Chennai', description: 'The ultimate rivalry, live.', category: 'sports', venue: 'Wankhede Stadium', city: 'Mumbai', date: days(12, 19), price: 1800, totalSeats: 120 },
    { title: 'Dune: Part Three', description: 'The saga continues on Arrakis.', category: 'movie', venue: 'INOX Insignia', city: 'Mumbai', date: days(3, 21), price: 500, totalSeats: 70 }
  ].map((s) => ({ ...s, createdBy: admin._id })));

  console.log('Seed complete');
  console.log(`Admin: ${admin.email} / ${process.env.ADMIN_PASSWORD || 'Admin@123'}`);
  console.log('User: user@showtime.com / User@123');
  await mongoose.disconnect();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
