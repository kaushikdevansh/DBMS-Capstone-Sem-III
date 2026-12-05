const crypto = require('crypto');
const Show = require('../models/Show');
const Booking = require('../models/Booking');
const bus = require('../utils/events');
const { sendBookingEmail } = require('../utils/mailer');
const { asyncHandler, httpError } = require('../utils/helpers');

const seatPayload = (show) => ({
  showId: show.id,
  bookedSeats: show.bookedSeats,
  totalSeats: show.totalSeats,
  availableSeats: show.availableSeats
});

exports.create = asyncHandler(async (req, res) => {
  const { showId } = req.body;
  const seats = [...new Set((Array.isArray(req.body.seats) ? req.body.seats : []).map(Number))];
  if (!showId) throw httpError(400, 'showId is required');
  if (!seats.length || seats.length > 10) throw httpError(400, 'Select between 1 and 10 seats');
  if (seats.some((s) => !Number.isInteger(s) || s < 1)) throw httpError(400, 'Invalid seat numbers');

  const show = await Show.findOneAndUpdate(
    {
      _id: showId,
      date: { $gt: new Date() },
      totalSeats: { $gte: Math.max(...seats) },
      bookedSeats: { $nin: seats }
    },
    { $push: { bookedSeats: { $each: seats } } },
    { new: true }
  );
  if (!show) throw httpError(409, 'Seats unavailable, show not found, or show already started');

  let booking;
  try {
    booking = await Booking.create({
      reference: `BMS-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      user: req.user._id,
      show: show._id,
      seats: seats.sort((a, b) => a - b),
      amount: show.price * seats.length
    });
  } catch (err) {
    await Show.updateOne({ _id: show._id }, { $pull: { bookedSeats: { $in: seats } } });
    throw err;
  }

  bus.emit('seats:updated', seatPayload(show));
  bus.emit('booking:created', { user: req.user, booking, show });
  await sendBookingEmail({ user: req.user, booking, show }).catch((err) => console.error('Email failed:', err.message));
  res.status(201).json({ data: booking });
});

exports.mine = asyncHandler(async (req, res) => {
  const data = await Booking.find({ user: req.user._id }).sort({ createdAt: -1 }).populate('show', 'title venue city date');
  res.json({ data });
});

exports.all = asyncHandler(async (req, res) => {
  const data = await Booking.find().sort({ createdAt: -1 }).limit(200).populate('show', 'title date').populate('user', 'name email');
  res.json({ data });
});

exports.cancel = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw httpError(404, 'Booking not found');
  const isOwner = booking.user.equals(req.user._id);
  if (!isOwner && req.user.role !== 'admin') throw httpError(403, 'You can only cancel your own bookings');
  if (booking.status === 'cancelled') throw httpError(400, 'Booking already cancelled');

  booking.status = 'cancelled';
  await booking.save();
  const show = await Show.findByIdAndUpdate(booking.show, { $pull: { bookedSeats: { $in: booking.seats } } }, { new: true });
  if (show) bus.emit('seats:updated', seatPayload(show));
  bus.emit('booking:cancelled', { booking });
  res.json({ data: booking });
});
