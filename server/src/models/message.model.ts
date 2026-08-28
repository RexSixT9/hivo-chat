import { Model, model, Schema, Types } from "mongoose";

export interface IMessage {
  sender: string;
  receiver?: string;
  conversationId: Types.ObjectId;
  text?: string;
  mediaUrl?: string;
  mediaType?: "image" | "video";
  read: boolean;
  deleted: boolean;
  edited: boolean;
  editedAt?: Date;
  replyTo?: {
    messageId: Types.ObjectId;
    senderName: string;
    text?: string;
    hasMedia?: boolean;
  };
  reactions?: Map<string, string[]>;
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
    deleted: { type: Boolean, default: false },
    edited: { type: Boolean, default: false },
    editedAt: { type: Date },
    replyTo: {
      messageId: { type: Schema.Types.ObjectId, ref: "Message" },
      senderName: { type: String },
      text: { type: String },
      hasMedia: { type: Boolean },
    },
    reactions: {
      type: Map,
      of: [{ type: String }],
      default: {},
    },
  },
  {
    timestamps: true,
  },
);

const Message: Model<IMessage> = model<IMessage>("Message", messageSchema);

export default Message;
