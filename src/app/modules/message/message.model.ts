import { model, Schema } from "mongoose";
import { jsonOptions } from "../../utils/crud";

const messageSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, trim: true, maxlength: 200 },
    subject: { type: String, default: "", trim: true, maxlength: 200 },
    message: { type: String, required: true, trim: true, maxlength: 5000 },
    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);

messageSchema.set("toJSON", jsonOptions());

export const Message = model("Message", messageSchema);
