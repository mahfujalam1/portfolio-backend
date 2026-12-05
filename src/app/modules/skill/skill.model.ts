import { model, Schema } from "mongoose";
import { jsonOptions } from "../../utils/crud";

// Re-uses the old "TechSkill" collection so existing skills are kept.
const skillSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    abbr: { type: String, default: "" }, // 2-letter badge, e.g. "TS"
    color: { type: String, default: "#00d4ff" },
    bg: { type: String, default: "#0d1526" },
    image: { type: String, default: "" }, // optional icon (shown instead of abbr)
    category: {
      type: String,
      enum: ["", "Languages", "Frontend", "Backend", "Database", "Operating System", "Tools"],
      default: "",
    },
    level: {
      type: String,
      enum: ["", "EXPERT", "INTERMEDIATE", "BEGINNER", "CURRENTLY USING", "SYSTEM"],
      default: "EXPERT",
    },
    row: { type: Number, enum: [1, 2, 3], default: 1 }, // carousel row
    order: { type: Number, default: 0 },
    visible: { type: Boolean, default: true },
  },
  { timestamps: true }
);

skillSchema.set(
  "toJSON",
  jsonOptions((ret) => {
    if (!ret.abbr) ret.abbr = String(ret.name || "").slice(0, 2);
  })
);

export const Skill = model("TechSkill", skillSchema);
