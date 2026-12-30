import { answerCsv } from "@lib/recipeGuide";

export function GET(request: Request) {
  return answerCsv(new URL(request.url).searchParams);
}
