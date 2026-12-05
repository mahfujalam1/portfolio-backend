import { model, Schema } from "mongoose";
import { jsonOptions } from "../../utils/crud";

const mockImageSchema = new Schema(
  { label: String, gradient: String, pattern: String },
  { _id: false }
);

const projectSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    tagline: { type: String, default: "" },
    description: { type: String, default: "" },
    highlights: { type: [String], default: [] },
    tech: { type: [String], default: [] },
    liveLink: { type: String, default: "" },
    clientRepo: { type: String, default: "" },
    serverRepo: { type: String, default: "" },
    period: { type: String, default: "" },
    accent: { type: String, default: "#00d4ff" },
    images: { type: [String], default: [] }, // real screenshots (up to 3 shown)
    mockImages: { type: [mockImageSchema], default: [] },
    order: { type: Number, default: 0 },
    visible: { type: Boolean, default: true },

    // legacy fields from the old dashboard
    features: { type: [String] },
    technologyStack: { type: [String] },
    image: { type: String },
    category: { type: String },
  },
  { timestamps: true }
);

projectSchema.set(
  "toJSON",
  jsonOptions((ret) => {
    if (!ret.highlights?.length && ret.features?.length)
      ret.highlights = ret.features;
    if (!ret.tech?.length && ret.technologyStack?.length)
      ret.tech = ret.technologyStack;
    if (!ret.images?.length && ret.image) ret.images = [ret.image];
    if (!ret.tagline && ret.category) ret.tagline = ret.category;
  })
);

export const Project = model("Project", projectSchema);
