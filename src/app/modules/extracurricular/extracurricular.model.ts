import { model, Schema } from "mongoose";
import { jsonOptions } from "../../utils/crud";

const extracurricularSchema = new Schema(
  {
    role: { type: String, required: true, trim: true },
    organization: { type: String, default: "" },
    period: { type: String, default: "" },
    color: { type: String, default: "#00d4ff" },
    icon: { type: String, default: "⭐" }, // emoji
    description: { type: String, default: "" },
    highlights: { type: [String], default: [] },
    order: { type: Number, default: 0 },
    visible: { type: Boolean, default: true },
  },
  { timestamps: true }
);

extracurricularSchema.set("toJSON", jsonOptions());

export const Extracurricular = model("Extracurricular", extracurricularSchema);
