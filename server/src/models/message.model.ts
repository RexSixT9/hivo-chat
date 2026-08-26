import mongoose, { Model, model, Schema, Types } from "mongoose";

export interface IMessage {
  sender: string;
  receiver?: string;
  conversationId: Types.ObjectId;
  text?: string;
  mediaUrl?: string;
  mediaType?: "image" | "video";
  read: boolean;
  createdAt: Date;
}

const messageSchema = new Schema<IMessage>(
  {
    sender: { type: String, ref: "User", required: true },
    receiver: { type: String, ref: "User" },
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: "Conversation",
      required: true,
    },
    text: { type: String, trim: true },
    mediaUrl: { type: String },
    mediaType: { type: String, enum: ["image", "video"] },
    read: { type: Boolean, default: false },
  },
  {
    timestamps: true,
  },
);

const Message: Model<IMessage> = model<IMessage>("Message", messageSchema);

export default Message;
