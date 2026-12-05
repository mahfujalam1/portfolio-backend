import { model, Schema } from "mongoose";
import { jsonOptions } from "../../utils/crud";

const educationSchema = new Schema(
  {
    degree: { type: String, trim: true },
    field: { type: String, default: "" },
    institution: { type: String, default: "" },
    type: { type: String, default: "" }, // e.g. University / Polytechnic
    description: { type: String, default: "" },
    period: { type: String, default: "" },
    color: { type: String, default: "#00d4ff" },
    logo: { type: String, default: "" },
    order: { type: Number, default: 0 },
    visible: { type: Boolean, default: true },

    // legacy fields
    educationName: String,
    instituteName: String,
    department: String,
    duration: String,
    image: String,
  },
  { timestamps: true }
);

educationSchema.set(
  "toJSON",
  jsonOptions((ret) => {
    ret.degree = ret.degree || ret.educationName || "";
    ret.field = ret.field || ret.department || "";
    ret.institution = ret.institution || ret.instituteName || "";
    ret.period = ret.period || ret.duration || "";
    ret.logo = ret.logo || ret.image || "";
  })
);

const Education = model("Education", educationSchema);
export default Education;
