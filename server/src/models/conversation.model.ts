import { Model, model, Schema, Types } from "mongoose";

export interface IConversation {
  participants: string[];
  participantsKey: string;
  lastMessage: Types.ObjectId;
  updatedAt: Date;
}

// Deterministic, order-independent key for a unique set of participants.
// Used to guarantee one conversation per pair of users.
export function buildParticipantsKey(participants: string[]): string {
  return [...participants].map((p) => String(p)).sort().join("__");
}

const conversationSchema = new Schema<IConversation>(
  {
    participants: [{ type: String, ref: "User", required: true }],
    participantsKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      immutable: true,
    },
    lastMessage: { type: Schema.Types.ObjectId, ref: "Message" },
  },
  {
    timestamps: true,
  },
);

const Conversation: Model<IConversation> = model<IConversation>(
  "Conversation",
  conversationSchema,
);

export default Conversation;