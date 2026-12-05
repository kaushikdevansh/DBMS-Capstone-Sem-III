const mongoose = require('mongoose');

const showSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 2000 },
    category: { type: String, enum: ['movie', 'concert', 'theatre', 'sports', 'comedy'], default: 'movie' },
    venue: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    date: { type: Date, required: true },
    price: { type: Number, required: true, min: 0 },
    totalSeats: { type: Number, required: true, min: 1, max: 500 },
    bookedSeats: { type: [Number], default: [] },
    poster: String,
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

showSchema.virtual('availableSeats').get(function () {
  return this.totalSeats - this.bookedSeats.length;
});

showSchema.index({ date: 1, city: 1, category: 1 });

module.exports = mongoose.model('Show', showSchema);
