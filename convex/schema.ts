import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  // Builder signups for Build Break launch alerts and optional partner updates.
  signups: defineTable({
    name: v.string(),
    email: v.string(),
    twitterHandle: v.string(),
    notifyUpdates: v.boolean(),
    partnerOptIn: v.boolean(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_email", ["email"]),
});
