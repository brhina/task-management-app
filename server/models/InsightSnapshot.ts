import mongoose from "mongoose";

export type SnapshotScopeType = "All" | "Project" | "User";

export interface IInsightSnapshot {
  scopeType: SnapshotScopeType;
  scopeId?: mongoose.Types.ObjectId | null;
  computedAt: Date;
  payload: any;
}

export interface IInsightSnapshotDocument
  extends IInsightSnapshot, mongoose.Document {
  createdAt: Date;
  updatedAt: Date;
}

const insightSnapshotSchema = new mongoose.Schema<IInsightSnapshotDocument>(
  {
    scopeType: {
      type: String,
      enum: ["All", "Project", "User"],
      required: true,
      index: true,
    },
    scopeId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
      index: true,
    },
    computedAt: {
      type: Date,
      required: true,
      default: () => new Date(),
      index: true,
    },
    payload: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
  },
  { timestamps: true },
);

insightSnapshotSchema.index({
  scopeType: 1,
  scopeId: 1,
  computedAt: -1,
});

const InsightSnapshot = mongoose.model<IInsightSnapshotDocument>(
  "InsightSnapshot",
  insightSnapshotSchema,
);

export default InsightSnapshot;
