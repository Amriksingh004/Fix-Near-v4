import mongoose from 'mongoose';

const wardSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 120,
    },
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: 20,
    },
    zone: {
      type: String,
      trim: true,
      default: 'Central',
    },
    population: {
      type: Number,
      default: 0,
      min: 0,
    },
    riskMultiplier: {
      type: Number,
      default: 1.0,
      min: 0.5,
      max: 2.0,
    },
    centerLocation: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
      },
      coordinates: {
        type: [Number],
        default: [77.5946, 12.9716],
      },
    },
    radiusKm: {
      type: Number,
      default: 5,
      min: 0.2,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

wardSchema.index({ centerLocation: '2dsphere' });

export const Ward = mongoose.model('Ward', wardSchema);
