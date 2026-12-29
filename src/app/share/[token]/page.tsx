import type { Metadata } from "next";
import { getSharedBoard } from "@/server/board-pages";
import { ShareScreen } from "./share-screen";

export async function generateMetadata({ params }: PageProps<"/share/[token]">): Promise<Metadata> {
  const { token } = await params;
  const snapshot = await getSharedBoard(token);
  // Shared boards are private links, not pages for search engines.
  return { title: snapshot.board.title, robots: { index: false, follow: false } };
}

/** Public read-only view of a board's lists and cards. */
export default async function SharedBoardPage({ params }: PageProps<"/share/[token]">) {
  const { token } = await params;
  return <ShareScreen token={token} view="board" />;
}
