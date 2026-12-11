import type { Metadata } from "next";
import FeedbackClient from "./FeedbackClient";

export const metadata: Metadata = { title: "Feedback" };

export default function PlatformStaffFeedbackPage() {
  return <FeedbackClient />;
}
