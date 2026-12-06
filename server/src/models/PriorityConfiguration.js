import mongoose from 'mongoose';

const priorityConfigurationSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      unique: true,
      default: 'default',
    },
    weights: {
      severity: { type: Number, default: 40, min: 0, max: 100 },
      supportingReports: { type: Number, default: 25, min: 0, max: 100 },
      locationRisk: { type: Number, default: 20, min: 0, max: 100 },
      issueAge: { type: Number, default: 15, min: 0, max: 100 },
    },
    thresholds: {
      critical: { type: Number, default: 75, min: 1, max: 100 },
      high: { type: Number, default: 55, min: 1, max: 100 },
      medium: { type: Number, default: 35, min: 1, max: 100 },
    },
    maxReportsForFullScore: {
      type: Number,
      default: 10,
      min: 1,
    },
    maxAgeHoursForFullScore: {
      type: Number,
      default: 168,
      min: 1,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

export const PriorityConfiguration = mongoose.model(
  'PriorityConfiguration',
  priorityConfigurationSchema
);
