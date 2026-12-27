import { TodayView } from "@/components/today-view";
import { getElNinoStatus } from "@/lib/climate";

export default async function TodayPage() {
  return <TodayView elNino={await getElNinoStatus().catch(() => null)} />;
}
