import mongoose from 'mongoose';
import {
  ALL_ISSUE_STATUSES,
  ALL_PRIORITY_LEVELS,
  DUPLICATE_CLASSIFICATION,
  ISSUE_STATUSES,
  PRIORITY_LEVELS,
} from '../config/constants.js';

const photoSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    filename: { type: String, default: '' },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const duplicateCandidateSchema = new mongoose.Schema(
  {
    candidateIssue: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Issue',
      required: true,
    },
    score: { type: Number, required: true, min: 0, max: 100 },
    locationScore: { type: Number, default: 0 },
    categoryScore: { type: Number, default: 0 },
    descriptionScore: { type: Number, default: 0 },
    timeScore: { type: Number, default: 0 },
    classification: {
      type: String,
      enum: Object.values(DUPLICATE_CLASSIFICATION),
      required: true,
    },
    reviewStatus: {
      type: String,
      enum: ['PENDING', 'LINKED', 'SEPARATED'],
      default: 'PENDING',
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
  },
  { _id: false }
);

const issueSchema = new mongoose.Schema(
  {
    issueCode: {
      type: String,
      unique: true,
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 4,
      maxlength: 180,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 10,
      maxlength: 4000,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    status: {
      type: String,
      enum: ALL_ISSUE_STATUSES,
      default: ISSUE_STATUSES.SUBMITTED,
      index: true,
    },
    severity: {
      type: String,
      enum: ALL_PRIORITY_LEVELS,
      default: PRIORITY_LEVELS.MEDIUM,
    },
    priority: {
      type: String,
      enum: ALL_PRIORITY_LEVELS,
      default: PRIORITY_LEVELS.MEDIUM,
      index: true,
    },
    priorityScore: {
      type: Number,
      default: 50,
      min: 0,
      max: 100,
      index: true,
    },
    priorityBreakdown: {
      severityComponent: { type: Number, default: 0 },
      reportsComponent: { type: Number, default: 0 },
      locationRiskComponent: { type: Number, default: 0 },
      ageComponent: { type: Number, default: 0 },
    },
    locationRiskScore: {
      type: Number,
      default: 50,
      min: 0,
      max: 100,
    },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
        required: true,
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
        required: true,
        validate: {
          validator: (coords) =>
            Array.isArray(coords) &&
            coords.length === 2 &&
            coords[0] >= -180 &&
            coords[0] <= 180 &&
            coords[1] >= -90 &&
            coords[1] <= 90,
          message: 'Coordinates must be [longitude, latitude] within valid bounds',
        },
      },
    },
    address: {
      type: String,
      trim: true,
      default: '',
    },
    ward: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Ward',
      default: null,
      index: true,
    },
    reportedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    assignedDepartment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      default: null,
      index: true,
    },
    assignedWorker: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    photos: {
      type: [photoSchema],
      default: [],
    },
    beforePhotos: {
      type: [photoSchema],
      default: [],
    },
    afterPhotos: {
      type: [photoSchema],
      default: [],
    },
    resolutionRemarks: {
      type: String,
      trim: true,
      default: '',
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: '',
    },
    citizenVerificationRemarks: {
      type: String,
      trim: true,
      default: '',
    },
    reopenCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    reopenReason: {
      type: String,
      trim: true,
      default: '',
    },
    voteCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    reportCount: {
      type: Number,
      default: 1,
      min: 1,
    },
    commentCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    duplicateClassification: {
      type: String,
      enum: Object.values(DUPLICATE_CLASSIFICATION),
      default: DUPLICATE_CLASSIFICATION.SEPARATE,
      index: true,
    },
    highestDuplicateScore: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    duplicateCandidates: {
      type: [duplicateCandidateSchema],
      default: [],
    },
    linkedParentIssue: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Issue',
      default: null,
      index: true,
    },
    linkedDuplicates: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Issue',
      },
    ],
    slaDeadline: {
      type: Date,
      default: null,
      index: true,
    },
    slaResponseDeadline: {
      type: Date,
      default: null,
    },
    slaWarningThresholdPercent: {
      type: Number,
      default: 80,
    },
    slaStatus: {
      type: String,
      enum: ['ON_TRACK', 'WARNING', 'BREACHED', 'MET'],
      default: 'ON_TRACK',
      index: true,
    },
    slaWarningSentAt: {
      type: Date,
      default: null,
    },
    slaBreachedAt: {
      type: Date,
      default: null,
    },
    verifiedAt: {
      type: Date,
      default: null,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    closedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

issueSchema.index({ location: '2dsphere' });
issueSchema.index({ status: 1, priority: 1, createdAt: -1 });
issueSchema.index({ assignedDepartment: 1, status: 1 });
issueSchema.index({ ward: 1, status: 1 });
issueSchema.index({ title: 'text', description: 'text', address: 'text' });

export const Issue = mongoose.model('Issue', issueSchema);
