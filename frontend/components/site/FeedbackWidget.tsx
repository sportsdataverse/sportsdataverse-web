"use client";

import dynamic from "next/dynamic";

// The server checks signup availability. Keep the dialog chunk out of the
// initial route bundle when the feature is off.
const FeedbackWidget = dynamic(() => import("./FeedbackDialog"), { ssr: false });

export default FeedbackWidget;
