import mongoose from 'mongoose';
import { ALL_PRIORITY_LEVELS } from '../config/constants.js';

const slaConfigurationSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      default: null,
      index: true,
    },
    priority: {
      type: String,
      enum: ALL_PRIORITY_LEVELS,
      required: true,
      index: true,
    },
    responseHours: {
      type: Number,
      required: true,
      min: 1,
    },
    resolutionHours: {
      type: Number,
      required: true,
      min: 1,
    },
    warningThresholdPercent: {
      type: Number,
      default: 80,
      min: 10,
      max: 99,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

slaConfigurationSchema.index({ department: 1, priority: 1 }, { unique: true });

export const SLAConfiguration = mongoose.model('SLAConfiguration', slaConfigurationSchema);
