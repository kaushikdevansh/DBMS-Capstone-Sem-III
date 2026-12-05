const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');
const Message = require('../models/Message');
const bus = require('../utils/events');

module.exports = (server) => {
  const io = new Server(server, {
  cors: {
    origin: process.env.FRONTEND_URL,
    methods: ['GET', 'POST']
  }
});

  io.use(async (socket, next) => {
    const token = socket.handshake.auth && socket.handshake.auth.token;
    if (token) {
      try {
        const { id } = jwt.verify(token, process.env.JWT_SECRET);
        socket.user = await User.findById(id);
      } catch (err) {
        socket.user = null;
      }
    }
    next();
  });

  const announcePresence = async (room) => {
    const sockets = await io.in(room).fetchSockets();
    io.to(room).emit('presence', { showId: room.split(':')[1], count: sockets.length });
  };

  io.on('connection', (socket) => {
    if (socket.user) {
      socket.join(`user:${socket.user.id}`);
      if (socket.user.role === 'admin') socket.join('admins');
    }

    socket.on('show:join', async (showId) => {
      if (!mongoose.isValidObjectId(showId)) return;
      const room = `show:${showId}`;
      socket.join(room);
      const history = await Message.find({ show: showId }).sort({ createdAt: -1 }).limit(30).lean();
      socket.emit('chat:history', history.reverse());
      announcePresence(room);
    });

    socket.on('show:leave', (showId) => {
      const room = `show:${showId}`;
      socket.leave(room);
      announcePresence(room);
    });

    socket.on('chat:send', async ({ showId, text } = {}) => {
      if (!socket.user) return socket.emit('chat:error', 'Login required to chat');
      const clean = String(text || '').trim().slice(0, 500);
      if (!clean || !mongoose.isValidObjectId(showId)) return;
      const msg = await Message.create({ show: showId, user: socket.user._id, name: socket.user.name, text: clean });
      io.to(`show:${showId}`).emit('chat:message', msg);
    });

    socket.on('disconnecting', () => {
      for (const room of socket.rooms) {
        if (room.startsWith('show:')) setTimeout(() => announcePresence(room), 0);
      }
    });
  });

  bus.on('seats:updated', (payload) => io.emit('seats:updated', payload));
  bus.on('chat:message', (m) => io.to(`show:${m.show}`).emit('chat:message', m));
  bus.on('show:deleted', (payload) => io.emit('show:deleted', payload));
  bus.on('booking:created', ({ user, booking, show }) => {
    io.to(`user:${user.id}`).emit('booking:status', {
      status: 'confirmed',
      reference: booking.reference,
      message: `Booking ${booking.reference} confirmed for ${show.title}`
    });
    io.to('admins').emit('admin:booking', { reference: booking.reference, show: show.title, user: user.name, seats: booking.seats });
  });
  bus.on('booking:cancelled', ({ booking }) => {
    io.to(`user:${booking.user}`).emit('booking:status', {
      status: 'cancelled',
      reference: booking.reference,
      message: `Booking ${booking.reference} was cancelled`
    });
  });

  return io;
};
