import { Model, model, Schema, Types } from "mongoose";

export interface IStory {
  user: string;
  mediaUrl: string;
  mediaType: "image" | "video";
  createdAt: Date;
}

const storySchema = new Schema<IStory>(
  {
    user: { type: String, ref: "User", required: true },
    mediaUrl: { type: String, required: true },
    mediaType: { type: String, enum: ["image", "video"], required: true },
    createdAt: { type: Date, default: Date.now, expires: 86400 },
  },
  { timestamps: true },
);

const Story: Model<IStory> = model<IStory>("Story", storySchema);

export default Story;
