const mongoose = require("mongoose");

const optionSchema = new mongoose.Schema({
  text: {
    type: String,
    required: true,
    trim: true,
  },
  votes: {
    type: Number,
    default: 0,
  },
});

const pollSchema = new mongoose.Schema({
  question: {
    type: String,
    required: true,
    trim: true,
    maxlength: 120,
  },
  options: [optionSchema],
  expiry: {
    type: Date,
    required: true,
    default: () => new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours from now
  },
  totalVotes: {
    type: Number,
    default: 0,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  shareId: {
    type: String,
    unique: true,
    required: true,
  },
});

// Index for expiry to facilitate cleanup
pollSchema.index({ expiry: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("Poll", pollSchema);
