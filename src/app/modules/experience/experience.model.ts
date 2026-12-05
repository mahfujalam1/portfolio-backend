import { model, Schema } from "mongoose";
import { jsonOptions } from "../../utils/crud";

const experienceSchema = new Schema(
  {
    company: { type: String, trim: true },
    role: { type: String, trim: true },
    type: { type: String, default: "" }, // e.g. Full-Time · Onsite
    location: { type: String, default: "" },
    period: { type: String, default: "" }, // e.g. 2023 — Present
    duration: { type: String, default: "" }, // e.g. 1+ Year
    highlights: { type: [String], default: [] },
    tech: { type: [String], default: [] },
    logo: { type: String, default: "" },
    order: { type: Number, default: 0 },
    visible: { type: Boolean, default: true },

    // legacy fields
    companyName: String,
    designation: String,
    description: String,
    image: String,
  },
  { timestamps: true }
);

experienceSchema.set(
  "toJSON",
  jsonOptions((ret) => {
    ret.company = ret.company || ret.companyName || "";
    ret.role = ret.role || ret.designation || "";
    ret.logo = ret.logo || ret.image || "";
    if (!ret.highlights?.length && ret.description)
      ret.highlights = [ret.description];
  })
);

const Experience = model("Experience", experienceSchema);
export default Experience;
