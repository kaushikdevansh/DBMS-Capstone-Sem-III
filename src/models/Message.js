const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema(
  {
    show: { type: mongoose.Schema.Types.ObjectId, ref: 'Show', required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true },
    text: { type: String, required: true, maxlength: 500 }
  },
  { timestamps: true }
);

module.exports = mongoose.model('Message', messageSchema);
