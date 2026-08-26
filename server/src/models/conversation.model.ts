import mongoose, { Model, model, Schema, Types } from "mongoose";

export interface IConversation {
  participants: string[];
  lastMessage: Types.ObjectId;
  updatedAt: Date;
}

const conversationSchema = new Schema<IConversation>(
  {
    participants: [{ type: String, ref: "User", required: true }],
    lastMessage: { type: Schema.Types.ObjectId, ref: "Message" },
  },
  {
    timestamps: true,
  },
);

conversationSchema.index({ participants: 1 }, { unique: true });

const Conversation: Model<IConversation> = model<IConversation>(
  "Conversation",
  conversationSchema,
);

export default Conversation;
