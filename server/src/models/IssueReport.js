import mongoose from 'mongoose';

const issueReportSchema = new mongoose.Schema(
  {
    issue: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Issue',
      required: true,
      index: true,
    },
    reporter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
    },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
        required: true,
      },
      coordinates: {
        type: [Number],
        required: true,
      },
    },
    address: {
      type: String,
      default: '',
    },
    photos: [
      {
        url: { type: String, required: true },
        filename: { type: String, default: '' },
      },
    ],
    similarityScore: {
      type: Number,
      default: 100,
      min: 0,
      max: 100,
    },
    isPrimary: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

issueReportSchema.index({ location: '2dsphere' });
issueReportSchema.index({ issue: 1, reporter: 1 });

export const IssueReport = mongoose.model('IssueReport', issueReportSchema);
