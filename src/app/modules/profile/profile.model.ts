import { model, Schema } from "mongoose";
import { jsonOptions } from "../../utils/crud";

const statSchema = new Schema({ label: String, value: String }, { _id: false });
const languageSchema = new Schema(
  { name: String, level: String },
  { _id: false }
);
const certificationSchema = new Schema(
  {
    title: String,
    issuer: String,
    instructor: String,
    description: String,
    year: String,
    link: String,
  },
  { _id: false }
);

const heroSkillSchema = new Schema(
  {
    name: String, // "AWS"
    icon: String, // preset key, e.g. "aws" | "docker" | "cicd"
    image: String, // optional custom logo URL (overrides icon)
  },
  { _id: false }
);

// Single document holding everything that is "about me" on the website.
const profileSchema = new Schema(
  {
    key: { type: String, default: "main", unique: true },

    name: { type: String, default: "" },
    title: { type: String, default: "" },
    subtitle: { type: String, default: "" },
    tagline: { type: String, default: "" },
    heroTitles: { type: [String], default: [] }, // typing animation
    availableForWork: { type: Boolean, default: true },
    availabilityText: { type: String, default: "Available for opportunities" },
    experienceBadge: { type: String, default: "" }, // e.g. "1+ yr exp"

    email: { type: String, default: "" },
    phone: { type: String, default: "" },
    whatsapp: { type: String, default: "" },
    location: { type: String, default: "" },
    github: { type: String, default: "" },
    linkedin: { type: String, default: "" },
    facebook: { type: String, default: "" },
    twitter: { type: String, default: "" },

    resumeUrl: { type: String, default: "" },
    heroImage: { type: String, default: "" },
    aboutImage: { type: String, default: "" },

    bio: { type: String, default: "" },
    bioExtended: { type: String, default: "" },

    stats: { type: [statSchema], default: [] },
    languages: { type: [languageSchema], default: [] },
    certifications: { type: [certificationSchema], default: [] },

    // logos floating around the hero photo (name shows on hover)
    heroSkills: { type: [heroSkillSchema], default: undefined }, // undefined = website shows defaults

    // website theme
    themePrimary: { type: String, default: "teal" },
    themeBackground: { type: String, default: "midnight" },

    seoTitle: { type: String, default: "" },
    seoDescription: { type: String, default: "" },
  },
  { timestamps: true }
);

profileSchema.set("toJSON", jsonOptions());

export const Profile = model("Profile", profileSchema);
