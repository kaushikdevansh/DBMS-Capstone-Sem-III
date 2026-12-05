const Show = require('../models/Show');
const Booking = require('../models/Booking');
const Message = require('../models/Message');
const bus = require('../utils/events');
const { asyncHandler, httpError, pick, escapeRegex } = require('../utils/helpers');

const FIELDS = ['title', 'description', 'category', 'venue', 'city', 'date', 'price', 'totalSeats', 'poster'];

exports.list = asyncHandler(async (req, res) => {
  const { q, city, category, past } = req.query;
  const page = Math.max(Number(req.query.page) || 1, 1);
  const limit = Math.min(Number(req.query.limit) || 12, 50);
  const filter = {};
  if (!past) filter.date = { $gte: new Date() };
  if (city) filter.city = new RegExp(`^${escapeRegex(city)}$`, 'i');
  if (category) filter.category = category;
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ title: rx }, { venue: rx }, { city: rx }];
  }
  const [data, total] = await Promise.all([
    Show.find(filter).sort({ date: 1 }).skip((page - 1) * limit).limit(limit),
    Show.countDocuments(filter)
  ]);
  res.json({ data, page, pages: Math.ceil(total / limit), total });
});

exports.get = asyncHandler(async (req, res) => {
  const show = await Show.findById(req.params.id);
  if (!show) throw httpError(404, 'Show not found');
  res.json({ data: show });
});

exports.create = asyncHandler(async (req, res) => {
  const show = await Show.create({ ...pick(req.body, FIELDS), createdBy: req.user._id });
  res.status(201).json({ data: show });
});

exports.update = asyncHandler(async (req, res) => {
  const show = await Show.findById(req.params.id);
  if (!show) throw httpError(404, 'Show not found');
  const changes = pick(req.body, FIELDS);
  if (changes.totalSeats !== undefined && Number(changes.totalSeats) < Math.max(0, ...show.bookedSeats)) {
    throw httpError(400, 'totalSeats cannot be lower than the highest booked seat number');
  }
  show.set(changes);
  await show.save();
  bus.emit('seats:updated', { showId: show.id, bookedSeats: show.bookedSeats, totalSeats: show.totalSeats, availableSeats: show.availableSeats });
  res.json({ data: show });
});

exports.remove = asyncHandler(async (req, res) => {
  const show = await Show.findByIdAndDelete(req.params.id);
  if (!show) throw httpError(404, 'Show not found');
  await Booking.updateMany({ show: show._id, status: 'confirmed' }, { status: 'cancelled' });
  bus.emit('show:deleted', { showId: show.id });
  res.json({ message: 'Show deleted' });
});

exports.messages = asyncHandler(async (req, res) => {
  const data = await Message.find({ show: req.params.id }).sort({ createdAt: -1 }).limit(30).lean();
  res.json({ data: data.reverse() });
});

exports.postMessage = asyncHandler(async (req, res) => {
  const text = String(req.body.text || '').trim().slice(0, 500);
  if (!text) throw httpError(400, 'text is required');
  if (!(await Show.exists({ _id: req.params.id }))) throw httpError(404, 'Show not found');
  const msg = await Message.create({ show: req.params.id, user: req.user._id, name: req.user.name, text });
  bus.emit('chat:message', msg);
  res.status(201).json({ data: msg });
});
