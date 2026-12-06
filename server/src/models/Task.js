import mongoose from 'mongoose';

const taskSchema = new mongoose.Schema(
  {
    issue: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Issue',
      required: true,
      index: true,
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      required: true,
      index: true,
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    status: {
      type: String,
      enum: ['ASSIGNED', 'ACCEPTED', 'REJECTED', 'IN_PROGRESS', 'COMPLETED'],
      default: 'ASSIGNED',
      index: true,
    },
    instructions: {
      type: String,
      trim: true,
      default: '',
    },
    deadline: {
      type: Date,
      default: null,
      index: true,
    },
    acceptedAt: {
      type: Date,
      default: null,
    },
    rejectedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: '',
    },
    startedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    beforePhotos: [
      {
        url: { type: String, required: true },
        filename: { type: String, default: '' },
        uploadedAt: { type: Date, default: Date.now },
      },
    ],
    afterPhotos: [
      {
        url: { type: String, required: true },
        filename: { type: String, default: '' },
        uploadedAt: { type: Date, default: Date.now },
      },
    ],
    repairRemarks: {
      type: String,
      trim: true,
      default: '',
    },
    progressUpdates: [
      {
        message: { type: String, required: true },
        progressPercent: { type: Number, min: 0, max: 100, default: 0 },
        updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        updatedAt: { type: Date, default: Date.now },
      },
    ],
    deadlineWarningSentAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

taskSchema.index({ assignedTo: 1, status: 1 });
taskSchema.index({ department: 1, status: 1 });

export const Task = mongoose.model('Task', taskSchema);
